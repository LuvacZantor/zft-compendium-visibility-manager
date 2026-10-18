# ZFT Compendium Visibility Manager

## Development standards

Zantor's Realms maintains its authoritative Foundry module development, validation, compatibility, and release policies in a centrally managed, private ZFT standards repository. New feature development is **Foundry V14-first**; the existing version numbers, supported environments, and release history documented here remain unchanged. This documentation notice does not imply V14 compatibility for a previously V13-only build.


Foundry VTT V13 GM-only compendium visibility policy manager.

## Version
1.1.3

## Features
- Reads all `game.packs`
- Manages only PLAYER and TRUSTED role visibility
- Leaves ASSISTANT and GAMEMASTER ownership untouched
- Per-pack policy: Unmanaged / INHERIT / NONE / LIMITED / OBSERVER / OWNER
- Search and filters
- Hide/unmanage filtered packs
- Dry-run
- Automatic pre-apply snapshots
- Restore snapshots
- Policy JSON import/export
- Optional enforcement on `ready`
- Public GM API: `globalThis.ZFTCompendiumVisibility`

## Installation
Copy the `zft-compendium-visibility-manager` directory into:

`FoundryVTT/Data/modules/`

Restart Foundry, enable **ZFT Compendium Visibility Manager** in the world, then open:

**Game Settings -> Configure Settings -> Module Settings -> ZFT Compendium Visibility Manager -> Open Manager**

## Safety Model
The module never edits compendium documents. It only calls the Foundry V13
`CompendiumCollection.configure({ ownership })` API for managed packs.

By default:
- no packs are managed
- enforcement is OFF
- nothing changes until the GM explicitly applies a policy
- an automatic snapshot is made before each apply/restore

## Suggested first test
1. Enable the module.
2. Open Manager.
3. Filter to one harmless test pack.
4. Set PLAYER/TRUSTED to NONE.
5. Run Dry Run.
6. Verify console logs.
7. Apply Policy.
8. Log in with a normal player and verify the pack is no longer visible.
9. Restore the automatic snapshot and verify visibility returns.

## Console API
```js
ZFTCompendiumVisibility.open();
ZFTCompendiumVisibility.diff();
await ZFTCompendiumVisibility.snapshot("Before manual changes");
await ZFTCompendiumVisibility.apply();
ZFTCompendiumVisibility.exportPolicy();
```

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
