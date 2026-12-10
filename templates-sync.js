"use strict";
// Independent, opt-in metadata channel. Never writes the ledger.
function makeTemplateSync(T){
 const canonical=rows=>T.validate(rows).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b),same=(a,b)=>equal(canonical(a),canonical(b));
 function merge(base,local,remote){
  const maps=[base,local,remote].map(rows=>new Map(canonical(rows).map(r=>[r.id,r])));
  const ids=new Set(maps.flatMap(m=>[...m.keys()])),next=[];
  for(const id of ids){const [old,here,there]=maps.map(m=>m.get(id));let row;
   if(equal(here,there))row=here;else if(equal(here,old))row=there;else if(equal(there,old))row=here;else throw Error("Xung đột mẫu giao dịch; giữ nguyên dữ liệu.");
   if(row)next.push(row);
  }
  return canonical(next);
 }
 function check(snap,uid){if(!uid||snap.ledgerUid!==uid||snap.meta&&snap.meta.uid!==uid)throw Error("Mẫu chưa liên kết đúng tài khoản Cloud.");}
 async function sync({store,cloud,uid,attach=false,confirmAttach=()=>false}){
  const snap=await store.snapshot();check(snap,uid);
  if(!snap.meta&&!attach)return {enabled:false};
  const remote=await cloud.readTemplates(uid);let next;
  if(!snap.meta){
   next=merge([],snap.rows,remote.rows??[]);
   if(!confirmAttach({local:snap.rows.length,remote:remote.rows?.length??0,result:next.length}))return {enabled:false};
   await store.backup(snap,uid);
  }else{
   if(remote.rows===null)throw Error("Kho mẫu Cloud trống bất thường; chưa đồng bộ.");
   next=merge(snap.meta.base,snap.rows,remote.rows);
  }
  if(remote.rows===null||!same(next,remote.rows))await cloud.writeTemplates(uid,next,remote.etag);
  const verified=await cloud.readTemplates(uid);
  if(verified.rows===null||!same(next,verified.rows))throw Error("Chưa xác minh mẫu Cloud; giữ dữ liệu cục bộ.");
  const result=await store.commit(snap,{uid,base:next},merge);
  return {enabled:true,count:result.length,pending:!same(result,next)};
 }
 return {canonical,same,merge,sync};
}
if(typeof module!=="undefined")module.exports=makeTemplateSync;
else window.MoneyTemplateSync=makeTemplateSync(MoneyTemplates);
