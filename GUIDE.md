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

## V1.2 — Cloud Sync and Widget R2
- Keypad left default, right selectable only in Dữ liệu & cài đặt; device-local preference.
- Firebase RTDB owner-only project, explicit first link. Before linking export JSON to Files. Confirm count and all-time income/expense for device, Cloud and result. A separate IndexedDB key cloud-first-backup retains the original local snapshot; export it from settings. Never clear site data. If both ledgers contain different data, stop and reconcile; no automatic merge on first link. After conditional write verify full state readback before linking. Existing DB name/version/state schema unchanged.
- Once linked, three-way sync by ID with conditional ETag writes; conflicts stop, no automatic overwrite. Local save works offline. Sync on local change, online, visible and 60s while open. Remember login is optional and stores a refresh token locally, not password. Logout does not delete ledger or revoke other sessions.
- Acceptance order: backup installed PWA; update without clearing data; verify original IDs/count/totals; sign in and link PWA first; then link empty Safari and verify same count/totals. Test synthetic add/edit/delete and offline recovery in both contexts; remove test entries and reconcile. If mismatch stop. Only then configure Widget R2 and enable quick links. Widget #quick-chi / #quick-thu routes gate on successful Cloud sync in current session; legacy #chi / #thu unchanged. No automatic transaction save. Widget link may open Safari rather than installed PWA.
- Runtime tests still required: live Firebase CORS/ETag and login, actual iPhone service-worker update and Safari/PWA isolation, Scriptable Keychain access while locked, widget refresh/tap. No real data migrated by development.

## V1.2.1 — Quick entry and Cloud status
- Existing Widget R2 and Shortcuts URLs remain compatible. Widget refresh request stays 15 minutes.
- Quick entry waits for verified Cloud sync, including restored login. A failed check leaves the actual Cloud error in Settings; retry or navigate away to cancel.
- Header shows current Cloud status. Last successful sync time is from the current page session, not a promise of continuous connectivity.
- No changes to the ledger schema, merge algorithm, credentials format, Firebase rules or widget. Close all Smart Money tabs/PWA windows and reopen to activate the new cache. Never clear site data to update.

## V1.2.2 — Direct quick entry
- Quick links open Chi/Thu immediately, with a draft-only form until successful Cloud verification. Both button and submit handler enforce the gate. Normal entry remains local-first/offline.
- Login/link/error recovery is optional navigation via Mở cài đặt Cloud; return via Nhập liệu. Sync never resets draft or steals navigation. Draft remains in memory while the page stays open, not across reloads.
- Widget R2, 15-minute refresh, sync engine and data schema unchanged.

## V1.3.0-p1 — Smart Entry date selection (candidate)
- Today uses actual save time. Yesterday/custom past date uses local noon because time is not supplied. Editing an unchanged calendar day preserves the original timestamp exactly. Future dates rejected for new/changed dates. New entry and quick routes default to today; changing Thu/Chi on a new draft preserves selected date.
- Schema 1, IndexedDB identity, Cloud sync and Widget unchanged. Update without clearing storage. Roadmap: https://github.com/kmngnaai/smart-money-pwa/issues/6. Templates and categories are separate patches.

## V1.3.0-p2 — Reusable transaction templates (candidate)
- Open Mẫu giao dịch thường dùng in entry. Fill type, category, payment, amount and note; enter a name and save template. Select a template and use it to fill a new draft; date is not stored in templates. Save transaction separately. Update replaces selected template with current draft; delete never deletes ledger rows.
- Templates use a separate IndexedDB key entry-templates-v1, max 50 unique names. Device/browser local only, not included in current ledger JSON backup or Cloud. Future metadata sync/backup is a separate compatibility task. No schema-1 changes, no new network requests. Offline supported.

## V1.3.0-p2b1 — Separate template backup (candidate)
- In Dữ liệu, export Sao lưu mẫu giao dịch (JSON riêng); import with Nhập gộp mẫu giao dịch. Existing ledger JSON remains unchanged and cannot be confused with the template file. Import validates the entire file and merges by ID; identical rows are skipped, conflicting IDs or names reject the entire import. No overwrite, no transaction creation, no Cloud writes. Template backup can be manually transferred between devices; automatic Cloud sync is not included. Keep both ledger and template backup files private.

## V1.3.0-p2b2 — Template Cloud (candidate)
- Link the existing ledger first, then in Dữ liệu choose Bật đồng bộ mẫu Cloud on each device. Explicit confirmation and local first backup. Independent owner-scoped entry-templates-v1 endpoint with ETag and readback; no change to money-v1, widget, or Firebase rules. Same ID updates/deletes merge against last verified base; conflicting IDs/names stop without overwriting. Offline edits remain local; retry after reconnect. Export template JSON and first backup separately. Actual authenticated production permission and iPhone remain to be verified; HTTP denial is isolated from ledger sync.

## V1.4 native amount input (candidate)
- Fixed keypad and handedness settings removed at user request. Tap the editable amount field for the system keyboard; enter 1k, 1m, 1.5m, or full digits. Existing parser, ledger, quick-entry gate and templates unchanged. Old keypad preference remains untouched for rollback. No category UI released by this patch.

## V1.4.0 — Smart Category (release candidate)
- Update by closing all Smart Money windows and reopening online; never clear site data. Version label V1.4.0. Native amount input still accepts k/m, no fixed keypad. Existing quick links and Widget unchanged.
- Dữ liệu & cài đặt → Quản lý danh mục tùy chỉnh: add Chi/Thu, rename, choose color/icon, reorder, hide/restore. Hiding preserves historical labels; it is not deletion. Type and stable ID cannot change. Use a custom category in entry, history, reports, CSV and templates. Existing ledger schema and totals are unchanged; old clients see Khác/Thu khác for custom categories. Old-client edits can require explicit category review.
- Prefer Sao lưu đầy đủ (JSON) to preserve transactions, custom catalog, assignments, recent selections and both template types. Save privately in Files. It excludes login credentials and Cloud metadata. Restore merges without overwriting conflicts and can attach exact-row assignments to existing transactions after confirmation. If Cloud is enabled, restored data can sync. Legacy transaction and ordinary-template JSON remain compatible but do not contain custom metadata.
- After ledger Cloud is linked, choose Bật Cloud danh mục on each device. This is a separate opt-in sidecar for catalog, assignments and custom templates; recent choices remain device-local. First backup, owner guard, ETag and readback; conflicting catalog edits stop rather than overwrite. The ledger and metadata can arrive separately, so check both statuses before relying on category totals. If conflict or permission error occurs, export a full backup and stop changing the conflicting category until reconciled. Ordinary template Cloud remains independent.
- Local suggestions use a normalized exact note of at least 3 characters, same Thu/Chi and at least two consistent historical classifications. Ambiguous, fallback, archived or stale evidence suppresses suggestions. Tap the suggestion to change only the draft; saving remains explicit. No AI service, OCR or additional external API.
- Acceptance on actual iPhone: first verify existing transaction count and totals; export full backup; then opt in to category Cloud if desired, check status and confirm the same catalog on a second linked device. No need to create artificial real-money entries. Authenticated production sidecar permission and actual iPhone behavior remain separate from mocked browser CI. No Firebase rules or widget changes.
