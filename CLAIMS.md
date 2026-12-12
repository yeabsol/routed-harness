# Verified claims

| Claim | Confidence and evidence |
| --- | --- |
| The original same-session provider switch continued after the lifecycle correction. | High for that controlled live run. [Foundation verdict, lines 1–2](runs/foundation-dCFyjTjQ/verification.txt#L1-L2) |
| Pi 1.8.0 loaded the extension in the final-pair Harbor 0.28.0 fixture and Harbor recorded a valid reward of 1.0. | High for the network-disabled synthetic fixture. [Load, decision and reward evidence](runs/harbor-offline-fixture/final-pair-summary.json#L1-L31) |
| Flash-Lite passed live smoke and coding, with 34,375 and 34,423 opening input tokens respectively. | High for the saved live fixtures. [Smoke verdict](runs/model-validation-eVzTrbBp/verification.json#L1-L12) · [Coding verdict](runs/model-validation-2ZB9xzPm/verification.json#L1-L12) |
| Lightning passed live smoke and coding. The coding run used 34,503 opening input tokens across an eleven-call session. | High for the saved live fixtures. [Smoke verdict](runs/model-validation-0vMETbU4/verification.json#L1-L12) · [Coding verdict](runs/model-validation-2bu7JUQg/verification.json#L1-L17) |
| The pair's commercial comparison is 5× input and 7.5× output. | High for the arithmetic using the recorded reference rates. The rate evidence supports a price ordering. The coding strength ordering remains uncertain. [Rates and benchmark comparison](evaluation/FLASH_LITE_LIGHTNING.md) |
| The release uses attested free routes and separately preserves unavailable provider billing data. | High for the recorded operator attestation and the normalization behavior. Actual billed amounts remain unknown when the providers omit them. [Attestation](evaluation/free-route-attestation.json) · [Usage normalization](extensions/routing/economics.ts#L65-L88) |

The official results show one verified pass for explicit-high A and none for B or Best. Best's two invalid attempts limit paired comparisons. The held-out Best traces supply no live escalation or mid-session model-switch evidence for Flash-Lite and Lightning. Controlled offline command escalation and the historical Groq to OpenRouter switch have distinct provenance. [Results](RESULTS.md#comparison) · [Known gaps](KNOWN_GAPS.md)
