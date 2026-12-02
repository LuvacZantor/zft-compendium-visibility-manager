import test from 'node:test';
import assert from 'node:assert/strict';
import {harness, pack} from './harness.mjs';

function clock() {
  let n=0;const pending=new Map();
  return {setTimeout(fn,delay){const id=++n;pending.set(id,{fn,delay});return id;},
    clearTimeout(id){pending.delete(id);}, pending,
    async flush(){const jobs=[...pending.values()];pending.clear();for(const job of jobs)await job.fn();}};
}

function searchInput(document,value='') {
  const listeners=new Map();
  return {value,ownerDocument:document,selectionStart:value.length,selectionEnd:value.length,selectionDirection:'none',
    addEventListener(type,handler){listeners.set(type,handler);},
    fire(type='input',extra={}){return listeners.get(type)({currentTarget:this,...extra});},
    focus(options){this.focusOptions=options;document.activeElement=this;},
    setSelectionRange(start,end,direction){this.selectionStart=start;this.selectionEnd=end;this.selectionDirection=direction;}};
}

async function searchApp(h, search) {
  const app=new h.App();app.rendered=true;
  app.element={querySelector:s=>s==='.zft-search'?search:null,querySelectorAll:()=>[]};
  await app._onRender({},{});
  return app;
}

function replaceFixture({focused=true,value='spell',top=740,left=125}={}) {
  const document={activeElement:null},oldInput=searchInput(document,value),newInput=searchInput(document,'stale');
  const oldList={scrollTop:top,scrollLeft:left},newList={scrollTop:0,scrollLeft:0};
  document.activeElement=focused?oldInput:{name:'some other control'};
  let replaced=false;
  const content={querySelector(selector){return selector==='.zft-search'?(replaced?newInput:oldInput):selector==='.zft-table-wrap'?(replaced?newList:oldList):null;},
    replaceChildren(result){this.result=result;replaced=true;}};
  return {document,oldInput,newInput,oldList,newList,content};
}

test('Tools registration uses owner API and a stable GM-only action, which opens manager',async()=>{
  const registered=[];const h=harness({modules:new Map([['zft-tools',{active:true,api:{registerTool:(...args)=>{registered.push(args);return true;}}}]])});
  for(const fn of h.hooks.get('ready'))await fn();
  assert.equal(registered.length,1);
  const [owner,tool]=registered[0];assert.equal(owner,h.core.ID);assert.equal(tool.name,'zft-compendium-manager');
  assert.equal(tool.title,'Open Compendium Manager');assert.equal(tool.button,true);assert.equal(tool.gmOnly,true);
  assert.equal(tool.onChange() instanceof h.App,true);assert.equal(h.writes.length,0);
});

test('non-GM does not register button; retained GM callback rechecks permission on click',async()=>{
  let registered=0,tool;
  const modules=new Map([['zft-tools',{active:true,api:{registerTool:(_id,value)=>{registered++;tool=value;return true;}}}]]);
  const player=harness({gm:false,modules});for(const fn of player.hooks.get('ready'))await fn();assert.equal(registered,0);
  const gm=harness({modules});gm.core.registerToolsButton();gm.context.game.user.isGM=false;
  assert.equal(tool.onChange(),undefined);assert.equal(gm.App.instance,undefined);assert.equal(gm.writes.length,0);
});

test('missing, disabled or incompatible Tools leaves Settings and console manager working',async()=>{
  for(const tools of [undefined,{active:false},{active:true,api:{}}]){
    const h=harness({modules:new Map(tools?[['zft-tools',tools]]:[])});
    for(const fn of h.hooks.get('init'))await fn();for(const fn of h.hooks.get('ready'))await fn();
    assert.equal(h.menus.get('manager').restricted,true);assert.equal(h.context.ZFTCompendiumVisibility.open() instanceof h.App,true);
    assert.equal(h.writes.length,0);
  }
});

test('rejected or throwing optional registration does not break API startup',async()=>{
  for(const registerTool of [()=>false,()=>{throw Error('Tools fixture failure');}]){
    const h=harness({modules:new Map([['zft-tools',{active:true,api:{registerTool}}]])});
    for(const fn of h.hooks.get('ready'))await assert.doesNotReject(Promise.resolve(fn()));
    assert.equal(h.context.ZFTCompendiumVisibility.open() instanceof h.App,true);
  }
});

test('rapid search typing updates state immediately and coalesces redraws',async()=>{
  const timers=clock(),h=harness({timers}),search=searchInput({}),app=await searchApp(h,search);
  for(const value of ['s','sp','spell']){search.value=value;await search.fire();}
  assert.equal(app.search,'spell');assert.equal(app.renders.length,0);assert.equal(timers.pending.size,1);
  assert.equal([...timers.pending.values()][0].delay,150);
  await timers.flush();assert.equal(app.renders.length,1);assert.equal(app._filteredEntries().length,0);
  assert.equal(h.writes.length,0);
});

test('redraw keeps focused search, latest value, caret range and backward selection',()=>{
  const h=harness(),app=new h.App(),fixture=replaceFixture();app.search='latest spell text';
  fixture.oldInput.selectionStart=2;fixture.oldInput.selectionEnd=5;fixture.oldInput.selectionDirection='backward';
  app._replaceHTML({name:'new content'},fixture.content,{});
  assert.equal(fixture.document.activeElement,fixture.newInput);assert.equal(fixture.newInput.value,'latest spell text');
  assert.equal(fixture.newInput.selectionStart,2);assert.equal(fixture.newInput.selectionEnd,5);assert.equal(fixture.newInput.selectionDirection,'backward');
  assert.equal(fixture.newInput.focusOptions.preventScroll,true);
});

test('redraw never takes search focus back after user chooses another control',()=>{
  const h=harness(),app=new h.App(),fixture=replaceFixture({focused:false});const active=fixture.document.activeElement;
  app.search='query';app._replaceHTML({},fixture.content,{});
  assert.equal(fixture.document.activeElement,active);assert.equal(fixture.newInput.focusOptions,undefined);
});

test('selection and staged hidden policy retain current list position through redraw',async()=>{
  const p=pack(),h=harness({packs:[p]}),app=new h.App(),fixture=replaceFixture({focused:false,top:920,left:160});
  app.selected.add('world.test');await app._setPolicyForCollections(['world.test'],(policy,id)=>policy[id]={PLAYER:'NONE',TRUSTED:'NONE'},'test hidden');
  // The user scrolls again while the async settings/render work is pending.
  fixture.oldList.scrollTop=1175;fixture.oldList.scrollLeft=180;
  app._replaceHTML({},fixture.content,{});
  assert.equal(fixture.newList.scrollTop,1175);assert.equal(fixture.newList.scrollLeft,180);
  assert.equal(app.selected.has('world.test'),true);assert.equal(p.writes.length,0);assert.equal(h.data.policy['world.test'].PLAYER,'NONE');
});

test('focused search redraw also preserves both list scroll axes',()=>{
  const h=harness(),app=new h.App(),fixture=replaceFixture({top:680,left:210});app.search='query';
  app._replaceHTML({},fixture.content,{});
  assert.equal(fixture.newList.scrollTop,680);assert.equal(fixture.newList.scrollLeft,210);
});

test('first render without old search or scroller does not require focus restoration',()=>{
  const h=harness(),app=new h.App();let changed=false;
  const content={querySelector:()=>null,replaceChildren(){changed=true;}};
  assert.doesNotThrow(()=>app._replaceHTML({},content,{}));assert.equal(changed,true);
});

test('composition input is not interrupted and renders once after composition ends',async()=>{
  const timers=clock(),h=harness({timers}),search=searchInput({}),app=await searchApp(h,search);
  search.value='initial';await search.fire();await search.fire('compositionstart');assert.equal(timers.pending.size,0);
  search.value='composed text';await search.fire('input',{isComposing:true});assert.equal(timers.pending.size,0);
  await search.fire('compositionend');assert.equal(timers.pending.size,1);await timers.flush();
  assert.equal(app.search,'composed text');assert.equal(app.renders.length,1);
});

test('closing cancels delayed search work and resets composition state',async()=>{
  const timers=clock(),h=harness({timers}),search=searchInput({}),app=await searchApp(h,search);
  search.value='close before render';await search.fire();app._searchComposing=true;
  await app._preClose({});await timers.flush();
  assert.equal(timers.pending.size,0);assert.equal(app.renders.length,0);assert.equal(app._searchComposing,false);
});

test('deferred search render failure is reported without rejecting the timer task',async()=>{
  const timers=clock(),h=harness({timers}),search=searchInput({}),app=await searchApp(h,search);
  app.render=()=>{throw Error('search render fixture failure');};search.value='query';await search.fire();await assert.doesNotReject(timers.flush());
  assert(h.notices.some(n=>n.level==='error'&&n.text.includes('search render fixture failure')));
});
