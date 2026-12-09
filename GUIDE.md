# Smart Money V1.1.1 — Pilot
Static PWA; no external APIs, analytics or dependencies. GitHub stores code only.
Data: IndexedDB database smart-money-pwa-v1, store app, key state. Separate storage contexts may exist in Safari vs installed web app; test with synthetic entries before using both. Prefer one context. Backup JSON to Files regularly; merge restore validates schema, never overwrites conflicting IDs. CSV is export only. Existing Scriptable/Data Jar data is not migrated.
Run: node --check core.js && node --check extra.js && node --check report-ui.js && node --check app.js && node --check sw.js && node test-core.cjs && node test-extra.cjs.
Offline: serve HTTPS, visit online, wait for worker, close/reopen then airplane mode. Updates: bump CACHE and version label when changing assets; close all app tabs to activate the waiting worker. Never clear site data to update.
iPhone acceptance: add to Home Screen in Safari, enter 25k with category/payment, reopen, verify one row and last selections; try edit/delete, export/merge backup and offline. Test lock screen shortcut URL separately; if it opens different storage, do not use both for real entries. No native lock screen widget.
Not included: VietQR, transfers, balances, configurable categories, old-data import. Browser and real-iPhone testing are separate from core tests.

V1.0.1: amount and Save moved below category, payment and note; entry panel extends toward the bottom on tall mobile screens. Database schema and transaction logic unchanged.

V1.1.0: keypad 0–9, decimal, 000, K (multiply by 1000), M (multiply by 1000000), backspace, clear, fixed presets. K/M turn a valid input into whole VND, e.g. 1.5 + M = 1500000. Native keyboard is optional via keyboard button. Quick routes ./#chi, ./#thu, ./#report open the matching screen without creating transactions; test on iPhone. Manifest shortcuts may not be supported on iOS. No native lock screen widget. Report presets today, Monday–Sunday, month, year and inclusive custom local dates. Charts compare income/expense/net, category donut, trends (active day/week/month/year buckets). Database name and schema 1 unchanged. Do not clear site data to update. Close old app instances to activate new cache.

V1.1.1: compact dd/mm/yyyy date controls with native date inputs retained, isolated within each report date cell. Report calculations, data schema and deep links unchanged. Verify date picker and layout on actual iPhone.
