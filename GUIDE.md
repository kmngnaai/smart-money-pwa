# Smart Money V1.0.1 — Pilot
Static PWA; no external APIs, analytics or dependencies. GitHub stores code only.
Data: IndexedDB database smart-money-pwa-v1, store app, key state. Separate storage contexts may exist in Safari vs installed web app; test with synthetic entries before using both. Prefer one context. Backup JSON to Files regularly; merge restore validates schema, never overwrites conflicting IDs. CSV is export only. Existing Scriptable/Data Jar data is not migrated.
Run: node --check core.js && node --check app.js && node --check sw.js && node test-core.cjs.
Offline: serve HTTPS, visit online, wait for worker, close/reopen then airplane mode. Updates: bump CACHE and version label when changing assets; close all app tabs to activate the waiting worker. Never clear site data to update.
iPhone acceptance: add to Home Screen in Safari, enter 25k with category/payment, reopen, verify one row and last selections; try edit/delete, export/merge backup and offline. Test lock screen shortcut URL separately; if it opens different storage, do not use both for real entries. No native lock screen widget.
Not included: VietQR, transfers, balances, configurable categories, old-data import. Browser and real-iPhone testing are separate from core tests.

V1.0.1: amount and Save moved below category, payment and note; entry panel extends toward the bottom on tall mobile screens. Database schema and transaction logic unchanged.
