# OCR comparison R2/R3: initial measured results and CSP blocker

Exact baseline 19fbd03a1c1343a304d4731c35281652c5b81d6a. Pipeline regression CI 49224148369 3/3 PASS. Engine comparison CI 49224148376 4/6 completed successfully: four Tesseract jobs measured 24/24 exact normalized synthetic fields each, zero external requests. Values from SYNTHETIC_BENCHMARK log, decimal MB of unique requested uncompressed file sizes, not memory or actual network transfer.

| Browser / engine | Startup ms | Cold ms | Warm median ms | Requested bytes | Exact |
|---|---:|---:|---:|---:|---:|
| Chromium / Fast |333|114|35.5|6518852|24/24|
| Chromium / Best INT |298|87|40.5|8488234|24/24|
| Chromium / Best |623|104|61|28794030|24/24|
| WebKit / Best INT |546|273|58|8488234|24/24|

Paddle tiny: both browsers failed before measurements due to CSP script-src disallowing JavaScript evaluation; Chromium trace identifies OpenCV.js createNamedFunction -> new Function. Model downloads and Vite build succeeded. Strict CSP failure is a compatibility blocker, not an accuracy score. No runtime switch recommended. Fast is a lighter candidate on simple synthetic crops; separate runner machines and tiny sample preclude a device speed/accuracy conclusion.

Patch: keep all strict jobs, add WebKit Fast and two clearly named diagnostic-eval Paddle jobs. The explicit mode changes ONLY the synthetic loopback benchmark response header to permit JS evaluation, with fresh browser context, no real input, no ledger, no Firebase, no external requests, existing assertions retained; record policy in results. Strict remains default. Never use diagnostic mode on private images or production; it cannot establish production security. If diagnostic fails, inspect next concrete error. For production explore a CSP-compatible OpenCV.js build (Emscripten DYNAMIC_EXECUTION=0, functionality must be verified) or direct ONNX without the eval-dependent layer; no unreviewed fork. Source https://emscripten.org/docs/tools_reference/settings_reference.html#dynamic-execution and https://github.com/PaddlePaddle/PaddleOCR/blob/main/paddleocr-js/packages/core/README.md . No local browser run; new CI is validation. Private full image benchmark, iPhone memory/offline, identity gate and P3 remain OPEN.
