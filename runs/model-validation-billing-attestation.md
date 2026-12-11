# Model-validation billing attestation

The operator checked Google AI Studio and OpenRouter after the successful Pi 1.8.0 validation runs. This sanitized record contains the operator's dashboard observations. It contains no credentials, key fragments, billing account IDs or dashboard screenshots.

| Check | Operator observation |
| --- | --- |
| Google project | `Routed-harness-project` |
| Route eligibility | Free tier confirmed |
| Google Billing page | “No billing account” |
| Google Spend page | No billing configured |
| Project association | The Ubuntu key matched the project's key by suffix. The operator confirmed that the loaded key was unchanged for the successful Hydrogen smoke and coding runs. |
| Google project limits at review | 5 requests per minute, 250,000 input tokens per minute, 20 requests per day |
| OpenRouter | Dashboard confirmed zero expenditure |

The [Hydrogen smoke manifest](model-validation-r3XZXnhf/manifest.json) and [coding manifest](model-validation-JsF55Uy3/manifest.json) record a free-tier attestation. Their traces identify the native Google endpoint and exact model. They have no project or key identifiers, so the project association comes from the operator's confirmation. Google's provider-reported billed USD total stays unknown. The OpenRouter dashboard confirmation corroborates the explicit zero totals in the [Nemotron smoke](model-validation-5sLbQDf7/verification.json) and [coding](model-validation-xxwxVxFh/verification.json) verdicts.
