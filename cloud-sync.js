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
 function totals(s){const v=C.validate(s);let income=0,expense=0;for(const r of v.rows){if(r.type==="Thu")income+=r.amount;else expense+=r.amount;}return {count:v.rows.length,income,expense};}
 function initialPlan(local,remote){
  if(remote===null){if(!local.rows.length)throw Error("Chưa có giao dịch để khởi tạo Cloud.");return {mode:"upload",next:local};}
  if(!local.rows.length)return {mode:"download",next:remote};
  if(same(local,remote))return {mode:"match",next:remote};
  throw Error("Hai kho đã có dữ liệu khác nhau; cần đối chiếu trước khi liên kết.");
 }
 async function prepare({store,cloud,uid}){
  const snap=await store.snapshot();if(snap.meta)throw Error("Kho đã liên kết; kiểm tra lại.");
  const remote=await cloud.read(),local=C.validate(snap.state),p=initialPlan(local,remote.state);
  return {uid,local,etag:remote.etag,remote:remote.state,mode:p.mode,localTotals:totals(local),cloudTotals:remote.state===null?null:totals(remote.state),resultTotals:totals(p.next)};
 }
 async function sync({store,cloud,uid,attach=false,plan=null}){
  const snap=await store.snapshot(),local=C.validate(snap.state),meta=snap.meta;
  if(meta&&meta.uid!==uid)throw Error("Kho cục bộ đã liên kết tài khoản khác.");
  if(!meta&&!attach)throw Error("Chưa bật đồng bộ.");
  const remote=await cloud.read();let next;
  if(!meta){
   if(!plan||plan.uid!==uid||!same(plan.local,local)||plan.etag!==remote.etag||(plan.remote===null)!==(remote.state===null)||(remote.state!==null&&!same(plan.remote,remote.state)))throw Error("Dữ liệu đã thay đổi hoặc chưa xác nhận; xem lại kế hoạch liên kết.");
   next=initialPlan(local,remote.state).next;
   await store.backup(snap,uid);
  }else{
   if(remote.state===null)throw Error("Cloud bị trống bất thường; dừng để bảo vệ dữ liệu.");
   next=merge(meta.base,local,remote.state);
  }
  if(remote.state===null||!same(next,remote.state))await cloud.write(next,remote.etag);
  if(!meta){const verified=await cloud.read();if(verified.state===null||!same(verified.state,next))throw Error("Chưa xác minh đủ ID và số tiền trên Cloud; giữ bản sao, thử lại.");}
  const result=await store.commit(snap,{uid,base:next},merge);
  return {count:result.rows.length,cloudCount:next.rows.length,pending:!same(result,next)};
 }
 return {canonical,same,merge,sync,prepare,totals};
}
if(typeof module!=="undefined")module.exports=makeSync;
else window.MoneySync=makeSync(MoneyCore);
