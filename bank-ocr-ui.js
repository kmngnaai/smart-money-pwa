"use strict";
(function(){
 const $=id=>document.getElementById(id),photos=$("photos"),selected=$("selected"),scan=$("scan"),status=$("ocrStatus"),root=$("review"),summary=$("summary");
 let items=[],rows=[],running=false,sending=false,worker=null,sentKeys=new Set(),skipped=0;
 const el=(tag,text,parent)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(parent)parent.append(n);return n;};
 const btn=(text,fn,p)=>{const b=el("button",text,p);b.type="button";b.onclick=fn;return b;};
 const fmt=n=>new Intl.NumberFormat("vi-VN").format(n)+" đ";
 const exact=(a,b)=>a.amount===b.amount&&a.direction===b.direction&&a.date===b.date&&a.time.slice(0,5)===b.time.slice(0,5)&&(a.time.length===5||b.time.length===5||a.time===b.time);
 const draft=r=>({key:r.key,amount:Number(r.amount.value),direction:r.direction.value,date:r.date.value,time:r.time.value});
 const complete=r=>{
  const d=draft(r);
  return Number.isSafeInteger(d.amount)&&d.amount>0&&["in","out"].includes(d.direction)&&/^\d{4}-\d{2}-\d{2}$/.test(d.date)&&/^\d{2}:\d{2}(?::\d{2})?$/.test(d.time)&&Number.isFinite(Date.parse(d.date+"T"+d.time+"+07:00"))&&r.success.checked;
 };
 function refresh(){
  const eligible=[],unresolved=[];
  for(const [i,r] of rows.entries()){
   const d=draft(r);
   if(sentKeys.has(r.key)){r.state.textContent="Đã chuyển vào danh sách chờ";continue;}
   if(r.skip){r.state.textContent="Đã xác nhận trùng ảnh";continue;}
   if(!complete(r)){r.state.textContent="Cần bổ sung hoặc kiểm tra biên nhận";unresolved.push(r);r.dup.hidden=true;continue;}
   const matches=rows.slice(0,i).filter(p=>p.image!==r.image&&!p.skip&&complete(p)&&exact(d,draft(p)));
   r.dup.hidden=!matches.length||r.separate;
   if(matches.length&&!r.separate){r.state.textContent="Nghi trùng ảnh trước: "+matches.map(p=>p.label).join(", ");unresolved.push(r);continue;}
   r.state.textContent="Đủ thông tin — sẵn sàng đối chiếu";
   eligible.push({key:d.key,amount:d.amount,direction:d.direction,when:{date:d.date,time:d.time}});
  }
  const count=eligible.length,pending=unresolved.length,confirmed=rows.filter(r=>r.skip).length;
  summary.textContent=rows.length+" dòng nhận dạng · "+count+" sẵn sàng · "+pending+" cần xem · "+sentKeys.size+" đã chuyển · "+confirmed+" trùng đã xác nhận"+(skipped?" · "+skipped+" ảnh giống hệt đã bỏ bản sao":"");
  $("export-bank").textContent=count?"Đối chiếu "+count+" giao dịch":"Không còn giao dịch đủ thông tin";
  $("export-bank").disabled=!count||sending||running;
  return eligible;
 }
 function renderImage(item,result){
  const section=el("section",undefined,root),title=el("h3","Ảnh "+item.number+" · "+(result.kind==="receipt"?"Biên nhận":result.kind==="history"?"Lịch sử":"Chưa rõ loại"),section);
  const details=el("details",undefined,section);el("summary","Xem ảnh gốc",details);const im=el("img",undefined,details);im.src=item.url;
  if(result.kind==="unknown"||!result.rows.length){el("p","Không xác định chắc bố cục. Chọn loại ảnh để thử lại riêng ảnh này.",section);const s=el("select",undefined,section);for(const [v,t] of [["history","Lịch sử giao dịch"],["receipt","Biên nhận"]]){const o=el("option",t,s);o.value=v;}
   const retry=btn("Nhận dạng lại ảnh này",async()=>{if(running||sending)return;section.remove();await recognize([item],s.value);},section);return;
  }
  for(const [j,row] of result.rows.entries()){
   const v=row.reviewFields||row,box=el("fieldset",undefined,section),label="Ảnh "+item.number+" / dòng "+(j+1);
   const legend=el("legend",label,box),state=el("p","",box);state.className="row-status";
   const input=(text,value,type)=>{const l=el("label",text,box),n=el("input",undefined,l);n.type=type;n.value=value??"";if(type==="time")n.step="1";if(type==="number"){n.min="1";n.step="1";}return n;};
   const amount=input("Số tiền",v.amount,"number"),l=el("label","Chiều tiền",box),direction=el("select",undefined,l);for(const [val,name] of [["","Chọn chiều"],["out","Chi / chuyển ra"],["in","Thu / nhận vào"]]){const o=el("option",name,direction);o.value=val;}direction.value=v.direction||"";
   const date=input("Ngày",v.when?.date,"date"),time=input("Giờ",v.when?.time,"time");
   const success=el("input",undefined,box);success.type="checkbox";success.checked=result.kind!=="receipt"||v.status==="success";success.hidden=true;
   if(!success.checked){const text=el("label","Biên nhận chưa xác nhận thành công",box);text.prepend(success);success.hidden=false;}
   const warnings=(row.issues||[]).filter(x=>!/^(BANK_ID|NUMERIC_ID|REFERENCE)_/.test(x));
   if(warnings.length)el("p",warnings.join(" · "),box).className="issues";
   const dup=el("div",undefined,box),r={image:item.number,key:"ocr-"+item.hash+"-"+j,label,box,state,amount,direction,date,time,success,dup,separate:false,skip:false};
   btn("Đúng là trùng",()=>{r.skip=true;for(const n of [amount,direction,date,time,success])n.disabled=true;dup.hidden=true;refresh();},dup);
   btn("Giữ riêng",()=>{r.separate=true;refresh();},dup);
   for(const n of [amount,direction,date,time,success])n.addEventListener("input",()=>{r.separate=false;refresh();});
   rows.push(r);
  }
 }
 async function recognize(batch,kind="auto"){
  running=true;photos.disabled=true;scan.disabled=true;refresh();const started=performance.now();
  try{
   if(!window.Tesseract||!window.VCBPipeline)throw Error("Chưa có bộ OCR được đóng gói.");
   const asset=p=>new URL("./ocr-assets/"+p,location.href).href;status.textContent="Đang tải OCR cục bộ…";
   worker=await Tesseract.createWorker(["vie","eng"],1,{workerPath:asset("worker.min.js"),corePath:asset("core"),langPath:asset("lang"),workerBlobURL:false,cacheMethod:"none",gzip:true});
   const pipe=VCBPipeline(VCBLayout,VCBEvidence(VCBParser),{cashOnly:true});
   for(const [i,item] of batch.entries()){
    status.textContent="Đang nhận dạng "+(i+1)+"/"+batch.length+" ảnh…";
    try{renderImage(item,await pipe.scan(item.file,kind,worker));}
    catch(e){renderImage(item,{kind:"unknown",rows:[]});}
   }
   $("reviewArea").hidden=false;status.textContent="Đã nhận dạng trong "+((performance.now()-started)/1000).toFixed(1)+" giây. Chỉ sửa dòng thiếu hoặc nghi trùng; không phải tick từng dòng.";
  }catch(e){status.textContent="Không hoàn tất OCR: "+e.message;scan.disabled=false;}
  finally{if(worker)try{await worker.terminate();}catch{}worker=null;running=false;refresh();}
 }
 photos.addEventListener("change",async()=>{
  if(running||sending||rows.length)return;
  const files=Array.from(photos.files);
  if(!files.length)return;
  if(files.length>6||files.some(f=>!["image/png","image/jpeg","image/webp"].includes(f.type)||f.size>15*1024*1024)||files.reduce((n,f)=>n+f.size,0)>40*1024*1024){photos.value="";status.textContent="Tối đa 6 ảnh PNG/JPEG/WebP, mỗi ảnh 15 MB, tổng 40 MB.";return;}
  photos.disabled=true;running=true;
  try{
   const seen=new Set();for(const [i,file] of files.entries()){
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await file.arrayBuffer())),b=>b.toString(16).padStart(2,"0")).join("");
    if(seen.has(hash)){skipped++;continue;}seen.add(hash);
    items.push({file,hash,number:i+1,url:URL.createObjectURL(file)});
   }
   await recognize(items);
  }catch(e){running=false;photos.disabled=false;status.textContent=e.message;}
 });
 scan.addEventListener("click",()=>{if(!running&&!rows.length&&items.length)recognize(items);});
 $("export-bank").addEventListener("click",()=>{
  if(sending||running)return;const groups=refresh();if(!groups.length)return;
  sending=true;refresh();
  window.parent.postMessage({type:"smart-money-bank-ocr-append-v2",groups},location.origin);
 });
 window.addEventListener("message",e=>{
  if(e.source!==window.parent||e.origin!==location.origin||e.data?.type!=="smart-money-bank-ocr-append-result-v2"||!sending)return;
  sending=false;
  if(e.data.ok){for(const k of e.data.keys)sentKeys.add(k);for(const r of rows.filter(r=>sentKeys.has(r.key))){for(const n of [r.amount,r.direction,r.date,r.time,r.success])n.disabled=true;r.dup.hidden=true;}status.textContent="Đã chuyển các dòng đủ thông tin. Bạn có thể thêm ngay trong danh sách bên dưới hoặc tiếp tục sửa dòng còn thiếu.";}
  else status.textContent="Chưa chuyển được: "+e.data.error;
  refresh();
 });
 window.addEventListener("pagehide",()=>{for(const i of items)URL.revokeObjectURL(i.url);if(worker)worker.terminate().catch(()=>{});});
})();
