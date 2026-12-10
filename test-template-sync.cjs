"use strict";
const assert=require("node:assert/strict"),T=require("./templates.js"),S=require("./template-sync.js")(T);
const a={id:"a",name:"Synthetic A",type:"Chi",amount:1000,category:"Cà phê",payment:"Tiền mặt",note:""},b={...a,id:"b",name:"Synthetic B"},c={...a,id:"c",name:"Synthetic C"},a2={...a,amount:2000},a3={...a,amount:3000};
const clone=x=>JSON.parse(JSON.stringify(x));
assert.deepEqual(S.merge([a],[a,b],[a,c]),[a,b,c]);
assert.deepEqual(S.merge([a,b],[a2,b],[a]),[a2]);
assert.deepEqual(S.merge([a],[a2],[a2]),[a2]);
assert.deepEqual(S.merge([a],[],[a]),[]);
assert.deepEqual(S.merge([a],[],[]),[]);
assert.throws(()=>S.merge([a],[],[a2]),/Xung đột/);
assert.throws(()=>S.merge([a],[a2],[a3]),/Xung đột/);
assert.throws(()=>S.merge([], [a], [{...b,name:a.name}]),/Trùng tên/);
assert.throws(()=>S.merge([],Array.from({length:50},(_,i)=>({...a,id:"x"+i,name:"x"+i})),[b]));
assert.deepEqual(S.initial([a],null),[a]);
assert.deepEqual(S.initial([],[a]),[a]);
assert.deepEqual(S.initial([b,a],[a,b]),[a,b]);
assert.throws(()=>S.initial([a],[]),/khác nhau/);
assert.throws(()=>S.initial([a],[b]),/khác nhau/);
async function main(){
 let local=[a],meta=null,ledgerUid="owner",remote=null,etag=0,writes=0,reads=0,backups=0,commits=0,allow=false,deny=false,race=false,badReadback=false,localEdit=null,backupFail=false,ledger={schema:1,rows:[{id:"synthetic-ledger",amount:1111}]};
 const ledgerBefore=clone(ledger);
 const store={
  snapshot:async()=>clone({rows:local,meta,ledgerUid}),
  backup:async(s,uid)=>{assert.equal(uid,"owner");if(backupFail)throw Error("backup blocked");assert.deepEqual(s.rows,local);assert.equal(meta,null);backups++;},
  commit:async(s,m,merge)=>{assert.deepEqual(s.meta,meta);assert.equal(ledgerUid,m.uid);const result=merge(s.rows,local,m.base);local=result;meta=clone(m);commits++;return clone(result);}
 };
 const cloud={
  readTemplates:async(uid)=>{assert.equal(uid,"owner");reads++;if(deny)throw Error("permission denied");return {rows:clone(badReadback==="after-write"?[]:remote),etag:String(etag)};},
  writeTemplates:async(uid,rows,tag)=>{assert.equal(uid,"owner");assert.equal(tag,String(etag));if(race)throw Error("ETag conflict");writes++;remote=clone(rows);etag++;if(badReadback===true)badReadback="after-write";if(localEdit)local=localEdit(local);}
 };
 const run=()=>S.synchronize({store,cloud,uid:"owner",confirmLink:async()=>allow});
 ledgerUid="other";await assert.rejects(run,/đúng tài khoản/);assert.equal(reads,0);ledgerUid="owner";
 assert.deepEqual(await run(),{cancelled:true});assert.equal(writes,0);assert.equal(backups,0);assert.equal(commits,0);
 allow=true;backupFail=true;await assert.rejects(run,/backup blocked/);assert.equal(writes,0);backupFail=false;
 race=true;await assert.rejects(run,/ETag conflict/);assert.equal(writes,0);assert.equal(commits,0);race=false;
 assert.deepEqual(await run(),{count:1,pending:false});assert.equal(writes,1);assert.deepEqual(meta.base,[a]);assert.deepEqual(remote,[a]);
 assert.deepEqual(await run(),{count:1,pending:false});assert.equal(writes,1);
 local=[a,b];remote=[a,c];etag++;assert.deepEqual(await run(),{count:3,pending:false});assert.deepEqual(remote,[a,b,c]);
 local=[a2,b,c];remote=[a3,b,c];etag++;const prior=writes,priorCommits=commits;await assert.rejects(run,/Xung đột/);assert.equal(writes,prior);assert.equal(commits,priorCommits);
 remote=[a,b,c];etag++;deny=true;await assert.rejects(run,/permission denied/);assert.equal(writes,prior);deny=false;
 remote=null;await assert.rejects(run,/trống bất thường/);assert.equal(writes,prior);
 remote=[a,b,c];etag++;badReadback=true;await assert.rejects(run,/Chưa xác minh/);assert.equal(commits,priorCommits);badReadback=false;
 // Previous write succeeded, but readback was uncertain: retry converges without duplicate write.
 assert.deepEqual(await run(),{count:3,pending:false});assert.deepEqual(meta.base,[a2,b,c]);
 local=[a2,b];localEdit=rows=>[...rows,{...c,id:"d",name:"Synthetic D"}];assert.deepEqual(await run(),{count:3,pending:true});assert.deepEqual(remote,[a2,b]);localEdit=null;
 assert.deepEqual(await run(),{count:3,pending:false});assert.deepEqual(remote,local);
 meta={...meta,uid:"other"};const count=reads;await assert.rejects(run,/tài khoản khác/);assert.equal(reads,count);
 assert.deepEqual(ledger,ledgerBefore);
 console.log("PASS template sidecar merge, deletes, conflict/limit/name guard, account isolation, consent, backup failure, ETag, readback, retry, concurrent local mutation, no ledger writes");
}
main().catch(e=>{console.error(e);process.exitCode=1;});
