# Private OCR benchmark — R2 results and local runner (candidate)

Exact R2 CI 49224741744 completed 7/9 (two strict Paddle failures); regression 49224741707 3/3. Main still V1.4.0.

| Engine / browser | Exact | Startup ms | First inference ms | Warm median ms | Requested bytes |
|---|---:|---:|---:|---:|---:|
| Fast / Chromium |24/24|223|67|27.5|6518852|
| Best INT / Chromium |24/24|278|82|39|8488234|
| Best / Chromium |24/24|618|109|62|28794030|
| Paddle tiny diagnostic / Chromium |20/24|1649|413|96.5|47286431|
| Fast / WebKit |24/24|310|153|32|6518852|
| Best INT / WebKit |24/24|366|250|47.5|8488234|
| Paddle tiny diagnostic / WebKit |20/24|5561|6691|123|47286431|

All measured jobs externalRequests=0; Paddle numeric fields 20/20, Vietnamese notes 0/4. Both strict Paddle jobs still fail CSP; diagnostic is not production eligibility. Prioritize Fast vs Best INT privately; defer Paddle unless later evidence warrants a CSP-compatible implementation. Separate runners and synthetic crops, not real-device timing/accuracy.

## Local-only runner
Private source images and reference truth must stay outside checkout (and outside synced folders). No CI execution. Model preparation and npm installation are separate from image use. Fresh browser context, loopback GET allowlist only, strict CSP, block external requests, images passed directly to local page by Playwright, no HTTP image endpoint, no Firebase or storage integration. Default output is aggregate counts and timings only. No private text or paths in exception logging. Run with network disconnected after staging packages and models for stronger isolation. Browser process telemetry is not audited by the request interception; offline mode is recommended. This is not a security audit.

PowerShell (Node 22 and Git already installed), in a NEW test checkout of candidate:
```powershell
npm install --no-save --no-package-lock --ignore-scripts playwright@1.56.1 tesseract.js@6.0.1 tesseract.js-core@6.1.2 @tesseract.js-data/vie@1.0.0 @tesseract.js-data/eng@1.0.0
npx playwright install chromium webkit
New-Item -ItemType Directory -Force D:\SmartMoneyPrivate\fast
node experiments/ocr/prepare-private-models.cjs fast D:\SmartMoneyPrivate\fast
```

Outside checkout, create a manifest JSON with four entries, e.g. images array containing { "file": "history1.png", "kind": "history" }, history2, history3, receipt (kind receipt). Optional expected array per image contains manually verified observations in displayed row order, with keys amount (integer positive), direction (out/in), bankId (string), reference (string), date (YYYY-MM-DD), time (HH:mm:ss or HH:mm for receipt). Omit fields not visible in a clipped row; omit expected entirely if no reference. No actual data in repository. If count differs, don't score by position. This does not deduplicate or infer a unique total.

Disconnect network; run separately on same device:
```powershell
node experiments/ocr/private-benchmark.cjs D:\SmartMoneyPrivate\manifest.json tess-int chromium
node experiments/ocr/private-benchmark.cjs D:\SmartMoneyPrivate\manifest.json tess-fast chromium D:\SmartMoneyPrivate\fast
node experiments/ocr/private-benchmark.cjs D:\SmartMoneyPrivate\manifest.json tess-int webkit
node experiments/ocr/private-benchmark.cjs D:\SmartMoneyPrivate\manifest.json tess-fast webkit D:\SmartMoneyPrivate\fast
```
Best float optional using prepare-private-models.cjs best in a different existing directory. Each invocation two rounds of four images and model hashes. Score only provided exact fields; count mismatch unscored, never PASS. iPhone actual test remains required. No private benchmark run yet; local environment missing npm packages and registry DNS. Synthetic scoring test and syntax checks are wired into isolated regression. No app changes. P3 remains held.
