# Smart Money Widget R1 — pilot read-only

This is an additive Scriptable widget, not a new PWA release. The production ledger remains V1.1.1. No cloud project, network requests, credentials, or ledger writes are included.

## iPhone
1. Install/open Scriptable. Create one script named Smart Money Widget. Copy the entire SmartMoneyWidget.js file into it and run once. Choose "Xem mẫu 1.100.000 đ".
2. Lock Screen > Customize > Lock Screen > widgets below clock > Scriptable > rectangular. Tap the widget in edit mode, choose Smart Money Widget, set Parameter to demo. The sample is explicitly labeled MẪU.
3. Optionally add two circular Scriptable widgets using the same script, parameters chi and thu. These are visual placeholders labeled Chờ sync. They intentionally do not open Safari or save transactions. Configure interaction to Run Script if offered.
4. For a read-only test with real data: open the existing installed Smart Money PWA, Dữ liệu > Sao lưu JSON, save in Files. Run the script in Scriptable, choose Đọc bản sao JSON, select that file. Set the rectangular widget parameter to summary. It stores only today's total, today's transaction count, and snapshot timestamp in Scriptable Keychain; no notes, rows or backup uploaded. The snapshot is not live and is never presented as live. At a later local date the widget shows no current snapshot. Keychain access while locked and widget refresh must be tested on device. To remove the widget snapshot, use the script's delete snapshot action; it does not delete PWA data.
5. The date and clock are rendered by iOS itself. Widget colors, sizing and refresh are controlled by iOS. Showing money on the lock screen is optional and visible to anyone viewing the screen.

## Next phase — Cloud Sync
Firebase Spark project, Auth, Firestore and owner-only rules required before implementation. Preserve IndexedDB schema 1 and existing backup/merge behavior. Back up original PWA first. Plan and test migration, ID deduplication, edit/delete, offline retry, conflicts, auth and cross-context visibility. Widget will read authenticated summary only; do not embed service-account credentials or expose financial data in public GitHub. Enable quick-entry URLs only after Safari and installed PWA demonstrably share data. No production code changed in R1.
