"use strict";
(function(){
 const $=id=>document.getElementById(id),photos=$("photos"),selected=$("selected"),scan=$("scan"),status=$("ocrStatus");
 let items=[],running=false,finished=false;
 const el=(tag,text,parent)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(parent)parent.append(n);return n;};
 function clear(){for(const i of items)URL.revokeObjectURL(i.url);items=[];selected.replaceChildren();}
 photos.addEventListener("change",()=>{
  if(running||finished)return;
  clear();scan.disabled=true;
  const files=Array.from(photos.files);
  if(!files.length)return;
  if(files.length>6||files.some(f=>!["image/png","image/jpeg","image/webp"].includes(f.type)||f.size>15*1024*1024)||files.reduce((n,f)=>n+f.size,0)>40*1024*1024){photos.value="";status.textContent="Chọn tối đa 6 ảnh PNG/JPEG/WebP, mỗi ảnh tối đa 15 MB, tổng tối đa 40 MB.";return;}
  for(const [i,file] of files.entries()){
   const box=el("div",undefined,selected);el("p","Ảnh "+(i+1),box);const url=URL.createObjectURL(file),im=el("img",undefined,box);im.src=url;im.alt="Ảnh "+(i+1);
   const l=el("label","Loại ảnh",box),kind=el("select",undefined,l);
   for(const [v,t] of [["","Chọn loại"],["history","Lịch sử giao dịch"],["receipt","Biên nhận"]]){const o=el("option",t,kind);o.value=v;}
   kind.addEventListener("change",()=>{scan.disabled=items.some(x=>!x.kind.value);});
   items.push({file,url,kind});
  }
  status.textContent="Chọn loại cho từng ảnh.";
 });
 scan.addEventListener("click",async()=>{
  if(running||finished||!items.length||items.some(x=>!x.kind.value))return;
  running=true;scan.disabled=true;photos.disabled=true;for(const i of items)i.kind.disabled=true;
  let worker;
  try{
   status.textContent="Đang tải bộ OCR cục bộ…";
   if(!window.Tesseract||!window.VCBPipeline||!window.mountBankOcrReview)throw Error("Chưa có bộ OCR được đóng gói.");
   const asset=p=>new URL("./ocr-assets/"+p,location.href).href;
   worker=await Tesseract.createWorker(["vie","eng"],1,{workerPath:asset("worker.min.js"),corePath:asset("core"),langPath:asset("lang"),workerBlobURL:false,cacheMethod:"none",gzip:true});
   const pipe=VCBPipeline(VCBLayout,VCBEvidence(VCBParser),{cashOnly:true}),images=[];
   for(const [i,item] of items.entries()){
    status.textContent="Đang nhận dạng ảnh "+(i+1)+"/"+items.length+"…";
    const r=await pipe.scan(item.file,item.kind.value,worker);
    if(!r.rows.length)throw Error("Ảnh "+(i+1)+" không nhận ra dòng nào. Kiểm tra loại ảnh và bố cục, không bỏ qua ảnh này.");
    images.push({kind:r.kind,dataUrl:item.url,rows:r.rows.map(v=>({amount:v.amount,direction:v.direction,when:v.when,status:v.status,issues:v.issues||[]}))});
   }
   $("reviewArea").hidden=false;selected.hidden=true;finished=true;
   window.mountBankOcrReview({images},VCBCashReview.planCashReview,groups=>{
    if(window.parent===window){status.textContent="Mở OCR từ Smart Money để chuyển danh sách.";return;}
    window.parent.postMessage({type:"smart-money-bank-ocr-reviewed-v1",groups},location.origin);
   });
   status.textContent="Đã nhận dạng "+images.reduce((n,x)=>n+x.rows.length,0)+" dòng. Kiểm tra đủ số dòng và từng trường trước khi chuyển danh sách.";
  }catch(e){status.textContent="Không hoàn tất OCR: "+e.message;photos.disabled=false;for(const i of items)i.kind.disabled=false;}
  finally{if(worker)try{await worker.terminate();}catch{}running=false;scan.disabled=finished||items.some(x=>!x.kind.value);}
 });
 window.addEventListener("pagehide",clear);
})();
