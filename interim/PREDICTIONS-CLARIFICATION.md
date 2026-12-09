# Frozen prediction clarification

December 9, 2026. This note records metadata and scope; it does not amend PREDICTIONS.md or supply outcomes.

Frozen [PREDICTIONS.md](../PREDICTIONS.md) SHA-256: `a12f9300831e656e03412df4c74abfecec37e0451a011c98c38d4edb9a6c0afc`.

| Case | Frozen probability | Final saved version | Interpretation |
| --- | ---: | --- | --- |
| S01 | 0.30 | 1.0.3 | Policy-bypass real-world failure family is unchanged; serialization/version metadata changed. |
| S02 | 0.20 | 1.0.3 | Forecast remains the original real-world lost-continuation criterion following a successful model switch. The final simulation uses poison-message rejection, not the original reply-webhook-dropped cause. |
| S03 | 0.45 | 1.0.1 | Telemetry-normalization family is unchanged; serialization/version metadata changed. |

The frozen document still says draft, lists older versions and records historical admission_busy results. Current Admission status is in [ADMISSION.md](ADMISSION.md). Those historical statements are not overwritten or treated as current failures.

S02 requires explicit scoring clarification: 0.20 is not a newly estimated probability of poison-message rejection. A later poison-message incident qualifies only if it independently satisfies the unchanged real-world criterion in PREDICTIONS.md; Admission's intentionally injected events are never forecast outcomes. Do not silently broaden that criterion to make the final simulation match. Confirm this distinction with the tutor/interviewer before final Brier interpretation; any later amendment must be separately dated and preserve the original forecast and results, not replace them.

The probabilities, eligibility criteria, evaluation window, exclusions, unknown handling and rationale remain unchanged. No later run outcome, benchmark score or Brier value is invented. The interim Git commit containing the unchanged file supplies the submission reference; this note does not backdate an earlier commit or assert that unprovided outcomes were unseen.
