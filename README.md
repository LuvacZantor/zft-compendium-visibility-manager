# ZFT Compendium Visibility Manager

Current V14 development checkpoint: 14.0.0-dev.2.

GM-only compendium visibility policy manager targeting Foundry 14.371. This is a
locally validated build accepted by the owner for initial V14 use on December 2,
2026. Broader acceptance cases remain pending. The
manifest intentionally has no verified field. The module is system independent;
the migration test environment uses D&D5e 6.1.1 without adding it as a dependency.

Authoritative development and release instructions:
[LuvacZantor/zft-standards](https://github.com/LuvacZantor/zft-standards/blob/main/PROJECT-INSTRUCTIONS.md).
Source baseline: develop-v14 at 813d4b63fca5343864bafebc1689f2f6eb6c808f (V13 1.1.3).
Active V14 branch: develop-v14. This checkpoint commits the accepted development
source; main retains V13. No stable release, tag or main promotion is implied.
See [acceptance evidence and remaining checks](docs/VALIDATION.md).

Accepted manual ZIP: zft-compendium-visibility-manager-v14.0.0-dev.2.zip,
SHA-256 3a1257966de4a25cac6b7472b9ddb0850987ac71e9846278b0184c152207b458.
Runtime, tests and protected references match that delivered ZIP. README/handoff/
validation/test-plan notes were updated after acceptance; the accepted ZIP was
not rebuilt or replaced. BUILD-PROVENANCE.json records the original build-time
state, including its then-uncommitted source, rather than current branch status.

## Features

- Package and Flat views, expandable packages, search and filters.
- Per-pack PLAYER/TRUSTED policy: No Policy, INHERIT, NONE, LIMITED, OBSERVER, OWNER.
- Package controls, child overrides, selection, staged Set Hidden/Remove Policy.
- Stage Only, row Apply, Apply Selected, Apply Package and Apply All Pending.
- Read-only dry run; automatic pre-apply and pre-restore permission snapshots.
- Snapshot restore, policy JSON import/export and optional ready enforcement.
- GM-only Open Compendium Manager action in the optional ZFT Tools toolbar.
- Search keeps focus/caret during refresh; list scrolling survives selection/actions.
- Existing GM console API; no required third-party modules.

## Install and test

Extract zft-compendium-visibility-manager-v14.0.0-dev.2.zip into the V14
user-data Data/modules directory, producing:

```text
Data/modules/zft-compendium-visibility-manager/module.json
```

Discover/enable the module in V14 and reload as needed for manual installation.
Open ZFT Tools -> shield icon, Open Compendium Manager (GM only), or
Configure Settings -> ZFT Compendium Visibility Manager -> Open Manager.
Use a V14-only test world and a disposable pack. Leave automatic enforcement OFF
for the first test. Existing stored settings are preserved, including a previous
ON value, so check an existing world's configuration before loading it.

[First test and full acceptance checklist](docs/V14-TEST-PLAN.md).
Use the row Apply control when testing one pack. A UI filter does not limit
Apply All Pending. Snapshot restore covers all available packs recorded in the
snapshot; it does not change saved policy.

## Permission and persistence model

The module uses native CompendiumCollection.configure({ ownership }). It never
edits contained documents, Actors, Items, Activities, assets or pack content. Only
explicitly managed PLAYER/TRUSTED values change. Current Assistant configuration
is preserved, GAMEMASTER is omitted from writes, and native Foundry permissions
remain authoritative. Foundry's isGM also includes Assistant users, as before.

World settings retain the original namespace and keys: policy, snapshots and
enforceOnReady. Defaults remain empty policy and enforcement OFF. Existing
snapshots retain their IDs, labels, timestamps, provenance and full role records.
The original ten-snapshot storage cap remains in effect. Restore uses only
PLAYER/TRUSTED from those records and reports skipped/missing packs.

Choosing a row policy or Set Hidden stages settings. Stage Only saves package
choices without changing permissions. Apply Package previews current choices,
then stages/applies after confirmation; Cancel/X/Escape leave those package
choices unsaved. Import replaces saved policy only after validation and an
explicit replacement confirmation; legacy raw-policy files remain supported.
None of these staging/import operations edits live pack permissions.

Automatic enforcement is performed by the native active GM when enabled. Local
mutation operations are serialized. This does not provide distributed locking
between concurrent manual clients or duplicate windows using the same GM account.
See the live multi-client tests before enabling enforcement for routine use.

## Console API

```js
ZFTCompendiumVisibility.open();
ZFTCompendiumVisibility.diff();
await ZFTCompendiumVisibility.snapshot("Before manual changes");
await ZFTCompendiumVisibility.apply();
await ZFTCompendiumVisibility.restore("snapshot-id");
ZFTCompendiumVisibility.exportPolicy();
```

The existing apply({ snapshot: false }) option remains available for deliberate
API use. The standard UI keeps automatic snapshots. Apply returns the original
per-pack result array; restore additionally returns an attempted/succeeded/failed
summary with skipped packs and results. Diff retains its existing object shape.

## Build and provenance

Run python3 tools/build.py with Python 3 and Node 24. No npm/pip setup is needed.
The complete manual ZIP includes runtime code, docs, tests, build recipe and
byte-preserved V13 files under reference/v13-1.1.3/. That reference is not loaded.
BUILD-PROVENANCE.json records source hashes and target pins. See
[development handoff](docs/DEVELOPMENT_HANDOFF.md) and
[validation limitations](docs/VALIDATION.md). The build emits an external JSON
report with archive hash, file hashes, protected-source checks, CSS/HTML checks,
and tests run from source and the extracted ZIP.

Root LICENSE and stylesheet are unchanged. Module ID, settings, API names,
pack identities, content and V13 source/history are preserved. Binary rollback
does not undo changed permissions; retain a tested V14 state backup and use
verified permission snapshots or recorded native settings when restoring state.

## 14.0.0-dev.2

- Added GM-only Open Compendium Manager to enabled ZFT Tools via its registerTool
  API. The existing Settings/console entry remains available without Tools.
- Search redraws after a short typing pause and preserves focus, selection/caret
  and the latest text. It does not take focus back after choosing another control.
- List refreshes preserve vertical/horizontal scrolling and existing selections,
  including after Set Hidden and policy actions.
- Composition input is not interrupted; pending search work is cancelled on close.
- No policy, snapshot, permission, theme or V13-reference migrations.
- Added focused UI/Tools regression coverage. Owner accepted initial operation;
  the full live acceptance matrix remains incomplete.

## 14.0.0-dev.1

- Initial V14 test conversion; metadata and namespaced policy export.
- Scoped ownership writes preserve live unmanaged roles and Assistant state.
- Snapshot restore respects the PLAYER/TRUSTED-only scope and reports outcomes.
- Cancelled package apply no longer saves choices; validated imports require
  replacement confirmation and reject unrelated/invalid content before saving.
- Snapshot history is cloned before saving; failed snapshots prevent pack writes.
- Local mutation queue, active-GM enforcement and changed-policy confirmation guards.
- Package table column alignment and async UI error reporting corrected.
- Added regression tests, complete deterministic build recipe and preserved V13 reference.
- Live Foundry 14.371 acceptance remains pending.

## Historical V13 changelog

## 1.0.1
- Fixed the Settings submenu not appearing on Foundry VTT 13.351.
- Migrated the manager UI from legacy Application to native ApplicationV2.
- Migrated confirmation dialogs to DialogV2.
- Added positive `[ZFT] 🖥️ UI` render confirmation logging.

## 1.0.2
- Redesigned the manager around Current -> Desired -> Status -> Apply.
- Added per-row Apply.
- Added row selection and Select Filtered.
- Added Apply Selected.
- Added Set Hidden for selected rows.
- Renamed Unmanage semantics in the UI to Remove Policy / No Policy.
- Added Pending and Compliant filters/statuses.
- Added contextual help explaining live ownership versus staged policy.
- Preserved dry-run, automatic snapshots, restore, import/export, and optional enforcement.
- Added targeted selection/apply confirmation logs.

## 1.1.0
- Added Package View as the default administrative view.
- Added expandable/collapsible package rows with dynamically rendered child compendiums.
- Added per-package exposure/hidden/pending/unmanaged summary counts.
- Added package-level PLAYER/TRUSTED policy staging.
- Added Set Hidden, Remove Policy, and Apply Pending actions per package.
- Package actions write explicit policy to each child compendium; no artificial package inheritance layer is introduced.
- Retained Flat View for forensic auditing and cross-package searches.
- Existing filters continue to work in both Package View and Flat View.
- Added package-level selection and package-aware diagnostics.

## 1.1.1
- Fixed Foundry V13 ownership serialization when applying compendium policy.
- Writes now mirror native role constraints: ZFT varies PLAYER/TRUSTED only and serializes ASSISTANT/GAMEMASTER as OWNER.
- Stopped round-tripping getter-only/effective `GAMEMASTER: INHERIT` into `CompendiumCollection.configure()`.
- Added post-write verification of PLAYER/TRUSTED ownership.
- Added targeted ownership payload/current-state diagnostics on failure.
- `applyCollections()` now returns attempted/succeeded/failed structured results.
- Fixed package-level false-success logging when one or more writes fail.

## 1.1.2
- Corrected v1.1.1's ownership-role assumption.
- GAMEMASTER is now omitted entirely from CompendiumCollection.configure() ownership writes.
- Assistant Gamemaster ownership is preserved exactly as Foundry currently reports it.
- ZFT only overrides the PLAYER/TRUSTED roles managed by the current policy.
- Existing configurable role values are preserved, including INHERIT/NONE/LIMITED/OBSERVER/OWNER when Foundry reports them.
- Updated diagnostics to explicitly report preserved Assistant state and omitted GM state.

## 1.1.3
- Fixed Package View apply workflow.
- Apply Package now consumes current package PLAYER/TRUSTED dropdown selections directly.
- Package dropdown selections are staged automatically immediately before apply.
- Existing staged child policies can still be applied when package dropdowns remain No Change.
- Renamed Stage Package to Stage Only to clarify that it does not write Foundry permissions.
- Apply Package is no longer disabled merely because policy has not yet been staged.
- Added package-stage/apply/cancel confirmation diagnostics.
