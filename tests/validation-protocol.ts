export function candidateCoding(target?: string, mode?: string) {
  return mode === "coding" && (target === "google-flash-lite" || target === "nvidia-lightning");
}

export function validationRequestLimit(target?: string, mode?: string) {
  return candidateCoding(target, mode) ? 20 : 8;
}
