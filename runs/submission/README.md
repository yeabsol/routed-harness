# Sanitized official Harbor evidence

These 15 trial records preserve the official IDs, modes, timestamps, reward validity, rewards and exception types. Each record carries the SHA-256 of its original `runs/heldout/<job>/<trial>/result.json`. The verifier test-count fields aggregate statuses only where Harbor supplied categorized results.

Original attempts and the quota ledger remain local. This export omits absolute host paths, stack payloads, benchmark test identifiers, native transcripts, tool payloads and raw verifier output. The selected Harbor log excerpts contain only relevant fault and network-policy lines and record the hash of the original logs. Best receipts and provider usage are in the linked [trace exports](../../traces/README.md). The two invalid attempts have no linked Pi export.
