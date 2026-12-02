# V14 acceptance checklist: 14.0.0-dev.2

Initial current use accepted by owner on December 2, 2026. Individual live
matrix cases remain NOT TESTED unless specifically evidenced. Offline tests and
fixtures do not run Foundry Core. See VALIDATION.md for the acceptance scope.

Prerequisites: Foundry 14.371, Node 24.22.3, D&D5e 6.1.1, disposable V14-only
test world/pack and GM plus PLAYER/TRUSTED clients. Preserve a V14 state backup
and previous installed binary. No V13 data import or change is required.
Automatic enforcement defaults OFF, but an already saved ON value is preserved;
check existing configuration before loading a world with a saved policy.

## dev.2 first checks

1. With a compatible V14 ZFT Tools enabled, reload as GM. Open ZFT Tools and
   click the shield action titled Open Compendium Manager. One action appears;
   the Player layout/client has none. If hidden in the organizer, its existing
   preference is honored. Settings/console still work with Tools disabled.
2. Click Search once and type a full word quickly. After a short pause results
   update while focus stays in the field. Edit in the middle, select/replace text,
   paste, clear and backspace. Text and caret must stay correct.
3. Type and then Tab/click another control before the delayed redraw. Focus must
   stay on the chosen control. Close while a search update is pending; the window
   must stay closed.
4. In a long list, scroll well down (and sideways if applicable), select one pack,
   and use Set Hidden or Remove Policy. The refresh must retain position and the
   selection. Test Package and Flat views. No permission change occurs until Apply.

The owner reported the search and scroll defects after the first ZIP. Exact
installed runtime versions were not independently captured. The owner subsequently accepted satisfactory current operation. These specific
cases were not individually itemized as PASS; keep this checklist as remaining
coverage rather than requiring exhaustive tests for the accepted checkpoint.

## Permission test inherited from dev.1

1. Extract the manual ZIP into the V14 user-data modules directory. Confirm
   modules/zft-compendium-visibility-manager/module.json is directly inside the
   module directory. Discover/enable the module in V14 and reload as needed.
2. Open Configure Settings, ZFT Compendium Visibility Manager, Open Manager.
   Confirm version 14.0.0-dev.2 in the console and leave enforcement OFF.
3. Find one disposable pack. Record its native PLAYER/TRUSTED/ASSISTANT values.
   Use Flat View for an unambiguous single-pack row. Set Hidden stages a policy.
4. Dry Run: expected pending PLAYER/TRUSTED changes, no live permission changes.
   Apply on that row, confirm: automatic snapshot and exactly one pack updated.
   A UI search/filter does not limit Apply All Pending.
5. In a normal player client verify the pack disappears and its content cannot
   be accessed beyond native permissions. Reconnect and check again.
6. Restore the automatic pre-row snapshot. This restores PLAYER/TRUSTED for all
   available packs recorded in that snapshot. Assistant state and saved policy
   remain unchanged. Verify the original visibility returns. With no other
   intervening pack changes, unrelated packs retain their prior state.

Expected [ZFT] diagnostics: Init/Ready version 14.0.0-dev.2, Snapshot before
Ownership write, GAMEMASTER omitted, Assistant preserved, then truthful apply or
restore result counts. A failed snapshot must prevent ownership writes. A failed
pack must be reported as failed, not silently treated as success.

## Full acceptance

| ID | Action and expected result | Live result |
| --- | --- | --- |
| CVM-01 | Opening/default startup changes no settings, permissions or documents; same pack IDs/counts/locks/folders/sort | NOT TESTED |
| CVM-02 | Row Apply, Selected Apply and Package Apply affect exactly their stated scope; global Apply affects all managed pending packs | NOT TESTED |
| CVM-03 | PLAYER and TRUSTED NONE/LIMITED/OBSERVER/OWNER/INHERIT match native access, sidebar/search/content and reconnect behavior | NOT TESTED |
| CVM-04 | Every native Assistant setting is preserved across apply/restore; GM remains able to access packs; payload agrees with installed native dialog/schema | NOT TESTED |
| CVM-05 | Cancel/X/Escape on package apply make no new package-policy, snapshot or permission writes; Stage Only intentionally saves policy only | NOT TESTED |
| CVM-06 | Legacy 1.1.3 snapshot restores intended roles; absent pack is skipped and reported; full snapshot history records are retained unchanged, subject to original ten-record cap | NOT TESTED |
| CVM-07 | Policy export/reimport and raw legacy imports work; malformed/foreign/partly invalid files preserve current policy; replacement/empty import shows confirmation | NOT TESTED |
| CVM-08 | Snapshot rejection, one rejected pack, retry and double-click produce clear results; no writes follow failed snapshot | NOT TESTED |
| CVM-09 | Two different GM clients: one automatic executor; OFF stays inactive; active-GM changes during pending work cause old executor to stop | NOT TESTED |
| CVM-10 | Concurrent manual edits and separate windows logged in as the same GM do not lose unrelated policy/permissions; record native limits rather than claiming distributed locking | NOT TESTED |
| CVM-11 | Package/Flat layouts, filters, search, selection, long labels, zoom, resize, keyboard, light/dark themes and supported detached windows work | NOT TESTED |
| CVM-12 | All six public API methods work; snapshot:false option remains; non-GM mutation is denied; optional automation modules need not be active | NOT TESTED |
| CVM-13 | No changed Actor/Item/Activity/content records, pack content counts, UUIDs, media, locks/folders/sort or V13 data | NOT TESTED |
| CVM-15 | GM-only Tools action plus uninterrupted search/caret, no focus stealing and scroll preservation in both views | NOT TESTED |
| CVM-14 | Clean manual extraction installs at the expected path and module loads without console errors; rollback to recorded V14 state works | NOT TESTED |

For each result record world, core/system/module versions, role, action, expected
versus actual behavior, relevant [ZFT] or red-console errors, and PASS/FAIL.
For role-preservation failures, capture the ownership write payload and native
ownership values before/after. Do not copy full licensed compendium contents.

Restore changes permissions, not saved policy; enabled enforcement can reapply
that policy later. Binary rollback alone cannot reverse already changed pack
permissions. Use a verified permission snapshot or recorded native settings.
