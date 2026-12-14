# V1.5 P0 — isolated OCR feasibility (candidate, gate OPEN)

Baseline: V1.4.0 main 1cba5ecb45d22cc6ac11d1e061785b49a56c1efe; PR #12 merged; exact candidate CI 49207976421 4/4 and Pages 49209076896 3/3 confirmed. Issue #6 is the approved scope.

## Evidence and decision
- core.validate canonicalizes schema 1 to existing seven row fields. Do not put bank metadata in ledger rows; Cloud transport uses the same validation. Keep ledger, Firebase rules, widget, category sidecars, backup and SW intact until compatibility design is reviewed.
- Native Tesseract 5.5.0 preliminary offline probe of private screenshots completed on retry. Money text was readable, but signs and time/reference digits were not reliable. First run timed out; native result is not equivalent to browser WASM or a parser pass.
- Local npm registry DNS unavailable; browser OCR dependencies could not be installed in the local environment. No browser PASS claimed.
- The isolated browser probe tests synthetic images only. It loads the worker, core and language files from loopback, under a separate restrictive CSP; checks synthetic amounts, local asset requests and external request absence; records startup/recognition times. No app runtime, SW, ledger, Firebase, or real image in the branch.
- Test candidate pins Tesseract.js 6.0.1 and language packages; dependency lock, checksums, licenses and storage/performance must be reviewed before runtime integration. CSP for the experiment is not a production CSP change.

## Gate
Require Chromium and WebKit probe PASS, then private real-image evaluation and iPhone WebKit/device feasibility. No real image, actual transaction data, identifiers or OCR text in public CI/repo. No external OCR service or upload. Treat uncertain direction/amount/reference as HOLD; never derive expense automatically from transfer-out.

## Sequence
P0 baseline and OCR feasibility; P1 multi-image VCB intake and parser; P2 dedup and one-to-one reconciliation with HOLD; P3 preview/explicit save and category suggestions; P4 optional iOS share entry; then integration/compatibility and release gates (user's P0–P7 refinement). Map the refined eight patches to the approved Issue #6, do not silently reorder features. A deterministic sidecar/identity design and atomic save must be validated before runtime changes. Re-run existing regression, old-client/upgrade, offline, Cloud/widget checks before release. No V1.6.
