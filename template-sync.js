"use strict";
// Independent template reconciliation; never receives or writes the transaction ledger.
function makeTemplateSync(T){
 const canonical=rows=>T.validate(rows).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const same=(a,b)=>equal(canonical(a),canonical(b));
 function merge(base,local,remote){
  const maps=[base,local,remote].map(rows=>new Map(canonical(rows).map(r=>[r.id,r])));
  const ids=new Set(maps.flatMap(m=>[...m.keys()])),next=[];
  for(const id of ids){
   const [b,l,r]=maps.map(m=>m.get(id));let row;
   if(equal(l,r))row=l;else if(equal(l,b))row=r;else if(equal(r,b))row=l;
   else throw Error("Xung đột sửa/xóa mẫu; giữ nguyên dữ liệu, chưa đồng bộ.");
   if(row)next.push(row);
  }
  return canonical(next);
 }
 function guard(s,uid){
  if(typeof uid!=="string"||!uid||s.ledgerUid!==uid)throw Error("Cần liên kết kho giao dịch đúng tài khoản trước.");
  canonical(s.rows);
  if(s.meta!==null){
   if(!s.meta||s.meta.uid!==uid||s.meta.version!==1)throw Error("Liên kết mẫu không hợp lệ hoặc thuộc tài khoản khác.");
   canonical(s.meta.base);
  }
 }
 function initial(local,remote){
  local=canonical(local);
  if(remote===null)return local;
  remote=canonical(remote);
  if(!local.length||same(local,remote))return remote;
  // No guessing whether one side's missing rows are additions or prior deletions.
  throw Error("Hai thiết bị có danh sách mẫu khác nhau; sao lưu và đối chiếu trước khi liên kết.");
 }
 async function synchronize({store,cloud,uid,confirmLink}){
  const snap=await store.snapshot();guard(snap,uid);
  const remote=await cloud.readTemplates(uid);
  if(typeof remote.etag!=="string"||!remote.etag)throw Error("Thiếu ETag mẫu.");
  if(remote.rows!==null)canonical(remote.rows);
  let next;
  if(snap.meta===null){
   next=initial(snap.rows,remote.rows);
   if(!await confirmLink({localCount:snap.rows.length,remoteCount:remote.rows?.length??0,nextCount:next.length}))return {cancelled:true};
   await store.backup(snap,uid);
  }else{
   if(remote.rows===null)throw Error("Kho mẫu Cloud bị trống bất thường; chưa đồng bộ.");
   next=merge(snap.meta.base,snap.rows,remote.rows);
  }
  if(remote.rows===null||!same(next,remote.rows)){
   await cloud.writeTemplates(uid,next,remote.etag);
   const check=await cloud.readTemplates(uid);
   if(check.rows===null||!same(check.rows,next))throw Error("Chưa xác minh mẫu trên Cloud; giữ bản sao cục bộ.");
  }
  const result=await store.commit(snap,{version:1,uid,base:next},merge);
  return {count:result.length,pending:!same(result,next)};
 }
 return {canonical,same,merge,initial,synchronize,guard};
}
if(typeof module!=="undefined")module.exports=makeTemplateSync;
