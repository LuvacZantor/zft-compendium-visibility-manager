// Offline structure checks; no live Foundry/browser render is implied.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import parse from './vendor/css-parser.cjs';
import {pack, harness} from '../tests/harness.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const css=fs.readFileSync(path.join(root,'styles/zft-cvm.css'),'utf8');
const ast=parse(css);
const rules=ast.stylesheet.rules.filter(r=>r.type==='rule');
const counts=new Map();
for(const rule of rules)for(const selector of rule.selectors){
  assert(selector.startsWith('.zft-'),`Unscoped selector: ${selector}`);
  counts.set(selector,(counts.get(selector)??0)+1);
}
const p=pack();p.title='Long pack <script> & "quoted" name';
const h=harness({packs:[p]}),app=new h.App();app.expandedPackages.add('world');
const fixtures=[];
for(const mode of ['PACKAGE','FLAT'])for(const empty of [false,true]){
  app.viewMode=mode;app.search=empty?'no-match':'';
  const html=app._buildHtml();
  assert(!html.includes('<script>'));
  const columns=row=>[...row.matchAll(/<(?:td|th)(?=[\s>])([^>]*)>/g)]
    .reduce((sum,m)=>sum+Number(/colspan="(\d+)"/.exec(m[1])?.[1]??1),0);
  const header=columns(/<thead>([\s\S]*?)<\/thead>/.exec(html)[1]);
  const rows=[.../<tbody>([\s\S]*?)<\/tbody>/.exec(html)[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)];
  for(const row of rows)assert.equal(columns(row[1]),header);
  fixtures.push({name:`${mode.toLowerCase()}-${empty?'empty':'expanded'}`,columns:header,rows:rows.length,html});
}
if(process.argv[2]){
  const destination=path.resolve(process.argv[2]);fs.mkdirSync(destination,{recursive:true});
  for(const fixture of fixtures)fs.writeFileSync(path.join(destination,fixture.name+'.html'),fixture.html);
}
console.log(JSON.stringify({method:'Full CSS parse and generated HTML structure; no browser',
  css:{parser:'reworkcss/css',rules:rules.length,distinctSelectors:counts.size,
    repeatedSelectors:[...counts].filter(([selector,count])=>count>1),errors:ast.stylesheet.parsingErrors??[]},
  fixtures:fixtures.map(({html,...fixture})=>fixture),liveRendering:'NOT TESTED'}));
