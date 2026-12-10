"use strict";
const assert=require("node:assert/strict"),T=require("./templates.js"),S=require("./templates-sync.js")(T),C=require("./core.js");
const a={id:"a",name:"A",type:"Chi",amount:1000,category:C.cats.Chi[0],payment:C.pays[0],note:""},b={...a,id:"b",name:"B"},edit={...a,name:"A changed"};
assert.deepEqual(S.merge([], [a],[b]),[a,b]);assert.deepEqual(S.merge([a],[edit],[a]),[edit]);assert.deepEqual(S.merge([a],[],[a]),[]);assert.throws(()=>S.merge([a],[],[edit]));assert.throws(()=>S.merge([], [a],[{...b,name:"a"}]));
async function main(){
 let local={rows:[a],meta:null,ledgerUid:"owner"},remote=null,tag=0,writes=0,backups=0,denied=false,race=false;
 const store={snapshot:async()=>structuredClone(local),backup:async()=>{backups++;},commit:async(s,m,merge)=>{local={...local,rows:merge(s.rows,local.rows,m.base),meta:m};return local.rows;}};
 const cloud={readTemplates:async uid=>{assert.equal(uid,"owner");if(denied)throw Error("denied");return {rows:structuredClone(remote),etag:String(tag)};},writeTemplates:async(uid,rows,etag)=>{assert.equal(uid,"owner");if(race||etag!==String(tag))throw Error("ETag conflict");remote=structuredClone(rows);tag++;writes++;}};
 const run=(attach=false,confirmAttach=()=>true,uid="owner")=>S.sync({store,cloud,uid,attach,confirmAttach});
 assert.deepEqual(await run(),{enabled:false});assert.equal(writes,0);
 assert.deepEqual(await run(true,()=>false),{enabled:false});assert.equal(backups,0);
 denied=true;await assert.rejects(()=>run(true),/denied/);denied=false;assert.equal(writes,0);
 await assert.rejects(()=>run(true,()=>true,"other"),/tài khoản/);
 race=true;await assert.rejects(()=>run(true),/ETag/);race=false;assert.equal(local.meta,null);
 await run(true);assert.deepEqual(remote,[a]);assert.equal(writes,1);assert.equal(local.meta.uid,"owner");
 local.rows=[edit];remote=[a,b];tag++;await run();assert.deepEqual(remote,[edit,b]);assert.deepEqual(local.rows,[edit,b]);
 local.rows=[b];await run();assert.deepEqual(remote,[b]);
 remote=null;await assert.rejects(()=>run(),/trống bất thường/);assert.deepEqual(local.rows,[b]);
 console.log("PASS template sidecar merge, opt-in, account guard, conflict, ETag, deletion, remote loss");
}
main().catch(e=>{console.error(e);process.exitCode=1;});
