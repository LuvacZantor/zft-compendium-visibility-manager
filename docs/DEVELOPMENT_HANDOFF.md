# V14 development handoff

Current V14 development checkpoint: 14.0.0-dev.2, December 2, 2026.

Repository: LuvacZantor/zft-compendium-visibility-manager. Active branch:
develop-v14, this commit. Parent/base commit:
813d4b63fca5343864bafebc1689f2f6eb6c808f. Original V13 runtime source commit:
519b336c272fa57778b989ea79f3b6fb94324456. Main remains at the V13 checkpoint.
The owner explicitly authorized this development-branch source commit after
reporting satisfactory current operation. No merge, tag, Release or main update
was authorized. No server or world changes are performed by this checkpoint.

The accepted manual ZIP's SHA-256 is
3a1257966de4a25cac6b7472b9ddb0850987ac71e9846278b0184c152207b458.
Runtime/tests/protected reference files match that artifact. Only post-build
README/handoff/validation/test-plan notes differ. Do not replace the accepted
archive by rebuilding the same prerelease; use the next dev number for a new
runtime build. BUILD-PROVENANCE.json is immutable original build-time context.

Target Foundry 14.371 / Node 24.22.3 / D&D5e 6.1.1. System independent; no
automation-stack dependencies. Preserve migration stack pins from ZRI.

## dev.2 feedback and scope

Owner reported search losing focus after each letter and selection/Set Hidden
resetting the list to the top. The owner also requested a GM-only Tools button.
These are observed interaction reports; the installed version/core were not
independently read during that feedback, and no permission test result is implied.

The current build adds only those UI/integration corrections to dev.1. Tools is
recommended, not required. Registration uses its stable owner API after init;
button name zft-compendium-manager, shield icon, title Open Compendium Manager.
The callback calls the same guarded opener as the global API. It honors Tools'
layout visibility/ordering and uses Tools' own refresh. No Tools source/settings
are modified. Missing/disabled/incompatible Tools leaves Settings usable.

Search changes are kept in memory immediately, with a 150 ms redraw delay.
_replaceHTML captures focus/selection and table scroll at replacement time,
restores the latest text and both scroll axes, and only restores search focus if
it was still active. Composition waits until completion. Closing cancels pending
search redraws. There are no new settings or permission changes in this revision.

The V14 Tools 14.0.0-dev.1 source was checked with five actual-provider-code
adapter probes: visible GM action/callback, hidden for player, idempotent upsert,
organizer hidden preference, and late-registration reset refresh. The provider's
source hash and remote API baseline are recorded in BUILD-PROVENANCE.json.
This is offline integration evidence, not a live Foundry acceptance result.

The source/ZIP regression suite includes the existing 39 cases and 13 focused
Tools/search/focus/scroll/composition/close cases. The owner subsequently accepted current operation in general. Individual
browser-focus/scroll and GM/player cases were not itemized as PASS; retain the
broader checklist without requiring the owner to repeat the accepted smoke use.

## Runtime changes inherited from dev.1

- Manifest targets generation 14 with no verified claim; namespaced export helper.
- Apply sends only explicitly managed PLAYER/TRUSTED requests. The writer derives
  preservation fields from current ownership at write time, omits GAMEMASTER and
  verifies Assistant preservation after configure.
- Legacy snapshots retain all original fields. Restore changes PLAYER/TRUSTED
  only, preserves saved policy, reports failed/missing records accurately, and
  snapshots current permissions first.
- Snapshots clone history before insertion/trimming. Failed persistence aborts
  subsequent ownership writes. Retention remains ten records.
- Local mutation queue serializes applies, restores, snapshots, staging and
  imports, and recovers after failures. This is not a server-wide transaction.
- Native active GM handles optional ready enforcement, with identity rechecks
  before writes. Default remains OFF; existing saved values are respected.
- Package Apply previews without saving; confirmed choices stage and apply.
  Cancel/X/Escape do not stage package choices. Stage Only remains explicit.
- Confirmed UI operations reject changed saved policy before writing. Invalid or
  foreign import content cannot replace policy; valid raw legacy files remain
  accepted. Replacement, including deliberate empty policy, requires confirmation.
- Package table spans corrected; original CSS and visual design preserved.
- UI listener errors produce a notification and [ZFT] log rather than an
  unhandled async rejection.

## Preservation

All five original files are included verbatim under reference/v13-1.1.3/;
BUILD-PROVENANCE.json pins their hashes. That tree is not loaded by the manifest.
Root LICENSE and styles/zft-cvm.css are also byte-identical to V13.

Preserve module ID, world settings policy/snapshots/enforceOnReady, manager menu
key, original role records, snapshot IDs/labels/timestamps/provenance, absent-pack
policy entries, native isGM semantics (including Assistant), six global API methods,
snapshot:false API option, package/flat views and every staging/apply workflow.
Never modify contained documents, actors/items/activities, pack locks/folders/sort,
mutable content, V13 production or historical releases during compatibility work.

## Validation and outstanding work

Run python3 tools/build.py from any directory. It needs Python 3 and Node 24,
not npm/pip packages. The recipe checks all classified paths, JSON/JS/Python,
references, protected hashes, versions, complete CSS parsing and generated table
structure. It runs regression tests from source and the extracted complete ZIP.

See V14-TEST-PLAN.md. All live cases remain NOT TESTED. Specifically verify the
14.371 ownership serializer/native dialog, actual player/trusted/assistant/GM
access, INHERIT semantics, theme/resize/detached windows and multi-client behavior.
Raw Exposed display logic is unchanged because the audit did not establish a
specific native misclassification. No speculative permission algorithm was added.

Single active-GM identity does not arbitrate separate browser windows logged in as
the same GM. Concurrent manual changes from different clients still depend on
native configuration behavior; the queue only serializes this client. Test these
limits before enabling automatic enforcement in a real world.

Next: retain this accepted initial V14 development checkpoint. The owner said
it is "good enough for now" and "works great right now", declined exhaustive
testing, and approved committing it. Treat that as owner-reported initial
acceptance, not completion of all ownership, restore, role and concurrency tests.
Respond to actual new defects if reported. No stable promotion is requested.

Any GitHub checkpoint requires fresh approval naming this repository,
develop-v14 and the intended files/commit. ZRI checkpoint writes, main promotion,
tags and Releases require their own authorization.
