"use strict";
const crypto=require("node:crypto");
const {planConfirmed}=require("./vcb-confirmed-plan.cjs");
function mountReview(data,planConfirmed){
 const root=document.getElementById("review"),summary=document.getElementById("summary"),source=document.getElementById("source"),cards=[];
 const el=(tag,text,parent)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(parent)parent.append(n);return n;};
 const input=(p,label,value,key,type="text")=>{const l=el("label",label,p),n=el("input",undefined,l);n.type=type;n.value=value??"";n.dataset.field=key;if(type==="number"){n.min="1";n.step="1";}return n;};
 function renderSummary(){
  try{
   const p=planConfirmed(cards.map(c=>c.read()));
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
   el("p",(row.issues||[]).join(" · ")||"OCR đủ bằng chứng; vẫn cần xác nhận.",box).className="issues";
   const f={};
   f.amount=input(box,"Số tiền (VND)",v.amount,"amount","number");
   const l=el("label","Chiều tiền",box);f.direction=el("select",undefined,l);for(const [value,label] of [["","Chọn chiều"],["out","Chuyển ra"],["in","Nhận vào"]]){const o=el("option",label,f.direction);o.value=value;}f.direction.value=v.direction||"";
   f.bankId=input(box,"Mã giao dịch (11 chữ số)",v.bankId,"bankId");
   if(Array.isArray(v.bankIdOptions)&&v.bankIdOptions.length){const options=el("div",undefined,box);el("span","Ứng viên OCR (kiểm tra ảnh): ",options);for(const id of v.bankIdOptions){const b=el("button",id,options);b.type="button";b.addEventListener("click",()=>{f.bankId.value=id;check.checked=false;renderSummary();});}}
   f.date=input(box,"Ngày",v.when?.date,"date");f.time=input(box,"Giờ HH:mm hoặc HH:mm:ss",v.when?.time,"time");
   f.reference=input(box,"Số tham chiếu (nếu có)",v.reference,"reference");
   const status=image.kind==="receipt"?el("label","Xác nhận biên nhận thành công",box):null;const success=status?el("input",undefined,status):null;if(success)success.type="checkbox";
   const confirm=el("label","Đã kiểm tra đúng ảnh, mã và số tiền",box),check=el("input",undefined,confirm);check.type="checkbox";check.dataset.confirm="true";
   const read=()=>({observationId:"image-"+i+"-row-"+j,confirmed:check.checked?{byUser:true,bank:"VCB",sourceKey:source.value.trim(),kind:image.kind,bankId:f.bankId.value.trim(),amount:Number(f.amount.value),direction:f.direction.value,reference:f.reference.value.trim()||null,when:{date:f.date.value.trim(),time:f.time.value.trim(),precision:f.time.value.trim().length===5?"minute":"second",timezone:"Asia/Ho_Chi_Minh"},status:success?.checked?"success":null}:null});
   cards.push({read,check});for(const n of [...Object.values(f),...(success?[success]:[])])n.addEventListener("input",()=>{check.checked=false;renderSummary();});check.addEventListener("change",renderSummary);
  }
 }
 source.addEventListener("input",()=>{for(const c of cards)c.check.checked=false;renderSummary();});
 document.getElementById("refresh").addEventListener("click",renderSummary);
 document.getElementById("export").addEventListener("click",()=>{const p=renderSummary();if(!p)return;const blob=new Blob([summary.textContent],{type:"application/json"}),url=URL.createObjectURL(blob),a=el("a");a.href=url;a.download="review-summary.json";a.click();URL.revokeObjectURL(url);});
 renderSummary();
}
function renderReview(images){
 if(!Array.isArray(images)||images.length!==4||images.some(x=>!["history","receipt"].includes(x.kind)||!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(x.dataUrl)||!Array.isArray(x.rows)))throw Error("Invalid local review images");
 // Base64 avoids script termination by OCR text. CSP hash permits only this exact script.
 const encoded=Buffer.from(JSON.stringify({images}),"utf8").toString("base64");
 const script=("("+mountReview.toString()+")(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob("+JSON.stringify(encoded)+"),c=>c.charCodeAt(0)))),"+planConfirmed.toString()+");").replace(/\r\n?/g,"\n");
 const hash=crypto.createHash("sha256").update(script).digest("base64");
 return '<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'sha256-'+hash+'\'; style-src \'unsafe-inline\'; img-src data:; connect-src \'none\'; object-src \'none\'; base-uri \'none\'; form-action \'none\'"><title>Smart Money - Duyệt riêng tư</title><style>body{font:15px system-ui;margin:18px auto;max-width:850px;padding:0 12px;color:#172a40;background:#f4f8fc}section,fieldset,pre{background:white;border:1px solid #d2dce6;border-radius:8px;padding:14px;margin:12px 0}label{display:block;margin:9px 0}input:not([type=checkbox]),select{display:block;width:95%;max-width:460px;padding:7px;border:1px solid #a8b9c9;border-radius:5px}input[type=checkbox]{margin-left:10px}button{padding:8px 12px;margin:5px;border:1px solid #adc3d8;background:#e8f2fc;border-radius:6px}img{max-width:100%;height:auto}.issues{color:#845600;overflow-wrap:anywhere}pre{white-space:pre-wrap}summary{cursor:pointer}</style></head><body><h1>Duyệt giao dịch ngân hàng</h1><p>Chỉ kiểm thử cục bộ. Không lưu sổ thu chi. Mở ảnh gốc, sửa thông tin và xác nhận từng dòng. Không suy diễn mã thiếu. Tất cả ảnh phải cùng một nguồn tiền; nếu không, dừng kiểm thử này.</p><label>Mã nguồn thử nghiệm (không nhập số tài khoản)<input id="source" value="private-test-source"></label><div id="review"></div><h2>Kết quả chống trùng</h2><pre id="summary"></pre><button id="refresh">Tính lại</button><button id="export">Xuất báo cáo tổng hợp</button><p>File HTML chứa ảnh ngân hàng riêng tư. Không gửi hoặc đưa lên Cloud. Chỉ gửi review-summary.json nếu muốn chia sẻ kết quả.</p><script>'+script+'</script></body></html>';
}
module.exports={renderReview};
