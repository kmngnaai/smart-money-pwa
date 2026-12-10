"use strict";
function makeSync(C){
 const canonical=s=>{const v=C.validate(s);return {...v,rows:v.rows.slice().sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)};};
 const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const same=(a,b)=>equal(canonical(a),canonical(b));
 function merge(base,local,remote){
  const [b,l,r]=[base,local,remote].map(canonical);
  const maps=[b,l,r].map(s=>new Map(s.rows.map(x=>[x.id,x])));
  const ids=new Set(maps.flatMap(m=>[...m.keys()])),rows=[];
  for(const id of ids){const [old,here,there]=maps.map(m=>m.get(id));let next;
   if(equal(here,there))next=here;else if(equal(here,old))next=there;else if(equal(there,old))next=here;else throw Error("Xung đột giao dịch "+id+"; giữ nguyên dữ liệu, chưa đồng bộ.");
   if(next)rows.push(next);
  }
  const prefs={};for(const t of ["Thu","Chi"])prefs[t]=equal(l.prefs[t],b.prefs[t])?r.prefs[t]:l.prefs[t];
  return canonical({schema:1,rows,prefs});
 }
 async function sync({store,cloud,uid,attach=false}){
  const snap=await store.snapshot(),local=C.validate(snap.state),meta=snap.meta;
  if(meta&&meta.uid!==uid)throw Error("Kho cục bộ đã liên kết tài khoản khác.");
  if(!meta&&!attach)throw Error("Chưa bật đồng bộ.");
  const remote=await cloud.read();let next;
  if(!meta){
   if(remote.state===null){if(!local.rows.length)throw Error("Chưa có giao dịch để khởi tạo Cloud.");next=local;}
   else if(!local.rows.length)next=remote.state;
   else if(same(local,remote.state))next=remote.state;
   else throw Error("Hai kho đã có dữ liệu khác nhau; cần đối chiếu trước khi liên kết.");
  }else{
   if(remote.state===null)throw Error("Cloud bị trống bất thường; dừng để bảo vệ dữ liệu.");
   next=merge(meta.base,local,remote.state);
  }
  if(remote.state===null||!same(next,remote.state))await cloud.write(next,remote.etag);
  const result=await store.commit(snap,{uid,base:next},merge);
  return {count:result.rows.length,cloudCount:next.rows.length,pending:!same(result,next)};
 }
 return {canonical,same,merge,sync};
}
if(typeof module!=="undefined")module.exports=makeSync;
else window.MoneySync=makeSync(MoneyCore);
