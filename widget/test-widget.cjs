"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs");
const src=fs.readFileSync(__dirname+"/SmartMoneyWidget.js","utf8");
const factory=new Function(src.replace(/await main\(\);\s*$/,"")+"\nreturn {snapshot,viewModel,validSnapshot,buildWidget};");
const {snapshot,viewModel,validSnapshot,buildWidget}=factory();
const now=new Date(2026,11,9,12);
const r=(id,type,amount,date=now)=>({id,type,amount,date:date.toISOString()});
const backup={schema:1,rows:[r("1","Chi",25000),r("2","Thu",100000),r("3","Chi",5000,new Date(2026,11,8,23,59))]};
const s=snapshot(backup,now);
assert.equal(s.expense,25000);assert.equal(s.count,2);
assert.equal(viewModel("summary",s,now).amount,"25.000 đ");
assert.equal(viewModel("summary",s,new Date(2026,11,10)).amount,"—");
assert.equal(viewModel("summary",null,now).amount,"—");
assert.ok(viewModel("demo",null,now).title.includes("MẪU"));
assert.equal(viewModel("chi",s,now).detail,"Chờ sync");
assert.equal(viewModel("thu",s,now).label,"Ghi thu");
assert.throws(()=>snapshot({schema:2,rows:[]},now));
assert.throws(()=>snapshot({schema:1,rows:[r("1","Chi",1),r("1","Chi",1)]},now));
assert.throws(()=>snapshot({schema:1,rows:[r("1","Chi",-1)]},now));
assert.throws(()=>snapshot({schema:1,rows:[{...r("1","Chi",1),date:"bad"}]},now));
assert.throws(()=>snapshot({schema:1,rows:[r("1","Chi",Number.MAX_SAFE_INTEGER),r("2","Thu",1)]},now));
assert.equal(snapshot({schema:1,rows:[]},now).expense,0);
assert.equal(validSnapshot({...s,expense:-1},now),false);
global.ListWidget=class {constructor(){this.lines=[];}setPadding(){}addSpacer(){}addText(t){this.lines.push(t);return {centerAlignText(){}};}};
global.Font={boldSystemFont:n=>n,systemFont:n=>n};global.Color=class {};
for(const family of ["accessoryRectangular","accessoryCircular","accessoryInline","small"]){
 for(const mode of ["demo","summary","chi","thu"]){
  const w=buildWidget(mode,family,s,now);assert.ok(w.lines.length>0);assert.equal(w.url,undefined);
 }
}
console.log("PASS widget snapshot, stale data, validation, preview and mocked layout");
