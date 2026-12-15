"use strict";
// Read-only candidate matching. Never treats a four-field match as proven bank identity.
function reconcileCash(groups,ledger,C){
 const state=C.validate(ledger);
 if(!Array.isArray(groups)||groups.length>10000)throw Error("Invalid cash groups");
 const seen=new Set(),payment="Chuyển khoản",dayMs=86400000;
 const localDay=ms=>new Date(ms+7*3600000).toISOString().slice(0,10);
 const rows=state.rows.map(r=>({...r,ms:Date.parse(r.date)}));
 const results=groups.map(g=>{
  if(!g||typeof g.key!=="string"||!g.key||seen.has(g.key)||!Number.isSafeInteger(g.amount)||g.amount<=0||!["out","in"].includes(g.direction)||typeof g.when?.date!=="string"||typeof g.when?.time!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(g.when.date)||!/^\d{2}:\d{2}(?::\d{2})?$/.test(g.when.time))throw Error("Invalid cash group");
  seen.add(g.key);
  const time=g.when.time.length===5?g.when.time+":00":g.when.time,ms=Date.parse(g.when.date+"T"+time+"+07:00");
  if(!Number.isFinite(ms)||new Date(ms+7*3600000).toISOString().slice(0,19)!==g.when.date+"T"+time)throw Error("Invalid cash timestamp");
  const type=g.direction==="out"?"Chi":"Thu";
  const candidates=rows.filter(r=>r.type===type).flatMap(r=>{
   const deltaMs=r.ms-ms,deltaAmount=r.amount-g.amount,dayDifference=(Date.parse(localDay(r.ms))-Date.parse(g.when.date))/dayMs;
   const sameMinute=Math.floor(r.ms/60000)===Math.floor(ms/60000);
   const sameSecond=Math.floor(r.ms/1000)===Math.floor(ms/1000);
   const exact=deltaAmount===0&&(g.when.time.length===5?sameMinute:sameSecond)&&r.payment===payment;
   let reason;
   if(exact)reason="EXACT_FIELDS";
   else if(deltaAmount===0&&Math.abs(deltaMs)<=300000)reason="NEAR_TIME";
   else if(deltaAmount===0&&Math.abs(dayDifference)<=3)reason="SAME_AMOUNT_NEAR_DAY";
   else if(Math.abs(deltaAmount)<=1000&&Math.abs(dayDifference)<=1)reason="NEAR_AMOUNT_NEAR_DAY";
   else return [];
   return [{id:r.id,amount:r.amount,date:r.date,type:r.type,payment:r.payment,category:r.category,note:r.note,reason,deltaMs,deltaAmount,dayDifference}];
  });
  const rank={EXACT_FIELDS:0,NEAR_TIME:1,SAME_AMOUNT_NEAR_DAY:2,NEAR_AMOUNT_NEAR_DAY:3};
  candidates.sort((a,b)=>rank[a.reason]-rank[b.reason]||Math.abs(a.deltaAmount)-Math.abs(b.deltaAmount)||Math.abs(a.deltaMs)-Math.abs(b.deltaMs)||a.id.localeCompare(b.id));
  return {key:g.key,amount:g.amount,direction:g.direction,when:{...g.when},observationIds:[...(g.observationIds||[])],candidates,status:candidates.length===0?"NOT_FOUND":candidates.length===1&&candidates[0].reason==="EXACT_FIELDS"?"EXACT_FIELDS_REVIEW":"POSSIBLE_MATCH",writeAllowed:false};
 });
 const claims=new Map();
 for(const r of results)for(const c of r.candidates){const keys=claims.get(c.id)||[];keys.push(r.key);claims.set(c.id,keys);}
 for(const r of results){r.sharedCandidate=r.candidates.some(c=>claims.get(c.id).length>1);if(r.sharedCandidate)r.status="POSSIBLE_MATCH";}
 return {rows:results,ledgerCount:state.rows.length,writeAllowed:false};
}
// Called only inside the existing ledger read/write transaction, before any put().
function prepareBankSave(request,ledger,catalog,C,K,now=Date.now()){
 const g=request.group;
 const current=reconcileCash([g],ledger,C).rows[0];
 if(!Array.isArray(request.reviewedCandidates)||JSON.stringify(current.candidates)!==JSON.stringify(request.reviewedCandidates))throw Error("Sổ thu chi đã thay đổi. Đọc lại sổ và kiểm tra trùng trước khi lưu.");
 if(current.candidates.length&&request.separate!==true)throw Error("Cần xác nhận đây là giao dịch riêng, không phải khoản đã ghi.");
 const type=g.direction==="out"?"Chi":"Thu",time=g.when.time.length===5?g.when.time+":00":g.when.time,date=new Date(g.when.date+"T"+time+"+07:00").toISOString();
 if(Date.parse(date)>now)throw Error("Ngày giờ giao dịch không được sau hiện tại.");
 const choice=request.categoryKey;
 let category,customId=null;
 if(typeof choice==="string"&&choice.startsWith("builtin:")){
  category=choice.slice(8);if(!C.cats[type].includes(category)||category!==request.categoryName)throw Error("Chọn danh mục hợp lệ.");
 }else{
  const c=K.validate(catalog).find(c=>c.id===choice&&c.type===type&&!c.archived&&c.name===request.categoryName);
  if(!c)throw Error("Danh mục đã thay đổi hoặc chưa được chọn. Đọc lại sổ.");
  category=K.fallback(type);customId=c.id;
 }
 if(!C.pays.includes(request.payment)||typeof request.note!=="string")throw Error("Chọn phương thức thanh toán hợp lệ.");
 const row={id:request.id,type,amount:g.amount,category,payment:request.payment,note:request.note.trim(),date};
 if(!C.validRow(row))throw Error("Thông tin giao dịch không hợp lệ.");
 return {kind:"save",row,edit:false,expected:null,expectedLink:null,customId,categoryConfirmed:true};
}
// Local-only durable reviewed batch. No image bytes, credentials or bank reference fields.
const queueKey="bank-review-queue-v1";
function validateGroups(groups,C){
 if(!Array.isArray(groups)||!groups.length||groups.length>1000)throw Error("Danh sách giao dịch không hợp lệ.");
 return reconcileCash(groups,C.initial(),C).rows.map(({key,amount,direction,when})=>{
  if(key.length>128)throw Error("Mã dòng không hợp lệ.");
  return {key,amount,direction,when};
 });
}
function validateQueue(raw,C){
 if(raw==null)return null;
 if(raw.format!=="smart-money-bank-queue-v1"||typeof raw.batchId!=="string"||!raw.batchId||raw.batchId.length>128||!Array.isArray(raw.saved))throw Error("Danh sách chờ không hợp lệ.");
 const groups=validateGroups(raw.groups,C),keys=new Set(groups.map(g=>g.key)),used=new Set(),ids=new Set();
 const saved=raw.saved.map(s=>{
  if(!s||!keys.has(s.key)||used.has(s.key)||typeof s.rowId!=="string"||!s.rowId||s.rowId.length>128||ids.has(s.rowId))throw Error("Trạng thái danh sách chờ không hợp lệ.");
  used.add(s.key);ids.add(s.rowId);return {key:s.key,rowId:s.rowId};
 });
 return {format:"smart-money-bank-queue-v1",batchId:raw.batchId,groups,saved};
}
function markQueueSaved(raw,request,rowId,C){
 const q=validateQueue(raw,C),g=request.group;
 if(!q||q.batchId!==request.batchId||!q.groups.some(x=>JSON.stringify(x)===JSON.stringify(g)))throw Error("Danh sách chờ đã thay đổi. Mở lại danh sách.");
 if(q.saved.some(x=>x.key===g.key))throw Error("Khoản này đã được lưu từ danh sách chờ.");
 return validateQueue({...q,saved:[...q.saved,{key:g.key,rowId}]},C);
}
function appendQueue(raw,groups,C,batchId){
 const current=validateQueue(raw,C),incoming=validateGroups(groups,C);
 if(!current)return validateQueue({format:"smart-money-bank-queue-v1",batchId,groups:incoming,saved:[]},C);
 const merged=[...current.groups],byKey=new Map(merged.map(g=>[g.key,g]));
 for(const g of incoming){const old=byKey.get(g.key);if(old){if(JSON.stringify(old)!==JSON.stringify(g))throw Error("Dòng ảnh đã có nhưng thông tin khác. Kiểm tra danh sách cũ, không ghi đè.");continue;}merged.push(g);byKey.set(g.key,g);}
 return validateQueue({...current,groups:merged},C);
}
const MoneyBankReconcile={reconcileCash,prepareBankSave,queueKey,validateGroups,validateQueue,markQueueSaved,appendQueue};
if(typeof module!=="undefined")module.exports=MoneyBankReconcile;
