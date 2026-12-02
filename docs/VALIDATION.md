# Validation: 14.0.0-dev.2

Evidence: locally validated source/ZIP plus owner-reported initial V14 acceptance
on December 2, 2026. Full individual live-case verification remains incomplete.

The build recipe records exact test totals and archive SHA-256 in the external
build report. All regression tests run on actual candidate source with explicit
offline Foundry adapters, then run again using the extracted archive's source.
They validate module logic, not the proprietary Foundry implementation.

Checks include:

- Manifest/JSON, every JavaScript syntax check, Python build syntax, relative
  imports, runtime references and version consistency.
- Explicit complete package inventory, fixed archive metadata, CRC, wrapper
  directory, extracted file hashes and deterministic archive output.
- All five protected V13 files against SHA-256 and Git blob IDs.
- Unchanged root stylesheet/license against their original hashes.
- Complete CSS parse using the included build-only MIT parser, with scoped
  selector inventory and Package/Flat generated-HTML structure checks.
- Dry run, explicit role scope, stale unmanaged role preservation, old snapshots,
  failed/partial/missing restores, rejection/cache preservation, retention,
  serialization, failure recovery, active-GM enforcement and identity change,
  non-GM guards, API compatibility, package cancellation/staging/apply,
  changed-policy guards, invalid/legacy/replacement imports, namespaced export,
  row scope, selection, filters and escaped labels.

No individually recorded comprehensive live result: native 14.371 ownership
serialization, per-role access, INHERIT resolution, install/update/rollback,
themes, focus/resize/detachment and multi-client synchronization. Owner-reported
current satisfactory use is recorded below; do not infer extra test passes. Core API
documentation reviewed for V14 identifies 14.370; 14.371 release notes were
checked separately during the audit. No installed core source was read.

The Exposed filter retains its original raw-role logic. No confirmed native
misclassification was established in the audit; INHERIT cases remain an explicit
acceptance requirement. Assistant raw ownership is checked after configure, with
diagnostics if the native implementation changes it unexpectedly. The existing
GM omission behavior also requires the native serializer acceptance test.

Concurrent manual clients and separate windows using the same GM account are
not coordinated by a distributed transaction. The queue protects a single module
client; active-GM selection limits automatic work among distinct GM identities.

See V14-TEST-PLAN.md for actions, expected results and failure indicators.
Individual matrix cases remain NOT TESTED unless specific evidence is recorded.
This development source checkpoint does not publish a release or deploy anything.

## dev.2 UI and toolbar regression

The 52-case module suite includes Tools availability/registration failure,
non-GM registration/callback denial, rapid search coalescing, focus/caret and
backward selection, respecting changed focus, list scroll and selected pack
preservation, composition input, close cancellation and delayed-render errors.
DOM behavior uses explicit adapters; it is not a browser rendering test.

Five additional offline probes used actual unchanged local ZFT Tools V14
14.0.0-dev.1 source: GM action visibility/callback, player exclusion, repeated
registration without duplicates, organizer hide preferences, and native reset
refresh on late contribution. The Tools repository was not changed. The
source/ZIP suite is reproducible from this package; the separate provider probes
also require that pinned Tools source. Exact provenance is recorded separately.

Owner-reported dev.1 manager interaction established the focus/scroll defects.
The owner later accepted satisfactory current operation without itemizing all
three fixes. Do not silently mark the detailed matrix fully passed.

## Owner acceptance and authorized checkpoint: 2026-12-02

The owner reported the current build is "good enough for now" and "works great
right now", explicitly declined exhaustive testing, and asked to commit it to
the proper repository branch. This accepts 14.0.0-dev.2 as the initial V14
development checkpoint. It does not certify every feature or authorize stable
release/main promotion. No new issues were reported with that acceptance.

Target environment for this work: Foundry 14.371 / D&D5e 6.1.1 / Node 24.22.3.
Those pins come from the migration baseline. The acceptance message did not
supply an independent runtime version dump, per-role results, logs or screenshots.
Record its method as owner-reported current use, not independently observed
execution. Preserve the remaining tests without treating them as a blocker to
this explicitly accepted development checkpoint.

Validated artifact: zft-compendium-visibility-manager-v14.0.0-dev.2.zip,
67,551 bytes, 23 files, SHA-256
3a1257966de4a25cac6b7472b9ddb0850987ac71e9846278b0184c152207b458.
The source and extracted archive each passed all 52 offline regression tests.
Five further actual-ZFT-Tools-code adapter probes passed. CRC/structure,
extracted hashes, protected V13 hashes, CSS parsing, HTML structure and
reproducible archive construction passed.

This commit's executable sources, manifest, stylesheet, tests, build tools,
provenance and protected reference files match the accepted ZIP. Four Markdown
files were updated after acceptance to record the checkpoint and its limits;
the original delivered ZIP and its original build report remain unchanged.
No same-version replacement archive is issued. No runtime version or verified
manifest claim was changed for this documentation closeout.
