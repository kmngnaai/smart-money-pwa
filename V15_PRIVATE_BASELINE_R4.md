# R4 Windows private browser baseline — 2026-12-14

User executed exact candidate 7c1e124b14a6a0d60e3280ab515daeca84c2a9b7, Chromium 141.0.7390.37. Both model runs completed (8 scans each), all row counts matched (15 observations per four-image set), zero reported external/rejected requests or page errors. Source: user-provided aggregate JSON reports. Per-round scores identical; these are repeated observations, not independent samples. Scores compare by row position when counts agree; missing fields and wrong values are combined in the old report. No raw OCR or private data committed.

| Metric (two rounds) | Best INT | Fast |
|---|---:|---:|
| Amount |26/30|24/30|
| Direction |28/30|26/30|
| Bank ID |16/28|6/28|
| Reference |12/26|8/26|
| Date |22/28|24/28|
| Time |22/28|22/28|
| Total fields |126/170|110/170|
| HOLD |26/30|28/30|
| Scan sum ms |54594|38011|
| Startup ms |246|189|

Both receipt scans fail exact amount/direction/ID with both models; dates/times correct. Best INT retains priority for correctness; Fast scan time 30.4% lower on this run but weaker identity. No model accepted for automated import. No dedup measurement, no 11/6,304,000 gate or iPhone acceptance. Windows manual tar extraction resolved browser launch blocker; installer root cause unknown. Preserve exact browser and dependencies.

Patch: keep score and parser unchanged, append aggregate diagnostics distinguishing missing, wrong, exact and uncompared fields, plus fixed allowlisted issue counts. No actual values, paths or raw text in report. Run Best INT only next to localize HOLD causes, then apply narrow evidence-based parser/crop fixes. Synthetic tests added to existing test file; new CI pending. No production changes.
