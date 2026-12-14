# V1.4 category compatibility gate (P0/P1 foundation)

Baseline: main 7e09ec9479fbaaa92719ed275760225fa780788e (V1.3 P2b2).

Evidence: core.validate rejects non-built-in categories and strips extra row fields; cloud-sync canonical and cloud-p1 encode/decode use it. Do not add custom fields or names to money-v1. The new pure module is not loaded by the app yet. No user-facing change or release version bump in this foundation.

Proposed integration: versioned separate catalog and row assignments; schema-1 row uses existing Khác/Thu khác as compatibility fallback, never as the custom label in new UI when a valid assignment exists. Stable IDs, same-type rename, archive (no physical deletion), reorder, constrained icon/color. Preserve history after rename/archive. A link binds to the exact canonical row; any old-client edit invalidates the link for automatic display and requires review. Old clients show fallback; cannot know if an unchanged fallback was intentionally selected. Do not silently reattach a changed row or create a missing ledger row. Orphan links must not resurrect deleted transactions. New-client save/edit/delete and local assignment changes must be one IndexedDB transaction. Handle concurrent tabs, stale expected row/link, and cloud arrival order. Keep explicit review for missing/stale links, do not silently report them as custom.

Next gates before runtime release:
- Integrate catalog UI and entry/history/report projection (group by stable ID, not label; safe keys); custom assignments on ledger rows, exact totals and no duplicate rows.
- Template assignments and separate versioned backup/restore; legacy ledger JSON remains readable; warn if custom metadata absent. Verify offline, old client edits/deletes, rollback, cross-tab.
- Cloud metadata owner/ETag/merge, independent status; handle partial ledger/metadata arrival, concurrent edits and deletes; no changes to Firebase rules without approval. Authenticated production permission and real iPhone remain separate acceptance gates.
- Confirmed classification suggestions only, no automatic save or silent category changes.
- No V1.5 work until user asks after V1.4.

P1a candidate: catalog management UI + separate IndexedDB key, whole-catalog optimistic compare in readwrite transaction. No assignment yet; do not merge until P1b/P2 local integration is usable. Browser test checks stable ID, archive/reorder/reload and stale tab rejection. P0 UI remains production baseline.

P1b candidate: ledger state and assignment updated in the same readwrite transaction; expected row and expected link compare; archived category can be retained on an existing exact assignment, not newly assigned. History uses stable ID, stale links require explicit category choice before save. Legacy state and Cloud payload remain schema 1. Custom template save blocked pending P2; report explicitly warns fallback grouping; category preference, backup, CSV and Cloud metadata pending. Do not merge this candidate until P2 gates pass. Exact-row fingerprints cannot detect an old client changing a row and then restoring every field exactly; this is a known compatibility limitation.

P2a candidate: read-only report/CSV projection uses validated catalog/link index and stable category IDs, preserves legacy totals and groups API; review links appear separately, archived names retained, CSV reuses existing formula escaping. No state/Cloud mutation. P2b preferences/templates and P2c backup remain pending. Do not merge partial candidate.

P2b1 prepared: local preference is a separate per-type anchor to the last explicitly saved custom row; atomic with ledger/link; only reused if exact row/link, active catalog and canonical category/payment still match. Explicit built-in save clears preference; deletion clears anchor. Old clients saving another fallback row with identical prefs may not invalidate the local preference; this is a draft default only, never reclassifies history. No Cloud or schema change. Templates and backup pending.

P2b2 prepared: custom templates in separate local store, reuse canonical template validation plus stable category ID; ordinary template Cloud/JSON excludes custom rows. Namespaced selection values, explicit local label, reject archived/missing category load and cross-kind update (save new instead). No ledger write until explicit save. Category metadata backup/Cloud pending. Remote ordinary templates can have same name as local custom templates; separate labels/IDs keep both visible, new cross-store duplicate name rejected.

P2c prepared: versioned full JSON bundle includes canonical ledger, catalog, links, local prefs, ordinary/custom templates; excludes credentials and Cloud meta. Legacy backups unchanged. Restore validates and previews existing-row link attachment count, confirms, rechecks exact snapshot in one readwrite transaction, merges without overwrite; conflict aborts all. Existing linked ledger/ordinary template Cloud may sync after explicit restore, disclosed in confirmation. Browser test export/import on fresh context, repeat and conflict. No release until gates pass.
