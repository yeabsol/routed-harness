# Phase 7 — Fresh-context subtask routing

## Scope and handoff

Start with one bounded child session at a time and no nested delegation. The parent continues to use the current between-call router. Add a narrowly scoped `route_subtask` tool to hand a written specification to a new Pi 1.8.0 session. The specification contains the goal, relevant facts, constraints, approved artifact references and acceptance checks. Record its hash, size and scope. The child receives this specification as its opening user message and a trusted system policy. It receives no parent history, reasoning blocks, memory, cached prefixes or prior tool results.

The parent pauses for the tool result. The child is an analysis worker with the native read tool. An operator-owned JSON array supplied via `ROUTED_SUBTASK_ARTIFACTS_FILE` allows exact relative paths for export. Only requested allowlisted UTF-8 files are copied. Each child can receive at most eight paths and 32 KiB of file data. The child has no shell, test-command, edit or delegation tool. It returns structured findings and may propose changes in text. The parent retains control of edits. Child output has no authority over policy.

## Session, policy and accounting

Use an in-process Pi SDK session with a distinct session ID and immutable operator configuration. Run the existing policy and engine for the child before its opening request and at later native boundaries. Inherit the parent trial's minimum security tier and zero-spend latch. Require exact free-route eligibility, the child workspace guard and the auxiliary-request cancellations. Fail closed if no compliant route exists. Child commands and data paths come from the approved scope configuration.

Start the child with a cold cache forecast. It can make at most three calls, request at most 1,024 output tokens per call and run for up to 45 seconds before cancellation. The child can inherit or further narrow the attested model set via `ROUTED_SUBTASK_FREE_MODELS`. Parent and child share the same request reservations, optional trial cap and spend latch. The trial deduplicates by session ID and request ID. Child details and decisions are linked in the parent evidence without copying the raw child transcript. Unknown billed and cache counts remain unknown in the shared summary. Known positive billed cost blocks further dispatch in both sessions.

The specification is data supplied by the parent. The tool never automatically copies parent history. It cannot determine whether a parent deliberately pasted sensitive material into an otherwise valid text field. The operator's approved scope still governs what material can be sent.

## Harbor integration

Keep one Harbor trial with its original task workspace, deadline and final verifier. The trusted runner starts Pi 1.8.0 headlessly with the routing extension and explicit scope config. Place private child exports and sanitized logs inside the trial's controlled directories. Parent changes alone reach the graded workspace. Correlate child usage with the parent trial outside Harbor's ordinary parent trajectory calculation so separate sessions are included without duplication.

The prepared Harbor 0.28.0 adapter reuses Pi's installation and trajectory support and invokes a trusted headless SDK launcher. It checks Pi 1.8.0 and routing hook registration before submitting the prompt. A network-disabled Docker fixture exercises the exact evaluation launcher. The Harbor executable was unavailable in the working environment, so an end-to-end Harbor trial remains unverified. [Evaluation plan](evaluation/PLAN.md). [Harbor 0.28.0 Pi adapter](https://raw.githubusercontent.com/harbor-framework/harbor/v0.28.0/src/harbor/agents/installed/pi.py).

## Implementation and acceptance

The parent tool is registered in `extensions/routing/session.ts`. `subtask.ts` validates the written spec, exports approved artifacts and runs a separate native Pi session. `trial.ts` owns quota reservations, the shared spend latch and deduplicated totals. The pinned offline tests are in `tests/routing-subtask.mjs`.

- Verify a parent-only nonce does not reach the child payload and the written specification does. Verify distinct session IDs, a cold child opening and a linked parent tool result.
- Verify tier-floor inheritance, tool and path narrowing, an unavailable route making zero transport attempts, and a child failure or timeout safely returning to the parent.
- Verify no nested delegation, no child write to the graded workspace, and no auxiliary provider request outside the guarded path.
- Verify accounting for cached and uncached tokens, reasoning once, known zero versus missing billed USD, and parent/child cancellation on a synthetic positive charge.
- Run one harmless network-disabled Harbor trial to verify extension activation, scoped commands, parent-only workspace changes and correlated accounting. Use a public fixture and preserve its trace.

## Interview questions

- **Why does a child use a separate session?** A new session gives Pi a fresh native transcript. The written spec controls what data crosses the boundary.
- **Who chooses the child's tier?** The existing engines recommend within the inherited and child-specific policy. The final guard enforces that decision.
- **How does a child return information?** It returns one structured tool result linked to its own session and evidence. The parent retains control of edits.
- **How are costs combined?** Each call is counted once at trial scope. Provider billing, estimated commercial cost and missing billing coverage are tracked separately.
