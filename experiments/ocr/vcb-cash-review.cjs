"use strict";
// Four-field review only. No inferred identity, persistent keys or writes.
function planCashReview(rows){
 const hold=[],valid=new Map(),seen=new Set(),groups=new Map();
 if(!Array.isArray(rows)||rows.length>10000)throw Error("Invalid review batch");
 const validWhen=w=>{
  if(!w||typeof w.date!=="string"||typeof w.time!=="string"||! /^\d{4}-\d{2}-\d{2}$/.test(w.date)||! /^\d{2}:\d{2}(?::\d{2})?$/.test(w.time))return false;
  const d=new Date(w.date+"T00:00:00Z"),[h,m,s=0]=w.time.split(":").map(Number);
  return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===w.date&&h<24&&m<60&&s<60;
 };
 const compatible=(a,b)=>a.amount===b.amount&&a.direction===b.direction&&a.when.date===b.when.date&&a.when.time.slice(0,5)===b.when.time.slice(0,5)&&(a.when.time.length===5||b.when.time.length===5||a.when.time===b.when.time);
 for(const x of rows){
  if(!x||typeof x.observationId!=="string"||!x.observationId||seen.has(x.observationId))throw Error("Invalid observation ID");
  seen.add(x.observationId);
  const c=x.confirmed;
  if(!c||c.byUser!==true){hold.push({observationId:x.observationId,reason:"USER_REVIEW_REQUIRED"});continue;}
  if(!Number.isSafeInteger(c.amount)||c.amount<=0||!["in","out"].includes(c.direction)||!validWhen(c.when)||!["history","receipt"].includes(c.kind)||(c.kind==="receipt"&&c.status!=="success")){
   hold.push({observationId:x.observationId,reason:"CONFIRMED_FIELDS_INCOMPLETE"});continue;
  }
  valid.set(x.observationId,{...c,observationId:x.observationId,duplicateOf:x.duplicateOf||null});
 }
 for(const [id,c] of valid)if(!c.duplicateOf)groups.set(id,[c]);
 for(const [id,c] of valid)if(c.duplicateOf){
  const g=groups.get(c.duplicateOf);
  if(!g){hold.push({observationId:id,reason:"DUPLICATE_TARGET_NOT_CONFIRMED"});continue;}
  g.push(c);
 }
 const unique=[];
 for(const [key,g] of groups){
  if(g.some((c,i)=>g.slice(0,i).some(p=>!compatible(p,c)))){
   for(const c of g)hold.push({observationId:c.observationId,reason:"DUPLICATE_CONFLICT"});
   continue;
  }
  const first=g[0],when=g.find(c=>c.when.time.length===8)?.when||first.when;
  unique.push({key,amount:first.amount,direction:first.direction,when:{...when},observationIds:g.map(c=>c.observationId),requiresReview:true});
 }
 let outgoing=0,incoming=0;for(const c of unique){if(c.direction==="out")outgoing+=c.amount;else incoming+=c.amount;if(!Number.isSafeInteger(outgoing)||!Number.isSafeInteger(incoming))throw Error("Total exceeds safe integer");}
 return {unique,hold,duplicateObservations:unique.reduce((n,c)=>n+c.observationIds.length-1,0),outgoing,incoming,writeAllowed:false};
}
module.exports={planCashReview};
