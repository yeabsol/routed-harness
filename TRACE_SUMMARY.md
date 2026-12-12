# Original trace reconstruction

Reconstructed from 13 unchanged raw Harbor routing files. Each matched the linked submission trace up to the appended verifier outcome. The join is by session ID, request ID, decision ID and optional comparison ID. Each populated token drift was independently recomputed as observed minus predicted. These are the saved parent-session requests. Best pyinfra has no saved agent routing trace.

The [request audit CSV](traces/original-request-economics.csv) contains all 252 joined requests. Empty cells represent unknown or inapplicable values. The seven comparison records all describe opening selections, with no prior route or stay cost. A subsequent same-model stay records a per-dispatch forecast. No original trace provides a paired stay-versus-switch estimate for an actual cross-model transition.

Unknown cache-write tariffs and counters prevent fully reconciled actual reference USD and dollar drift. All 252 billed amounts are also unavailable. Forecasts use commercial prices with assumed zero writes. Input can use byte estimates and prior-call calibration, output can use prior usage or an opening assumption, and the candidate route can use different calibrations from the stay projection. Treat cross-model cache state as cold for forecasting only. A forecast cannot establish a cache hit, savings or actual billed expenditure. [Official result provenance](RESULTS.md#measurement-and-evidence)

| Arm | Requests / observed usage | Cache-read / write reports | Median signed prompt / read / output drift (tokens) |
| --- | --- | --- | --- |
| A | 46 / 46 | 23 / 0 | -14.5 / +2048 / +37 |
| B | 146 / 145 | 145 / 0 | -12 / +0 / +0 |
| Best | 60 / 60 | 60 / 0 | -12 / +0 / -4.5 |

All 15 original verifier statuses and wall times were checked against raw Harbor results. The preserved Best Copier display is 257.540 s, while the raw timestamps differ by 257.540642 s. The difference is below one millisecond. All original aggregate usage totals and displayed median inference proxies reconcile.

## Five original Best decisions

All five decisions are from FuseSoC. The verifier recorded a valid zero. “Forecast” is the saved reference estimate before dispatch. The opening row has no previous route. Later rows are direct stays and each has an in-place forecast.

| Decision / request | Action and predicted cache state | Forecast | Prompt / cache reads / output, predicted → observed | Token drift |
| --- | --- | ---: | --- | --- |
| 1 / 3 | switch, no-observation | $0.00010640 | 1,104 / 0 / 256 → 2,061 / 0 / 174 | +957 / +0 / -82 |
| 4 / 5 | stay, reported-miss | $0.00015275 | 2,359 / 0 / 174 → 2,261 / 2,112 / 43 | -98 / +2,112 / -131 |
| 6 / 7 | stay, possible-warm | $0.00004312 | 2,380 / 2,112 / 43 → 2,332 / 2,112 / 34 | -48 / +0 / -9 |
| 8 / 9 | stay, possible-warm | $0.00004427 | 2,439 / 2,112 / 34 → 2,392 / 2,112 / 63 | -47 / +0 / +29 |
| 10 / 11 | stay, possible-warm | $0.00005402 | 2,518 / 2,112 / 63 → 2,482 / 2,112 / 55 | -36 / +0 / -8 |

[Original Best trace](traces/routing-01a2684d-62d3-71f8-8e4e-a9915dec1dcf.jsonl) · [Original verifier outcome](runs/submission/2026-12-12__06-27-28/olofk__fusesoc-776_interface__QQYr6Ko/result.json)
