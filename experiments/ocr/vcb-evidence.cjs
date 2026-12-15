"use strict";
// Evidence gate: all required reads must be valid and agree. Agreement is NOT user confirmation.
function makeEvidence(P){
 const fold=s=>String(s).normalize("NFD").replace(/\p{M}/gu,"").replace(/đ/gi,"d").toLowerCase().trim();
 const lines=s=>String(s??"").split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 const one=a=>{const k=[...new Map(a.filter(x=>x!==null).map(x=>[JSON.stringify(x),x])).values()];return k.length===1?k[0]:null;};
 const bank=s=>one([...String(s??"").matchAll(/\bMBVCB\.(\d{11})\./gi)].map(x=>x[1]));
 const ref=s=>one(lines(s).map(x=>/^so tham chieu:\s*(\d{4,8})\s*-\s*(\d{4,8})$/.exec(fold(x))).filter(Boolean).map(x=>x[1]+"-"+x[2]));
 const date=s=>one(lines(s).map(P.historyDate).filter(Boolean));
 const signed=s=>{const a=lines(s);return a.length===1?P.amount(a[0]):null;};
 function compare(label,reads,read,issues,min){
  const arr=Array.isArray(reads)?reads:[],v=arr.map(read);
  const keys=new Set(v.filter(x=>x!==null&&x!==undefined).map(x=>JSON.stringify(x)));
  if(keys.size>1){issues.push(label+"_CONFLICT");return null;}
  if(arr.length<min||v.some(x=>x===null||x===undefined)||keys.size!==1){issues.push(label+"_UNCONFIRMED");return null;}
  return v[0];
 }
 const group=(x,k)=>Array.isArray(x[k])?x[k]:[];
 function history(input){
  const issues=[];
  const wide=group(input,"wide");
  // Two wide reads and two narrow reads; do not vote away a contradictory digit.
  const combined=k=>[...wide,...group(input,k)];
  const bankId=compare("BANK_ID",combined("id"),bank,issues,4);
  const when=compare("DATE",combined("date"),date,issues,4);
  const reference=compare("REFERENCE",combined("reference"),ref,issues,4);
  const a=compare("AMOUNT",[...group(input,"amount"),...group(input,"amountCheck")],signed,issues,3);
  if(wide.length!==2||group(input,"amountCheck").length!==1||["id","date","reference","amount"].some(k=>group(input,k).length!==2))issues.push("MISSING_EVIDENCE_GROUP");
  if(input.clipped)issues.push("EDGE_OR_CROPPED");
  if(input.ambiguous)issues.push("AMBIGUOUS_LAYOUT");
  return {bank:"VCB",kind:"history",bankId,when,reference,amount:a?.amount??null,direction:a?.direction??null,amountConsensus:a!==null,identitySupported:issues.length===0,issues:[...new Set(issues)],requiresReview:true};
 }
 // Parse each receipt separately, never promote a value from only one pass.
 const receiptRow=s=>P.parseReceipt(String(s??"")).rows[0];
 const receiptId=s=>one([...fold(s).matchAll(/(?:^|\n)ma giao dich\s*:?\s*(\d{11})(?=\s|$)/g)].map(x=>x[1]));
 const negativeStatus=s=>/\bgiao dich\s+(?:khong thanh cong|that bai|dang xu ly|cho xu ly|da huy|bi huy|chua thanh cong|khong hoan tat)\b/.test(fold(s));
 const status=s=>{
  const a=fold(s);
  if(negativeStatus(a))return null;
  return lines(a).filter(x=>/^giao dich thanh cong!?$/.test(x)).length===1?"success":null;
 };
 function receipt(input){
  const issues=[],full=group(input,"full"),head=group(input,"headline"),id=group(input,"id"),numeric=group(input,"numericId");
  const labelled=compare("BANK_ID",[...full,...id],receiptId,issues,4);
  const digits=compare("NUMERIC_ID",numeric,s=>/^\d{11}$/.test(String(s).trim())?String(s).trim():null,issues,2);
  if(labelled&&digits&&labelled!==digits)issues.push("BANK_ID_CONFLICT");
  const bankId=labelled&&digits&&labelled===digits?labelled:null;
  const when=compare("DATE",[...full,...head],s=>receiptRow(s).when,issues,4);
  const amount=compare("AMOUNT",[...full,...head],s=>receiptRow(s).amount,issues,4);
  const success=compare("SUCCESS",[...full,...head],status,issues,4);
  const direction=compare("DIRECTION",full,s=>status(s)?receiptRow(s).direction:null,issues,2);
  if([full,head,id,numeric].some(x=>x.length!==2))issues.push("MISSING_EVIDENCE_GROUP");
  if(input.clipped)issues.push("EDGE_OR_CROPPED");
  return {bank:"VCB",kind:"receipt",bankId,when,reference:null,amount,direction:success?direction:null,amountConsensus:amount!==null,identitySupported:issues.length===0,issues:[...new Set(issues)],requiresReview:true};
 }
 // Diagnostic readers only: do not alter receipt() or promote candidates.
 function receiptProbeValues(input){
  const full=group(input,"full"),head=group(input,"headline"),recipient=group(input,"targetedRecipient"),transfer=group(input,"targetedTransfer"),states=group(input,"targetedStatus");
  const targetedAmount=s=>{let v=String(s??"").trim().replace(/[ \t\r\n]+/g," ");if(/^VND\s/i.test(v))v=v.slice(4)+" VND";return P.amount(v,{signed:false})?.amount??null;};
  const digits=s=>/^\d{11}$/.test(String(s).trim())?String(s).trim():null;
  const compact=s=>fold(s).replace(/\s+/g," ");
  const targetDirection=states.map((s,i)=>status(s)&&/^tai khoan nhan\s*:?\s*\d{6,20}$/.test(compact(recipient[i]))&&/^hinh thuc chuyen\s*:?\s*chuyen tien(?:\s+.*)?$/.test(compact(transfer[i]))?"out":null);
  return {
   amountFull:full.map(s=>receiptRow(s).amount),amountHeadline:head.map(s=>receiptRow(s).amount),amountTargeted:group(input,"targetedAmount").map(targetedAmount),
   bankIdFull:full.map(receiptId),bankIdLabelled:group(input,"id").map(receiptId),bankIdNumeric:group(input,"numericId").map(digits),
   dateFull:full.map(s=>receiptRow(s).when?.date??null),dateHeadline:head.map(s=>receiptRow(s).when?.date??null),
   timeFull:full.map(s=>receiptRow(s).when?.time??null),timeHeadline:head.map(s=>receiptRow(s).when?.time??null),
   directionFull:full.map(s=>status(s)?receiptRow(s).direction:null),directionTargeted:targetDirection,
   statusFull:full.map(status),statusHeadline:head.map(status),statusTargeted:states.map(status)
  };
 }
 // Separate review suggestions from strict evidence; never use these as dedup keys.
 function receiptReview(input,strict=receipt(input)){
  const v=receiptProbeValues(input);
  const result={amount:null,direction:null,bankId:null,bankIdOptions:[],when:null,reference:null,status:null,requiresReview:true,identitySupported:false};
  const statuses=[...group(input,"full"),...group(input,"headline"),...group(input,"targetedStatus")];
  const both=(a,val)=>a.length===2&&a.every(x=>x===val);
  if(input.clipped||statuses.some(negativeStatus))return result;
  if(!both(v.statusHeadline,"success")||!both(v.statusTargeted,"success"))return result;
  result.status="success";
  const candidate=v.amountHeadline[0];
  const known=[...v.amountFull,...v.amountHeadline,...v.amountTargeted].filter(x=>x!==null&&x!==undefined);
  if(Number.isSafeInteger(candidate)&&candidate>0&&both(v.amountHeadline,candidate)&&known.every(x=>x===candidate))result.amount=candidate;
  if(both(v.directionTargeted,"out")&&v.directionFull.filter(x=>x!==null&&x!==undefined).every(x=>x==="out"))result.direction="out";
  result.when=strict.when;
  result.bankId=strict.bankId;
  result.bankIdOptions=[...new Set([...v.bankIdFull,...v.bankIdLabelled,...v.bankIdNumeric].filter(Boolean))].sort();
  return result;
 }
 // Cash review does not establish bank identity. Keep the same date and signed amount checks.
 function cashHistory(input){
  const issues=[],wide=group(input,"wide"),narrow=group(input,"date"),amount=group(input,"amount"),check=group(input,"amountCheck");
  const when=compare("DATE",[...wide,...narrow],date,issues,4);
  const a=compare("AMOUNT",[...amount,...check],signed,issues,3);
  if(wide.length!==2||narrow.length!==2||amount.length!==2||check.length!==1)issues.push("MISSING_EVIDENCE_GROUP");
  if(input.clipped)issues.push("EDGE_OR_CROPPED");
  if(input.ambiguous)issues.push("AMBIGUOUS_LAYOUT");
  return {bank:"VCB",kind:"history",bankId:null,reference:null,when,amount:a?.amount??null,direction:a?.direction??null,amountConsensus:a!==null,identitySupported:false,issues:[...new Set(issues)],requiresReview:true};
 }
 function cashReceipt(input){
  const issues=[],full=group(input,"full"),head=group(input,"headline");
  const when=compare("DATE",[...full,...head],s=>receiptRow(s).when,issues,4);
  const v=receiptReview(input,{when,bankId:null});
  if([full,head,...["targetedAmount","targetedStatus","targetedRecipient","targetedTransfer"].map(k=>group(input,k))].some(a=>a.length!==2))issues.push("MISSING_EVIDENCE_GROUP");
  if(input.clipped)issues.push("EDGE_OR_CROPPED");
  if(v.status!=="success")issues.push("SUCCESS_UNCONFIRMED");
  if(v.amount===null)issues.push("AMOUNT_UNCONFIRMED");
  if(v.direction===null)issues.push("DIRECTION_UNCONFIRMED");
  const reviewFields={amount:v.amount,direction:v.direction,when:v.when,status:v.status,requiresReview:true,identitySupported:false};
  return {bank:"VCB",kind:"receipt",bankId:null,reference:null,when,amount:v.amount,direction:v.direction,amountConsensus:false,identitySupported:false,issues:[...new Set(issues)],requiresReview:true,reviewFields};
 }
 return {history,receipt,receiptProbeValues,receiptReview,cashHistory,cashReceipt};
}
module.exports=makeEvidence;
