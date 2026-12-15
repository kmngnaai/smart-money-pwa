"use strict";
// Browser-only read-only adapter. The caller owns a single local Tesseract worker.
function makePipeline(L,E,{onEvidence=null,receiptProbe=false,cashOnly=false}={}){
 const maxPixels=16000000;
 function canvas(w,h){const c=document.createElement("canvas");c.width=w;c.height=h;return c;}
 async function decode(blob){
  if(!(blob instanceof Blob)||!["image/png","image/jpeg","image/webp"].includes(blob.type)||blob.size>15*1024*1024)throw Error("Unsupported image");
  const url=URL.createObjectURL(blob);
  try{const im=new Image();await new Promise((ok,bad)=>{im.onload=ok;im.onerror=()=>bad(Error("Image decode failed"));im.src=url;});
   const w=im.naturalWidth,h=im.naturalHeight;if(w<250||h<400||w*h>maxPixels)throw Error("Image dimensions out of range");
   const c=canvas(w,h);c.getContext("2d").drawImage(im,0,0);return c;
  }finally{URL.revokeObjectURL(url);}
 }
 function rgb(c){const d=c.getContext("2d").getImageData(0,0,c.width,c.height).data,out=new Uint8Array(c.width*c.height*3);for(let i=0,j=0;i<d.length;i+=4){out[j++]=d[i];out[j++]=d[i+1];out[j++]=d[i+2];}return out;}
 function prepare(c,box,threshold,pad=0,maxScale=2){
  if(!box)return null;const [x,y,x2,y2]=box.map(Math.round),w=x2-x,h=y2-y;
  if(x<0||y<0||x2>c.width||y2>c.height||w<=0||h<=0)return null;
  const scale=Math.min(maxScale,Math.sqrt(maxPixels/(w*h))),t=canvas(Math.floor(w*scale),Math.floor(h*scale)),ctx=t.getContext("2d");
  ctx.drawImage(c,x,y,w,h,0,0,t.width,t.height);
  const img=ctx.getImageData(0,0,t.width,t.height),d=img.data;
  for(let i=0;i<d.length;i+=4){const gray=.299*d[i]+.587*d[i+1]+.114*d[i+2],v=threshold?(gray>120?0:255):255-Math.min(255,Math.max(0,(gray-20)*1.3));d[i]=d[i+1]=d[i+2]=v;d[i+3]=255;}
  ctx.putImageData(img,0,0);if(!pad)return t;
  const framed=canvas(t.width+2*pad,t.height+2*pad),fx=framed.getContext("2d");fx.fillStyle="#fff";fx.fillRect(0,0,framed.width,framed.height);fx.drawImage(t,pad,pad);t.width=t.height=1;return framed;
 }
 async function pair(c,box,worker,psm,{whitelist="",pad=0}={}){
  if(!box)return ["",""];const out=[];
  for(const threshold of [false,true]){const t=prepare(c,box,threshold,pad);if(!t){out.push("");continue;}
   await worker.setParameters({tessedit_pageseg_mode:String(psm),tessedit_char_whitelist:whitelist});
   try{const r=await worker.recognize(t);out.push(r.data.text.trim());}finally{t.width=t.height=1;}
  }return out;
 }
 // Bounded left/vertical expansion and distinct scale/padding: corroboration, not a guarantee of truth.
 async function checkAmount(c,row,worker){
  if(!row.amountBox)return "";
  const [x,y,x2,y2]=row.amountBox,margin=Math.max(3,Math.round(c.width*.012));
  // Keep the existing right boundary (before the marker column) and row boundaries.
  const expanded=[Math.max(Math.floor(c.width*.62),x-margin),Math.max(row.top,y-margin),x2,Math.min(row.bottom,y2+margin)];
  const t=prepare(c,expanded,false,24,3);
  if(!t)return "";
  try{
   await worker.setParameters({tessedit_pageseg_mode:"7",tessedit_char_whitelist:""});
   return (await worker.recognize(t)).data.text.trim();
  }finally{t.width=t.height=1;}
 }
 async function history(c,worker,detected=null){
  const w=c.width,h=c.height,layout=detected||L.detectLayout(rgb(c),w,h),rows=[];
  if(layout.rows.length>80)throw Error("Too many candidate rows");
  for(const r of layout.rows){
   const wideBox=[Math.floor(w*.025),r.top,Math.floor(w*.62),r.bottom];
   const referenceBox=[Math.floor(w*.025),Math.max(r.top,r.bottom-Math.round(w*.14)),Math.floor(w*.62),r.bottom];
   const input={wide:await pair(c,wideBox,worker,6),...(cashOnly?{}:{id:await pair(c,r.idBox,worker,7)}),date:await pair(c,r.dateBox,worker,7,{whitelist:"0123456789:- ",pad:24}),...(cashOnly?{}:{reference:await pair(c,referenceBox,worker,6)}),amount:await pair(c,r.amountBox,worker,7),amountCheck:[await checkAmount(c,r,worker)],clipped:r.edgeTop||r.edgeBottom,ambiguous:r.ambiguous};
   const result=cashOnly?E.cashHistory(input):E.history(input);if(onEvidence)onEvidence("history",input,result);rows.push(result);
  }
  return {kind:"history",rows,warnings:rows.length?[]:["NO_LAYOUT_ROWS"]};
 }
 async function receipt(c,worker){
  const w=c.width,h=c.height,box=(x,y,x2,y2)=>[Math.floor(x*w),Math.floor(y*h),Math.floor(x2*w),Math.floor(y2*h)];
  // VCB dark receipt template; no auto classification or inference from color.
  const full=await pair(c,box(.02,.04,.98,.91),worker,6);
  const headline=await pair(c,box(.12,.18,.88,.35),worker,6);
  const input={full,headline};
  if(!cashOnly){
   input.id=await pair(c,box(.04,.82,.96,.89),worker,6);
   input.numericId=await pair(c,box(.66,.83,.95,.882),worker,7,{whitelist:"0123456789",pad:24});
  }
  const result=cashOnly?null:E.receipt(input);
  // Opt-in diagnostic crops for VCB dark receipts. Never feed these into the acceptance gate yet.
  if(receiptProbe||cashOnly){
   input.targetedAmount=await pair(c,box(.27,.246,.73,.296),worker,7,{pad:24});
   input.targetedStatus=await pair(c,box(.25,.202,.75,.242),worker,7,{pad:24});
   input.targetedRecipient=await pair(c,box(.055,.392,.94,.445),worker,7,{pad:24});
   input.targetedTransfer=await pair(c,box(.055,.758,.94,.822),worker,6,{pad:24});
  }
  const final=cashOnly?E.cashReceipt(input):result;
  if(receiptProbe&&!cashOnly)final.reviewFields=E.receiptReview(input,final);
  if(onEvidence)onEvidence("receipt",input,final);
  return {kind:"receipt",rows:[final],warnings:[]};
 }
 async function scan(blob,kind,worker){
  if(!["history","receipt","auto"].includes(kind))throw Error("Choose image type");
  const c=await decode(blob);
  try{
   if(kind!=="auto")return kind==="history"?await history(c,worker):await receipt(c,worker);
   if(!cashOnly)throw Error("Auto layout requires cash-only mode");
   const layout=L.detectLayout(rgb(c),c.width,c.height);
   // Layout proposes the scan type only. Amount/direction/date still require OCR evidence.
   if(layout.rows.length&&layout.separators.length)return await history(c,worker,layout);
   const r=await receipt(c,worker),v=r.rows[0]?.reviewFields;
   if(v?.status==="success"||(!layout.rows.length&&v?.amount&&v?.direction))return r;
   if(layout.rows.length)return await history(c,worker,layout);
   return {...r,kind:"unknown",warnings:["UNKNOWN_LAYOUT"]};
  }
  finally{c.width=c.height=1;}
 }
 return {scan};
}
module.exports=makePipeline;
