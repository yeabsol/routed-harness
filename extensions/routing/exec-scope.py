"""Run one operator-selected argv with filesystem confinement on Linux.

The workspace mount must be dedicated to this task. System toolchain paths
are readable. Host credentials and protected workspaces must be outside them.
"""
import ctypes
import os
import platform
import resource
import sys


def confine(root):
    if platform.system() != "Linux" or platform.machine() not in {"x86_64", "aarch64"}:
        raise RuntimeError("Linux Landlock is required")
    libc = ctypes.CDLL(None, use_errno=True)

    def syscall(number, *args):
        result = libc.syscall(number, *args)
        if result == -1:
            raise OSError(ctypes.get_errno(), "Landlock")
        return result

    abi = syscall(444, None, 0, 1)
    if abi < 4:
        raise RuntimeError("Landlock ABI 4 or later is required")

    class Rules(ctypes.Structure):
        _fields_ = [("fs", ctypes.c_uint64), ("net", ctypes.c_uint64)]

    class Path(ctypes.Structure):
        _fields_ = [("access", ctypes.c_uint64), ("fd", ctypes.c_int32)]
        _pack_ = 1

    fs = (1 << (16 if abi >= 5 else 15)) - 1
    rules = Rules(fs, 3)  # Deny TCP bind/connect. No network rules grant exceptions.
    rules_fd = syscall(444, ctypes.byref(rules), ctypes.sizeof(rules), 0)

    def allow(name, access):
        fd = os.open(name, os.O_PATH | os.O_CLOEXEC)
        try:
            syscall(445, rules_fd, 1, ctypes.byref(Path(access, fd)), 0)
        finally:
            os.close(fd)

    try:
        for dirname in ("/usr", "/bin", "/lib", "/lib64"):
            if os.path.isdir(dirname):
                allow(dirname, 13)  # execute, read file and read directory
        if os.path.isfile("/etc/ld.so.cache"):
            allow("/etc/ld.so.cache", 4)
        allow("/dev/null", 6)
        # Workspace scripts may edit regular source files. They cannot introduce
        # symlinks, sockets, FIFOs or devices for the native file tools to follow.
        allow(root, fs & ~sum(1 << bit for bit in (6, 9, 10, 11, 12)))
        if libc.prctl(38, 1, 0, 0, 0) != 0:  # PR_SET_NO_NEW_PRIVS
            raise OSError(ctypes.get_errno(), "no_new_privs")
        syscall(446, rules_fd, 0)
    finally:
        os.close(rules_fd)


try:
    os.set_inheritable(3, False)
    root, *command = sys.argv[1:]
    os.chdir(root)
    confine(root)
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    os.execve(command[0], command, dict(os.environ))
except (OSError, RuntimeError, ValueError):
    os.write(3, b"launcher-failed")
    print("Scoped command launcher refused execution", file=sys.stderr)
    sys.exit(125)
