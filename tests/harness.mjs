import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const source = fs.readFileSync(new URL('../scripts/main.js', import.meta.url), 'utf8');
const clone = value => structuredClone(value);
export const plain = value => JSON.parse(JSON.stringify(value));

export function pack(id = 'world.test', ownership = {}, options = {}) {
  return {
    collection: id, title: id, metadata: {packageName: id.split('.')[0]}, documentName: 'Item',
    ownership: {PLAYER: 'OBSERVER', TRUSTED: 'INHERIT', ASSISTANT: 'OWNER', GAMEMASTER: 'INHERIT', ...ownership},
    writes: [],
    async configure(payload) {
      this.writes.push(clone(payload));
      if (options.fail) throw Error('fixture configure failure');
      assert.equal(Object.hasOwn(payload.ownership, 'GAMEMASTER'), false);
      Object.assign(this.ownership, payload.ownership);
    }
  };
}

export function harness({packs = [pack()], policy = {}, snapshots = [], shared, gm = true, onSet, confirm = true, timers = {setTimeout, clearTimeout}, modules = new Map()} = {}) {
  const data = shared ?? {policy: clone(policy), snapshots: clone(snapshots), enforceOnReady: false};
  const writes = [], notices = [], logs = [], dialogs = [], downloads = [], hooks = new Map(), settings = new Map(), menus = new Map();
  const context = {
    console: Object.fromEntries(['log','warn','error','table'].map(level => [level, (...args) => logs.push({level, args})])),
    game: {
      version: '14.371', system: {id: 'dnd5e', version: '6.1.1'}, user: {isGM: gm, id: 'gm-one'}, modules,
      packs: new Map(packs.map(p => [p.collection, p])), users: {activeGM: {id: 'gm-one'}},
      settings: {
        get(_id, key) { return data[key]; },
        async set(_id, key, value) {
          writes.push({key, value: clone(value)});
          if (onSet) await onSet(key, value);
          data[key] = clone(value);
        },
        register(_id, key, config) { settings.set(key, config); if (!(key in data)) data[key] = clone(config.default); },
        registerMenu(_id, key, config) { menus.set(key, config); }
      }
    },
    ui: {notifications: Object.fromEntries(['info','warn','error'].map(level => [level, text => notices.push({level, text})])), compendium: {render() {}}},
    foundry: {
      utils: {deepClone: clone, randomID: (() => {let n = 0; return () => `fixture-${++n}`;})(), escapeHTML: value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'), saveDataToFile(...args) { downloads.push(args); }},
      applications: {api: {
        ApplicationV2: class {
          constructor(){this.rendered=false;this.renders=[];}
          render(options) {this.rendered=true;this.renders.push(options);return this;}
          async _onRender() {}
          async _preClose() {this.rendered=false;}
        },
        DialogV2: {async confirm(options) {dialogs.push(options); return typeof confirm === "function" ? confirm(options) : confirm;}}
      }}
    },
    Hooks: {once(name, handler) { const handlers = hooks.get(name) ?? []; handlers.push(handler); hooks.set(name, handlers); }},
    setTimeout: timers.setTimeout,
    clearTimeout: timers.clearTimeout
  };
  vm.createContext(context);
  vm.runInContext(`${source}\n;globalThis.audit={core:ZFT_CVM,App:ZFTCompendiumVisibilityApp};`, context);
  return {context, core: context.audit.core, App: context.audit.App, data, writes, notices, logs, hooks, dialogs, downloads, settings, menus};
}

