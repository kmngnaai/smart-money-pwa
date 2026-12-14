"use strict";
// Read-only VCB OCR candidate parser. Never creates, modifies or saves ledger rows.
const fold=s=>String(s).normalize("NFD").replace(/\p{M}/gu,"").replace(/đ/gi,"d").toLowerCase().trim();
const clean=s=>String(s).normalize("NFKC").trim().replace(/\u2212/g,"-");
function dateTime(y,m,d,h,min,sec){
 const parts=[y,m,d,h,min].map(Number),[Y,M,D,H,N]=parts,S=sec===undefined?0:Number(sec);
 if(Y<2000||Y>2099||M<1||M>12||D<1||H<0||H>23||N<0||N>59||S<0||S>59||!parts.every(Number.isInteger)||!Number.isInteger(S))return null;
 const check=new Date(Date.UTC(Y,M-1,D));if(check.getUTCMonth()!==M-1||check.getUTCDate()!==D)return null;
 const pad=x=>String(x).padStart(2,"0");
 return {date:`${Y}-${pad(M)}-${pad(D)}`,time:`${pad(H)}:${pad(N)}${sec===undefined?"":":"+pad(S)}`,precision:sec===undefined?"minute":"second",timezone:"Asia/Ho_Chi_Minh"};
}
// VCB fixed-width seconds/year: OCR may omit the separator space. Never alter digits.
function historyDate(s){const m=/^(\d{1,2}):(\d{2}):(\d{2})[ \t]*(\d{4})-(\d{2})-(\d{2})$/.exec(clean(s));return m?dateTime(m[4],m[5],m[6],m[1],m[2],m[3]):null;}
function receiptDate(s){const m=/^(\d{1,2}):(\d{2})(?:\s+.*?)?\s+(\d{2})\/(\d{2})\/(\d{4})$/.exec(clean(s));return m?dateTime(m[5],m[4],m[3],m[1],m[2]):null;}
function amount(s,{signed=true}={}){
 const m=/^([+-])?\s*(\d+|\d{1,3}(?:,\d{3})+|\d{1,3}(?:\.\d{3})+)\s*VND$/i.exec(clean(s));
 if(!m||(signed&&!m[1])||(!signed&&m[1]))return null;
 const n=Number(m[2].replace(/[,.]/g,""));if(!Number.isSafeInteger(n)||n<=0)return null;
 return {amount:n,direction:m[1]==="-"?"out":m[1]==="+"?"in":null};
}
function lines(input){if(!Array.isArray(input)||input.length>10000)throw Error("Invalid OCR lines");return input.map(x=>{if(!x||!Number.isFinite(x.y)||x.y<0||typeof x.text!=="string"||x.text.length>4000)throw Error("Invalid OCR line");return {y:x.y,text:clean(x.text)};}).sort((a,b)=>a.y-b.y);}
const unique=a=>[...new Set(a)];
function evidence(a,b){
 const read=x=>x.map(t=>amount(t)).filter(Boolean),p=read(a),q=read(b),key=x=>`${x.direction}:${x.amount}`;
 const keys=unique([...p,...q].map(key));
 const consensus=keys.length===1&&a.length===1&&b.length===1&&p.length===1&&q.length===1;
 return {value:keys.length===1?[...p,...q][0]:null,consensus,issues:consensus?[]:[keys.length>1?"AMOUNT_CONFLICT":"AMOUNT_UNCONFIRMED"]};
}
function parseHistory({left,primary,secondary}){
 const l=lines(left),a=lines(primary),b=lines(secondary),rows=[],warnings=[];
 // Anchor on date-shaped lines even if invalid, preventing an invalid date from absorbing the next row.
 const starts=l.map((x,i)=>/^\d{1,2}:\d{2}:\d{2}[ \t]*\d{4}-\d{2}-\d{2}$/.test(x.text)?i:-1).filter(i=>i>=0);
 if(!starts.length)return {kind:"history",rows,warnings:["NO_DATE_ANCHOR"]};
 if(l.slice(0,starts[0]).some(x=>/mbvcb|tham chieu/i.test(fold(x.text))))warnings.push("LEADING_PARTIAL");
 for(let i=0;i<starts.length;i++){
  const start=l[starts[i]],end=i+1<starts.length?l[starts[i+1]].y:Infinity;
  const block=l.slice(starts[i]+1,starts[i+1]??l.length),text=block.map(x=>x.text).join("\n"),when=historyDate(start.text),issues=[];
  const ids=unique([...text.matchAll(/\bMBVCB\.(\d{11})\./gi)].map(m=>m[1]));
  const refs=unique(block.map(x=>/^so tham chieu:\s*(\d{4,8})\s*-\s*(\d{4,8})$/.exec(fold(x.text))).filter(Boolean).map(m=>m[1]+"-"+m[2]));
  const select=x=>x.filter(t=>t.y>start.y&&t.y<end).map(t=>t.text);
  const am=evidence(select(a),select(b));issues.push(...am.issues);
  if(!when)issues.push("INVALID_DATE");if(ids.length!==1)issues.push("BANK_ID_UNCONFIRMED");if(refs.length!==1)issues.push("REFERENCE_UNCONFIRMED_OR_CROPPED");
  const rawDescription=block.filter(x=>!/^so tham chieu:/.test(fold(x.text))).map(x=>x.text).join(" ").replace(/^MBVCB\.\d{11}\./i,"").slice(0,2000);
  rows.push({bank:"VCB",kind:"history",rawDescription,when,bankId:ids.length===1?ids[0]:null,reference:refs.length===1?refs[0]:null,amount:am.value?.amount??null,direction:am.value?.direction??null,amountConsensus:am.consensus,issues,requiresReview:true});
 }
 return {kind:"history",rows,warnings};
}
function readReceipt(text){
 const l=String(text).split(/\r?\n/).map(clean).filter(Boolean),f=l.map(fold),issues=[];
 const success=f.filter(x=>/^giao dich thanh cong!?$/.test(x)).length===1;
 const outgoing=f.some(x=>/^hinh thuc chuyen\s+chuyen tien\b/.test(x))&&f.some(x=>/^tai khoan nhan\s+\S/.test(x));
 if(!success)issues.push("SUCCESS_UNCONFIRMED");if(!outgoing)issues.push("DIRECTION_UNCONFIRMED");
 const dates=l.map(receiptDate).filter(Boolean);if(dates.length!==1)issues.push("INVALID_DATE");
 const ids=unique(f.map(x=>/^ma giao dich\s*:?\s*(\d{11})$/.exec(x)).filter(Boolean).map(m=>m[1]));if(ids.length!==1)issues.push("BANK_ID_UNCONFIRMED");
 // Only examine the receipt headline between success and date, never body identifiers or fees.
 const start=f.findIndex(x=>/^giao dich thanh cong!?$/.test(x)),end=l.findIndex(x=>receiptDate(x));const values=[];
 if(start>=0&&end>start){const head=l.slice(start+1,end);for(let i=0;i<head.length;i++){let v=amount(head[i],{signed:false});if(!v&&/^VND$/i.test(head[i])&&head[i+1])v=amount(head[i+1]+" VND",{signed:false});if(!v&&/^VND$/i.test(head[i+1]??""))v=amount(head[i]+" VND",{signed:false});if(v)values.push(v.amount);}}
 const amounts=unique(values);if(amounts.length!==1)issues.push("AMOUNT_UNCONFIRMED");
 const noteStart=f.findIndex(x=>/^noi dung(?:\s|:|$)/.test(x)),noteEnd=noteStart<0?-1:f.findIndex((x,i)=>i>noteStart&&/^(phi chuyen tien|hinh thuc chuyen|ma giao dich)(?:\s|:|$)/.test(x));
 const rawDescription=noteStart<0?"":l.slice(noteStart,noteEnd<0?noteStart+1:noteEnd).join(" ").replace(/^N[ộo]i dung\s*:?\s*/i,"").slice(0,2000);
 return {kind:"receipt",rows:[{bank:"VCB",kind:"receipt",rawDescription,when:dates.length===1?dates[0]:null,bankId:ids.length===1?ids[0]:null,reference:null,amount:amounts.length===1?amounts[0]:null,direction:success&&outgoing?"out":null,amountConsensus:false,issues,requiresReview:true}],warnings:[]};
}
// A second preprocessing pass is evidence, not a substitute for user review.
function parseReceipt(text,secondText=null){
 const result=readReceipt(text),r=result.rows[0];
 if(secondText===null){r.issues.push("RECEIPT_SINGLE_PASS");return result;}
 const b=readReceipt(secondText).rows[0];
 for(const field of ["bankId","when","amount","direction"]){
  const label=field==="bankId"?"BANK_ID":field.toUpperCase();
  if(r[field]===null||b[field]===null){r.issues.push(label+"_UNCONFIRMED");if(r[field]===null)r[field]=b[field];}
  else if(JSON.stringify(r[field])!==JSON.stringify(b[field])){r[field]=null;r.issues.push(label+"_CONFLICT");}
 }
 r.amountConsensus=r.amount!==null&&r.amount===b.amount&&!r.issues.some(x=>x.startsWith("AMOUNT_"));
 r.issues=unique(r.issues);return result;
}
module.exports={amount,historyDate,receiptDate,parseHistory,parseReceipt};
