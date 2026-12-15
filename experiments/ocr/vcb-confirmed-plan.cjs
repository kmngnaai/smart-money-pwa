"use strict";
// Isolated in-memory review planner. No ledger, persistence, cloud or automatic OCR identity.
function planConfirmed(rows) {
 const groups=new Map(),hold=[];
 const validWhen=w=>{
  if(!w||w.timezone!=="Asia/Ho_Chi_Minh"||!["minute","second"].includes(w.precision)||typeof w.date!=="string"||typeof w.time!=="string")return false;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(w.date)||!(w.precision==="minute"?/^\d{2}:\d{2}$/:/^\d{2}:\d{2}:\d{2}$/).test(w.time))return false;
  const d=new Date(w.date+"T00:00:00Z");
  if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==w.date||Number(w.date.slice(0,4))<2000||Number(w.date.slice(0,4))>2099)return false;
  const [h,m,s=0]=w.time.split(":").map(Number);
  return h<24&&m<60&&s<60;
 };
 const compatible=(a,b)=>a.date===b.date&&a.time.slice(0,5)===b.time.slice(0,5)&&(a.precision!=="second"||b.precision!=="second"||a.time===b.time);
 if(!Array.isArray(rows)||rows.length>10000)throw Error("Invalid review batch");
 const seen=new Set();
 for(const x of rows){
  if(!x||typeof x.observationId!=="string"||!x.observationId||x.observationId.length>128||seen.has(x.observationId))throw Error("Invalid or repeated observation ID");
  seen.add(x.observationId);
  // Only explicit review input; OCR identitySupported and reviewFields do not qualify.
  const c=x.confirmed;
  if(!c||c.byUser!==true){hold.push({observationId:x.observationId,reason:"USER_REVIEW_REQUIRED"});continue;}
  if(c.bank!=="VCB"||typeof c.sourceKey!=="string"||!/^[A-Za-z0-9_-]{1,64}$/.test(c.sourceKey)||typeof c.bankId!=="string"||!/^\d{11}$/.test(c.bankId)||!Number.isSafeInteger(c.amount)||c.amount<=0||!["in","out"].includes(c.direction)||!validWhen(c.when)||(c.reference!=null&&(typeof c.reference!=="string"||!/^\d{4,8}-\d{4,8}$/.test(c.reference)))||!["history","receipt"].includes(c.kind)||(c.kind==="receipt"&&c.status!=="success")){
   hold.push({observationId:x.observationId,reason:"CONFIRMED_FIELDS_INCOMPLETE"});continue;
  }
  const key=JSON.stringify([c.bank,c.sourceKey,c.bankId]);
  const g=groups.get(key)||[];g.push({observationId:x.observationId,c});groups.set(key,g);
 }
 const unique=[];
 for(const [key,g] of groups){
  const first=g[0].c,ids=g.map(x=>x.observationId);
  const conflicts=g.some(({c},i)=>c.amount!==first.amount||c.direction!==first.direction||g.slice(0,i).some(({c:p})=>!compatible(p.when,c.when)||(p.reference!=null&&c.reference!=null&&p.reference!==c.reference)));
  if(conflicts){for(const observationId of ids)hold.push({observationId,reason:"IDENTITY_CONFLICT"});continue;}
  const when=g.find(x=>x.c.when.precision==="second")?.c.when||first.when;
  const reference=g.find(x=>x.c.reference!=null)?.c.reference??null;
  unique.push({key,bank:first.bank,sourceKey:first.sourceKey,bankId:first.bankId,amount:first.amount,direction:first.direction,when:{...when},reference,observationIds:ids,requiresReview:true});
 }
 let outgoing=0,incoming=0;for(const r of unique){if(r.direction==="out")outgoing+=r.amount;else incoming+=r.amount;if(!Number.isSafeInteger(outgoing)||!Number.isSafeInteger(incoming))throw Error("Total exceeds safe integer");}
 return {unique,hold,duplicateObservations:unique.reduce((n,r)=>n+r.observationIds.length-1,0),outgoing,incoming,writeAllowed:false};
}
module.exports={planConfirmed};
