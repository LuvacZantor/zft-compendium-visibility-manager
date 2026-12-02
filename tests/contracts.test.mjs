import test from 'node:test';
import assert from 'node:assert/strict';
import {pack, harness, plain} from './harness.mjs';

const hidden = {PLAYER:'NONE', TRUSTED:'NONE'};
const saved = (packs, id='old') => ({id,label:id,createdAt:'2026-01-01T00:00:00Z',foundry:'13.351',system:'dnd5e@5.2.5',packs});
const file = value => ({text:async()=>JSON.stringify(value)});

function target(row) {
  const listeners = new Map();
  return {closest:()=>row,addEventListener:(type,fn)=>listeners.set(type,fn),
    fire(type='click') {return listeners.get(type)({currentTarget:this});}};
}

async function ui(h, {singles={}, groups={}}={}) {
  const app=new h.App();
  app.element={querySelector:s=>singles[s]??null,querySelectorAll:s=>groups[s]??[]};
  await app._onRender({},{});
  return app;
}

async function packageUI(h, {action='apply-package', name='world', player='NONE', trusted='NO_CHANGE'}={}) {
  const row={dataset:{package:name},querySelector:s=>({value:s.includes('PLAYER')?player:trusted})};
  const button=target(row);
  const app=await ui(h,{groups:{[`[data-action='${action}']`]:[button]}});
  return {app,button};
}

test('registers original settings/menu keys; startup does not mutate packs or history', async()=>{
  const p=pack(), h=harness({packs:[p]});
  for(const fn of h.hooks.get('init')) await fn();
  assert.deepEqual([...h.settings.keys()],['policy','snapshots','enforceOnReady']);
  assert.equal(h.settings.get('enforceOnReady').default,false);
  assert.equal(h.settings.get('snapshots').scope,'world');
  assert.equal(h.menus.get('manager').restricted,true);
  for(const fn of h.hooks.get('ready')) await fn();
  assert.equal(h.writes.length,0); assert.equal(p.writes.length,0);
  assert.deepEqual(Object.keys(h.context.ZFTCompendiumVisibility),['open','diff','snapshot','apply','restore','exportPolicy']);
});

test('dry-run retains full diff shape and has zero mutations',()=>{
  const p=pack(),h=harness({packs:[p],policy:{'world.test':{PLAYER:'NONE'}}});
  const diff=plain(h.core.buildDiff());
  assert.equal(diff.length,1);assert.deepEqual(diff[0].changes,{PLAYER:{from:'OBSERVER',to:'NONE'}});
  assert.equal(diff[0].desired.ASSISTANT,'OWNER');
  assert.equal(h.writes.length,0);assert.equal(p.writes.length,0);
});

test('selected apply deduplicates and only touches selected packs',async()=>{
  const a=pack('world.a'),b=pack('world.b'),h=harness({packs:[a,b],policy:{'world.a':hidden,'world.b':hidden}});
  const result=await h.core.applyCollections(['world.a','world.a']);
  assert.equal(result.attempted,1);assert.equal(result.succeeded,1);assert.equal(b.writes.length,0);
  assert.equal(h.data.snapshots.length,1);assert.equal(h.data.snapshots[0].packs['world.a'].PLAYER,'OBSERVER');
});

test('apply preserves concurrent Assistant and unmanaged Trusted changes during snapshot save',async()=>{
  const p=pack(),h=harness({packs:[p],policy:{'world.test':{PLAYER:'NONE'}},onSet(key){
    if(key==='snapshots'){p.ownership.ASSISTANT='LIMITED';p.ownership.TRUSTED='OWNER';}
  }});
  const results=await h.core.applyPolicy();
  assert.equal(results[0].ok,true);assert.equal(p.ownership.PLAYER,'NONE');
  assert.equal(p.ownership.ASSISTANT,'LIMITED');assert.equal(p.ownership.TRUSTED,'OWNER');
  assert.equal(Object.hasOwn(p.writes[0].ownership,'GAMEMASTER'),false);
});

test('explicitly managed Trusted role still receives its requested value',async()=>{
  const p=pack(),h=harness({packs:[p],policy:{'world.test':hidden},onSet(key){if(key==='snapshots')p.ownership.TRUSTED='OWNER';}});
  await h.core.applyPolicy();assert.equal(p.ownership.TRUSTED,'NONE');
});

test('legacy snapshot restores only Player/Trusted; leaves policy and elevated roles intact',async()=>{
  const p=pack(),original=saved({'world.test':{...hidden,ASSISTANT:'NONE',GAMEMASTER:'NONE'}});
  const h=harness({packs:[p],snapshots:[original],policy:{'world.test':{PLAYER:'OBSERVER'}}});
  const result=await h.core.restoreSnapshot('old');
  assert.equal(result.succeeded,1);assert.equal(p.ownership.PLAYER,'NONE');assert.equal(p.ownership.ASSISTANT,'OWNER');
  assert.equal(p.ownership.GAMEMASTER,'INHERIT');assert.deepEqual(h.data.snapshots[1],original);
  assert.deepEqual(h.data.policy,{'world.test':{PLAYER:'OBSERVER'}});
});

test('restore reports failed and missing packs with no success-style completion',async()=>{
  const p=pack('world.fail',{}, {fail:true}),h=harness({packs:[p],snapshots:[saved({'world.fail':hidden,'world.gone':hidden})]});
  const result=await h.core.restoreSnapshot('old');
  assert.equal(result.failed,1);assert.equal(result.succeeded,0);assert.equal(result.skipped.length,1);
  assert.equal(h.logs.some(l=>l.level==='log'&&String(l.args[0]).includes('✅ Restore complete')),false);
});

test('restore validates snapshot container before taking a new snapshot',async()=>{
  const h=harness({snapshots:[saved([])]});
  await assert.rejects(h.core.restoreSnapshot('old'),/valid pack records/);assert.equal(h.writes.length,0);
});

test('malformed ownership is reported as a per-pack restore failure',async()=>{
  const p=pack(),h=harness({packs:[p],snapshots:[saved({'world.test':null})]});
  const result=await h.core.restoreSnapshot('old');
  assert.equal(result.failed,1);assert.equal(result.failures[0].reason,'invalid-ownership');assert.equal(p.writes.length,0);
});

test('snapshot rejection preserves cached history and aborts apply',async()=>{
  const p=pack(),h=harness({packs:[p],policy:{'world.test':hidden},snapshots:[{id:'existing'}],onSet(key){if(key==='snapshots')throw Error('save rejected');}});
  await assert.rejects(h.core.applyPolicy(),/save rejected/);
  assert.deepEqual(h.data.snapshots,[{id:'existing'}]);assert.equal(p.writes.length,0);
});

test('snapshot retention remains ten; restoring oldest retained record survives trimming',async()=>{
  const p=pack(),snapshots=Array.from({length:10},(_,i)=>saved({'world.test':hidden},`saved-${i}`));
  const h=harness({packs:[p],snapshots});
  const result=await h.core.restoreSnapshot('saved-9');
  assert.equal(result.succeeded,1);assert.equal(h.data.snapshots.length,10);
  assert.equal(h.data.snapshots.some(s=>s.id==='saved-9'),false);assert.equal(p.ownership.PLAYER,'NONE');
});

test('overlapping apply calls serialize, recalculate drift and avoid duplicate writes',async()=>{
  const p=pack(),h=harness({packs:[p],policy:{'world.test':hidden}});
  await Promise.all([h.core.applyPolicy(),h.core.applyPolicy()]);
  assert.equal(p.writes.length,1);assert.equal(h.data.snapshots.length,1);
});

test('queue recovers after a rejected operation',async()=>{
  let fail=true;const p=pack(),h=harness({packs:[p],policy:{'world.test':hidden},onSet(key){if(key==='snapshots'&&fail)throw Error('save rejected');}});
  await assert.rejects(h.core.applyPolicy());fail=false;await h.core.applyPolicy();assert.equal(p.writes.length,1);
});

test('overlapping policy edits preserve both updates',async()=>{
  const h=harness();await Promise.all([
    h.core.updatePolicy(p=>p['world.a']={PLAYER:'NONE'}),
    h.core.updatePolicy(p=>p['world.b']={TRUSTED:'LIMITED'})]);
  assert.deepEqual(h.data.policy,{'world.a':{PLAYER:'NONE'},'world.b':{TRUSTED:'LIMITED'}});
});

test('only active GM automatically enforces when two GM clients become ready',async()=>{
  const p=pack(),shared={policy:{'world.test':hidden},snapshots:[],enforceOnReady:true};
  const a=harness({packs:[p],shared}),b=harness({packs:[p],shared});b.context.game.user.id='gm-two';
  await Promise.all([a.hooks.get('ready')[0](),b.hooks.get('ready')[0]()]);
  assert.equal(p.writes.length,1);assert.equal(shared.snapshots.length,1);
  assert(b.logs.some(l=>String(l.args[1]).includes('not the active GM')));
});

test('automatic enforcement stops if active GM changes while its snapshot saves',async()=>{
  const p=pack();let h;h=harness({packs:[p],policy:{'world.test':hidden},onSet(key){
    if(key==='snapshots')h.context.game.users.activeGM={id:'another-gm'};
  }});
  await h.core.enforcePolicy();assert.equal(p.writes.length,0);
});

test('non-GM high-level and privileged mutation paths reject writes',async()=>{
  const p=pack(),h=harness({packs:[p],gm:false,policy:{'world.test':hidden}});
  await h.core.applyPolicy();await h.core.restoreSnapshot('old');await h.core.createSnapshot();
  const low=await h.core.applyOwnership('world.test',hidden);assert.equal(low.reason,'permission-denied');
  await assert.rejects(h.core.setPolicy({}));await assert.rejects(h.core.setSnapshots([]));
  for(const fn of h.hooks.get('ready'))await fn();
  assert.equal(h.context.ZFTCompendiumVisibility,undefined);assert.equal(h.writes.length,0);assert.equal(p.writes.length,0);
});

test('API snapshot:false option remains available and regular API signatures remain usable',async()=>{
  const p=pack(),h=harness({packs:[p],policy:{'world.test':hidden}});
  for(const fn of h.hooks.get('ready'))await fn();
  const api=h.context.ZFTCompendiumVisibility;
  assert.equal(api.diff().length,1);const results=await api.apply({snapshot:false});
  assert.equal(results[0].ok,true);assert.equal(h.data.snapshots.length,0);
  await api.snapshot('manual');assert.equal(h.data.snapshots[0].label,'manual');
  assert.equal(api.open() instanceof h.App,true);
});

test('writer detects unexpected Assistant mutation during native configuration',async()=>{
  const p=pack(),native=p.configure;p.configure=async function(payload){await native.call(this,payload);this.ownership.ASSISTANT='NONE';};
  const h=harness({packs:[p]});const result=await h.core.applyOwnership('world.test',{PLAYER:'NONE'});
  assert.equal(result.ok,false);assert.equal(result.reason,'verification-failed');
});

test('invalid desired role level is rejected before native configure',async()=>{
  const p=pack(),h=harness({packs:[p]});const result=await h.core.applyOwnership('world.test',{PLAYER:'EVERYONE'});
  assert.equal(result.reason,'invalid-ownership');assert.equal(p.writes.length,0);
});

test('cancelled package apply never stages policy, snapshots or permissions',async()=>{
  const p=pack(),h=harness({packs:[p],confirm:false});const {button}=await packageUI(h);await button.fire();
  assert.equal(h.writes.length,0);assert.equal(p.writes.length,0);
  assert.equal(h.dialogs[0].rejectClose,false);assert.equal(h.dialogs[0].modal,true);
});

test('dismissed package confirmation is also a clean cancellation',async()=>{
  const h=harness({confirm:null});const {button}=await packageUI(h);await button.fire();assert.equal(h.writes.length,0);
});

test('confirmed package apply stages current choices and only writes that package',async()=>{
  const a=pack('world.a'),b=pack('world.b'),other=pack('other.a'),h=harness({packs:[a,b,other]});
  const {button}=await packageUI(h,{trusted:'NONE'});await button.fire();
  assert.deepEqual(h.data.policy,{'world.a':hidden,'world.b':hidden});
  assert.equal(a.writes.length,1);assert.equal(b.writes.length,1);assert.equal(other.writes.length,0);
  assert.deepEqual(h.writes.map(w=>w.key),['snapshots','policy']);
});

test('confirmed package policy can manage already-compliant packs without permission writes',async()=>{
  const p=pack('world.test',{PLAYER:'NONE'}),h=harness({packs:[p]});const {button}=await packageUI(h);await button.fire();
  assert.deepEqual(h.data.policy,{'world.test':{PLAYER:'NONE'}});assert.equal(p.writes.length,0);assert.equal(h.data.snapshots.length,0);
});

test('No Change package controls apply existing staged child policies',async()=>{
  const p=pack(),h=harness({packs:[p],policy:{'world.test':hidden}});
  const {button}=await packageUI(h,{player:'NO_CHANGE',trusted:'NO_CHANGE'});await button.fire();
  assert.equal(p.writes.length,1);assert.equal(h.writes.some(w=>w.key==='policy'),false);
});

test('Stage Only stores choices without snapshots or permission writes',async()=>{
  const p=pack(),h=harness({packs:[p]});const {button}=await packageUI(h,{action:'stage-package-policy'});await button.fire();
  assert.equal(h.data.policy['world.test'].PLAYER,'NONE');assert.equal(p.writes.length,0);assert.equal(h.data.snapshots.length,0);
});

test('policy changes during package confirmation abort without overwriting other work',async()=>{
  let h;h=harness({confirm:()=>{h.data.policy['other.pack']={PLAYER:'LIMITED'};return true;}});
  const {button}=await packageUI(h);await button.fire();
  assert.deepEqual(h.data.policy,{'other.pack':{PLAYER:'LIMITED'}});assert.equal(h.writes.length,0);
  assert(h.notices.some(n=>n.level==='error'&&n.text.includes('changed while confirming')));
});

test('policy changes during snapshot save abort package staging and permission writes',async()=>{
  const p=pack();let h;h=harness({packs:[p],onSet(key){if(key==='snapshots')h.data.policy['other.pack']={PLAYER:'LIMITED'};}});
  const {button}=await packageUI(h);await button.fire();
  assert.equal(p.writes.length,0);assert.deepEqual(h.data.policy,{'other.pack':{PLAYER:'LIMITED'}});
  assert.equal(h.writes.some(w=>w.key==='policy'),false);
});

test('UI snapshot-save errors are reported without an unhandled listener rejection',async()=>{
  const p=pack(),h=harness({packs:[p],onSet(key){if(key==='snapshots')throw Error('test snapshot failure');}});
  const {button}=await packageUI(h);await assert.doesNotReject(button.fire());
  assert.equal(p.writes.length,0);assert.deepEqual(h.data.policy,{});
  assert(h.notices.some(n=>n.level==='error'&&n.text.includes('test snapshot failure')));
});

test('unrelated or partially invalid JSON cannot replace existing policy',async()=>{
  const h=harness({policy:{'world.test':hidden}});
  for(const value of [{notAPolicy:'anything'},{'world.ok':hidden,'world.bad':{PLAYER:'BAD'}},{'world.test':{PLAYER:null}},[],{module:'foreign',policy:{}},JSON.parse('{"__proto__":{"PLAYER":"NONE"}}')]){
    const result=await h.core.importPolicy(file(value));assert.equal(result.imported,0);
  }
  assert.deepEqual(h.data.policy,{'world.test':hidden});assert.equal(h.writes.length,0);assert.equal(h.dialogs.length,0);
});

test('valid legacy imports preserve absent-pack records and never apply permissions',async()=>{
  const p=pack(),h=harness({packs:[p]});const policy={'world.test':hidden,'disabled.pack':{TRUSTED:'INHERIT'}};
  const result=await h.core.importPolicy(file(policy));
  assert.equal(result.imported,2);assert.deepEqual(h.data.policy,policy);assert.equal(p.writes.length,0);
});

test('import replacement cancellation preserves current policy',async()=>{
  const h=harness({policy:{'world.test':hidden},confirm:false});await h.core.importPolicy(file({}));
  assert.deepEqual(h.data.policy,{'world.test':hidden});assert.equal(h.writes.length,0);
});

test('deliberate empty policy import is confirmed and clears only policy',async()=>{
  const p=pack(),h=harness({packs:[p],policy:{'world.test':hidden}});
  const result=await h.core.importPolicy(file({module:h.core.ID,policy:{}}));
  assert.equal(result.removed,1);assert.deepEqual(h.data.policy,{});assert.equal(p.writes.length,0);
});

test('export uses documented namespace and its envelope round-trips',async()=>{
  const h=harness({policy:{'world.test':hidden}});h.core.exportPolicy();
  assert.equal(h.downloads.length,1);const [data,mime,name]=h.downloads[0];assert.equal(mime,'application/json');assert.match(name,/^zft-cvm-policy-\d+\.json$/);
  const payload=JSON.parse(data);assert.equal(payload.version,'14.0.0-dev.2');
  const next=harness();await next.core.importPolicy({text:async()=>data});assert.deepEqual(next.data.policy,h.data.policy);
});

test('row Apply changes exactly one pack even when global policy has other pending entries',async()=>{
  const a=pack('world.a'),b=pack('world.b'),h=harness({packs:[a,b],policy:{'world.a':hidden,'world.b':hidden}});
  const button=target({dataset:{collection:'world.a'}});await ui(h,{groups:{"[data-action='apply-row']":[button]}});await button.fire();
  assert.equal(a.writes.length,1);assert.equal(b.writes.length,0);
});

test('selected hide/remove remain staged operations preserving unrelated policy',async()=>{
  const h=harness({policy:{'other.pack':hidden}}),hide=target(),remove=target();
  const app=await ui(h,{singles:{"[data-action='hide-selected']":hide,"[data-action='remove-selected-policy']":remove}});app.selected.add('world.test');
  await hide.fire();assert.deepEqual(h.data.policy,{'world.test':hidden,'other.pack':hidden});
  await remove.fire();assert.deepEqual(h.data.policy,{'other.pack':hidden});assert.equal(h.data.snapshots.length,0);
});

test('Package and Flat views retain matching table column spans and escaped labels',()=>{
  const p=pack();p.title='<script>unsafe</script>';const h=harness({packs:[p]}),app=new h.App();app.expandedPackages.add('world');
  for(const mode of ['PACKAGE','FLAT']){
    app.viewMode=mode;const html=app._buildHtml();assert(!html.includes('<script>'));assert(html.includes('&lt;script&gt;'));
    const columns=row=>[...row.matchAll(/<(?:td|th)(?=[\s>])([^>]*)>/g)].reduce((sum,m)=>sum+Number(/colspan="(\d+)"/.exec(m[1])?.[1]??1),0);
    const header=columns(/<thead>([\s\S]*?)<\/thead>/.exec(html)[1]);
    for(const row of /<tbody>([\s\S]*?)<\/tbody>/.exec(html)[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g))assert.equal(columns(row[1]),header);
    app.search='no matches';const empty=app._buildHtml();assert(empty.includes(`colspan="${header}" class="zft-empty"`));app.search='';
  }
});

test('search, package/type/status filters and pending/compliant states remain available',()=>{
  const a=pack('world.a'),b=pack('other.b',hidden),h=harness({packs:[a,b],policy:{'world.a':hidden,'other.b':hidden}}),app=new h.App();
  app.visibilityFilter='PENDING';assert.equal(app._filteredEntries()[0].collection,'world.a');
  app.visibilityFilter='COMPLIANT';assert.equal(app._filteredEntries()[0].collection,'other.b');
  app.visibilityFilter='ALL';app.packageFilter='world';app.typeFilter='Item';app.search='world.a';assert.equal(app._filteredEntries().length,1);
  app.search='absent';assert.equal(app._filteredEntries().length,0);
});

test('snapshot provenance remains system independent and stores original role records',async()=>{
  const h=harness();h.context.game.system={id:'another-system',version:'1.2.3'};
  const s=await h.core.createSnapshot('system-independent');assert.equal(s.system,'another-system@1.2.3');
  assert.deepEqual(Object.keys(s.packs['world.test']),['PLAYER','TRUSTED','ASSISTANT','GAMEMASTER']);assert.equal(s.foundry,'14.371');
});
