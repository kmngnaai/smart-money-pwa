"use strict";
const assert=require("node:assert/strict"),{planConfirmed}=require("./vcb-confirmed-plan.cjs");
const when={date:"2026-02-01",time:"09:10:11",precision:"second",timezone:"Asia/Ho_Chi_Minh"};
const make=(id,n,extra={})=>({observationId:id,confirmed:{byUser:true,bank:"VCB",sourceKey:"demo-wallet",kind:"history",bankId:String(90000000000+n),amount:1000*n,direction:"out",when,...extra}});
const rows=Array.from({length:11},(_,i)=>make("h"+i,i+1));
rows.push(make("overlap1",1),make("overlap2",2),make("overlap3",3),make("receipt",4,{kind:"receipt",status:"success",when:{...when,time:"09:10",precision:"minute"}}));
const before=JSON.stringify(rows),p=planConfirmed(rows);
assert.equal(p.unique.length,11);assert.equal(p.outgoing,66000);assert.equal(p.duplicateObservations,4);assert.equal(p.hold.length,0);assert.equal(p.writeAllowed,false);assert.equal(JSON.stringify(rows),before);
const again=planConfirmed([...rows,...rows.map(r=>({...r,observationId:r.observationId+"-again"}))]);
assert.equal(again.unique.length,11);assert.equal(again.outgoing,66000);assert.equal(again.duplicateObservations,19);
assert.equal(planConfirmed([make("x",1),make("y",2,{amount:1000})]).unique.length,2);
assert.equal(planConfirmed([make("x",1),make("y",1,{sourceKey:"other-wallet"})]).unique.length,2);
for(const change of [{amount:2000},{direction:"in"},{when:{...when,time:"09:10:12"}},{when:{...when,date:"2026-02-02"}}]){
 const q=planConfirmed([make("x",1),make("y",1,change)]);assert.equal(q.unique.length,0);assert.equal(q.hold.length,2);
}
assert.equal(planConfirmed([make("x",1,{reference:"1234-56789"}),make("y",1,{reference:"1234-56790"})]).unique.length,0);
const receipt=make("r",1,{kind:"receipt",status:"success",when:{...when,time:"09:10",precision:"minute"}});
assert.equal(planConfirmed([receipt,make("x",1),make("y",1,{when:{...when,time:"09:10:12"}})]).hold.length,3);
for(const extra of [{byUser:false},{bankId:null},{amount:null},{sourceKey:null},{kind:"receipt",status:"pending"},{when:{...when,date:"2026-02-30"}}]){
 const q=planConfirmed([make("x",1,extra)]);assert.equal(q.unique.length,0);assert.equal(q.hold.length,1);
}
assert.equal(planConfirmed([{observationId:"ocr",identitySupported:true,reviewFields:{bankId:"90000000001",amount:1000}}]).unique.length,0);
assert.throws(()=>planConfirmed([make("x",1),make("x",1)]));
console.log("PASS confirmed-only grouping, repeat batch, distinct IDs, minute precision, conflict HOLD, no writes");
