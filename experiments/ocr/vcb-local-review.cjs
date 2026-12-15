"use strict";
const crypto=require("node:crypto");
const {planCashReview}=require("./vcb-cash-review.cjs");
function mountReview(data,planCashReview,onAccept=null){
 const root=document.getElementById("review"),summary=document.getElementById("summary"),filter=document.getElementById("review-filter"),bulk=document.getElementById("bulk-confirm"),progress=document.getElementById("review-progress"),cards=[];
 const el=(tag,text,parent)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(parent)parent.append(n);return n;};
 const input=(p,label,value,key,type="text")=>{const l=el("label",label,p),n=el("input",undefined,l);n.type=type;n.value=value??"";n.dataset.field=key;if(type==="number"){n.min="1";n.step="1";}return n;};
 const complete=c=>planCashReview([{observationId:c.id,confirmed:c.draft()}]).unique.length===1;
 const eligible=c=>!c.check.checked&&c.complete&&!c.possible&&!c.duplicate.value&&!c.warned;
 function renderSummary(){
  try{
   // Only suggest earlier matching rows. Never select a duplicate automatically.
   for(const [i,c] of cards.entries()){
    const old=c.duplicate.value,v=c.draft();
    c.duplicate.replaceChildren();const keep=el("option","Giữ riêng",c.duplicate);keep.value="";
    for(const p of cards.slice(0,i)){
     const a=p.draft();
     if(v.amount>0&&v.direction&&v.when.date&&v.when.time&&a.amount===v.amount&&a.direction===v.direction&&a.when.date===v.when.date&&a.when.time.slice(0,5)===v.when.time.slice(0,5)&&(a.when.time.length===5||v.when.time.length===5||a.when.time===v.when.time)){
      const o=el("option",p.label+" · "+a.amount.toLocaleString("vi-VN")+" · "+a.when.time,c.duplicate);o.value=p.id;
     }
    }
    if([...c.duplicate.options].some(o=>o.value===old))c.duplicate.value=old;else if(old){c.check.checked=false;}
    c.possible=c.duplicate.options.length>1;
    c.complete=complete(c);
   }
   const p=planCashReview(cards.map(c=>c.read())),held=new Set(p.hold.map(x=>x.observationId));
   for(const c of cards){
    const needs=!c.complete||(!c.check.checked&&c.warned)||(c.check.checked&&held.has(c.id));
    c.status.textContent=!c.complete?"Thiếu hoặc sai định dạng":c.check.checked?(held.has(c.id)?"Đã tick nhưng còn HOLD":"Đã xác nhận"):c.possible?"Có thể trùng — kiểm tra ảnh":c.warned?"Kiểm tra cảnh báo OCR":"Đủ 4 trường — chờ duyệt";
    c.box.hidden=filter.value==="pending"?c.check.checked&&!held.has(c.id):filter.value==="needs"?!needs:filter.value==="duplicates"?!c.possible:filter.value==="confirmed"?!(c.check.checked&&!held.has(c.id)):false;
   }
   const available=cards.filter(c=>eligible(c)&&!c.box.hidden).length;
   bulk.disabled=available===0;
   bulk.textContent="Tôi đã kiểm tra ảnh — xác nhận nhanh "+available+" dòng";
   progress.textContent="Đã tick "+cards.filter(c=>c.check.checked).length+"/"+cards.length+" · Còn HOLD "+p.hold.length+" · Thiếu thông tin "+cards.filter(c=>!c.complete).length+" · Có thể trùng "+cards.filter(c=>c.possible).length;
   summary.textContent=JSON.stringify({observations:cards.length,confirmed:cards.filter(c=>c.check.checked).length,unique:p.unique.length,duplicates:p.duplicateObservations,hold:p.hold.length,outgoing:p.outgoing,incoming:p.incoming,writeAllowed:false},null,2);
   return p;
  }catch(e){summary.textContent="Không thể lập nhóm: "+e.message;return null;}
 }
 for(const [i,image] of data.images.entries()){
  const section=el("section",undefined,root);el("h2","Ảnh "+(i+1)+" · "+(image.kind==="receipt"?"Biên nhận":"Lịch sử"),section);
  const details=el("details",undefined,section);el("summary","Xem ảnh gốc",details);const im=el("img",undefined,details);im.src=image.dataUrl;im.alt="Ảnh giao dịch "+(i+1);
  for(const [j,row] of image.rows.entries()){
   const box=el("fieldset",undefined,section);el("legend","Dòng "+(j+1),box);
   const v=row.reviewFields||row;
   const warnings=(row.issues||[]).filter(s=>! /^(BANK_ID|NUMERIC_ID|REFERENCE)_/.test(s));
   el("p",warnings.join(" · ")||"Kiểm tra lại bốn trường trước khi xác nhận.",box).className="issues";
   const rowStatus=el("p","",box);rowStatus.className="row-status";
   const f={};
   f.amount=input(box,"Số tiền (VND)",v.amount,"amount","number");
   const l=el("label","Chiều tiền",box);f.direction=el("select",undefined,l);for(const [value,label] of [["","Chọn chiều"],["out","Chuyển ra"],["in","Nhận vào"]]){const o=el("option",label,f.direction);o.value=value;}f.direction.value=v.direction||"";
   f.date=input(box,"Ngày",v.when?.date,"date");f.time=input(box,"Giờ HH:mm hoặc HH:mm:ss",v.when?.time,"time");f.time.step="1";
   const status=image.kind==="receipt"?el("label","Xác nhận biên nhận thành công",box):null;const success=status?el("input",undefined,status):null;if(success)success.type="checkbox";
   const dupLabel=el("label","Nếu trùng ảnh trước: chọn dòng gốc sau khi đối chiếu",box),duplicate=el("select",undefined,dupLabel);duplicate.dataset.duplicate="true";
   const confirm=el("label","Đã kiểm tra số tiền, chiều tiền, ngày và giờ",box),check=el("input",undefined,confirm);check.type="checkbox";check.dataset.confirm="true";
   const id="image-"+i+"-row-"+j,label="Ảnh "+(i+1)+" / Dòng "+(j+1);
   const draft=()=>({byUser:true,kind:image.kind,amount:Number(f.amount.value),direction:f.direction.value,when:{date:f.date.value.trim(),time:f.time.value.trim()},status:success?.checked?"success":null});
   const read=()=>({observationId:id,confirmed:check.checked?draft():null,duplicateOf:duplicate.value||null});
   cards.push({id,label,draft,read,check,duplicate,box,status:rowStatus,warned:warnings.length>0});for(const n of [...Object.values(f),duplicate,...(success?[success]:[])])n.addEventListener("input",()=>{check.checked=false;renderSummary();});check.addEventListener("change",renderSummary);
  }
 }
 filter.addEventListener("change",renderSummary);
 bulk.addEventListener("click",()=>{
  const current=renderSummary();if(!current)return;
  const selected=cards.filter(c=>eligible(c)&&!c.box.hidden);
  if(!selected.length||!window.confirm("Bạn đã đối chiếu "+selected.length+" dòng với ảnh gốc? Chỉ xác nhận các dòng đủ trường đang hiển thị, không tự gộp trùng."))return;
  for(const c of selected)c.check.checked=true;
  renderSummary();
 });
 document.getElementById("refresh").addEventListener("click",renderSummary);
 document.getElementById("export-bank").addEventListener("click",()=>{const p=renderSummary();if(!p)return;if(p.hold.length||!p.unique.length){window.alert("Hãy hoàn tất duyệt và chống trùng trước khi xuất danh sách.");return;}const groups=p.unique.map(({key,amount,direction,when})=>({key,amount,direction,when}));if(onAccept){onAccept(groups);return;}const blob=new Blob([JSON.stringify({format:"smart-money-bank-review-v1",groups},null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=el("a");a.href=url;a.download="SmartMoney-Bank-Review.json";a.click();URL.revokeObjectURL(url);});
 document.getElementById("export").addEventListener("click",()=>{const p=renderSummary();if(!p)return;const blob=new Blob([summary.textContent],{type:"application/json"}),url=URL.createObjectURL(blob),a=el("a");a.href=url;a.download="review-summary.json";a.click();URL.revokeObjectURL(url);});
 renderSummary();
}
function renderReview(images){
 if(!Array.isArray(images)||images.length!==4||images.some(x=>!["history","receipt"].includes(x.kind)||!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(x.dataUrl)||!Array.isArray(x.rows)))throw Error("Invalid local review images");
 // Base64 avoids script termination by OCR text. CSP hash permits only this exact script.
 const encoded=Buffer.from(JSON.stringify({images}),"utf8").toString("base64");
 const script=("("+mountReview.toString()+")(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob("+JSON.stringify(encoded)+"),c=>c.charCodeAt(0)))),"+planCashReview.toString()+");").replace(/\r\n?/g,"\n");
 const hash=crypto.createHash("sha256").update(script).digest("base64");
 return '<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'sha256-'+hash+'\'; style-src \'unsafe-inline\'; img-src data:; connect-src \'none\'; object-src \'none\'; base-uri \'none\'; form-action \'none\'"><title>Smart Money - Duyệt riêng tư</title><style>body{font:15px system-ui;margin:18px auto;max-width:850px;padding:0 12px;color:#172a40;background:#f4f8fc}section,fieldset,pre{background:white;border:1px solid #d2dce6;border-radius:8px;padding:14px;margin:12px 0}label{display:block;margin:9px 0}input:not([type=checkbox]),select{display:block;width:95%;max-width:460px;padding:7px;border:1px solid #a8b9c9;border-radius:5px}input[type=checkbox]{margin-left:10px}button{padding:8px 12px;margin:5px;border:1px solid #adc3d8;background:#e8f2fc;border-radius:6px}img{max-width:100%;height:auto}.issues{color:#845600;overflow-wrap:anywhere}pre{white-space:pre-wrap}summary{cursor:pointer}.row-status{font-weight:600;color:#345d85}button:disabled{opacity:.5;cursor:not-allowed}fieldset[hidden]{display:none}</style></head><body><h1>Duyệt giao dịch ngân hàng</h1><p>Chỉ kiểm thử cục bộ. Kiểm tra số tiền, chiều tiền, ngày và giờ; không cần mã giao dịch. Chỉ chọn trùng sau khi đối chiếu ảnh gốc. Tiền chuyển ra/vào chưa tự động là chi/thu nếu là chuyển nội bộ. Tất cả ảnh phải cùng nguồn tiền.</p><div><label>Lọc dòng giao dịch<select id="review-filter"><option value="all">Tất cả</option><option value="pending">Chưa duyệt / còn HOLD</option><option value="needs">Thiếu thông tin / cần sửa</option><option value="duplicates">Có thể trùng</option><option value="confirmed">Đã xác nhận</option></select></label><p id="review-progress" aria-live="polite"></p><button id="bulk-confirm" disabled>Xác nhận nhanh</button><p>Chỉ dùng xác nhận nhanh sau khi xem ảnh. Dòng có cảnh báo hoặc nghi trùng vẫn kiểm tra riêng.</p></div><div id="review"></div><h2>Kết quả chống trùng</h2><pre id="summary"></pre><button id="refresh">Tính lại</button><button id="export">Xuất báo cáo tổng hợp</button><button id="export-bank">Xuất danh sách đã duyệt cho Smart Money</button><p>File HTML chứa ảnh ngân hàng riêng tư. Không gửi hoặc đưa lên Cloud. Chỉ gửi review-summary.json nếu muốn chia sẻ kết quả.</p><script>'+script+'</script></body></html>';
}
function extractReviewImages(html){
 const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)],csp=html.match(/script-src 'sha256-([^']+)'/);
 if(scripts.length!==1||!csp)throw Error("Unexpected review HTML");
 const script=scripts[0][1],hash=s=>crypto.createHash("sha256").update(s).digest("base64");
 if(csp[1]!==hash(script)&&csp[1]!==hash(script.replace(/\r\n?/g,"\n")))throw Error("Review checksum mismatch");
 const matches=[...script.matchAll(/atob\("([A-Za-z0-9+/=]+)"\)/g)];
 if(matches.length!==1)throw Error("Unexpected review payload");
 const data=JSON.parse(Buffer.from(matches[0][1],"base64").toString("utf8"));
 return data.images;
}
module.exports={renderReview,extractReviewImages,mountReview};
