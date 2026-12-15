"use strict";
// P4b candidate: reviewed list + live read-only ledger comparison. No save path.
(function(){
 const $=id=>document.getElementById(id),panel=$("bankReview"),list=$("bankRows"),status=$("bankStatus"),filter=$("bankFilter"),draft=$("bankDraft");
 let groups=[],plan=null,decisions=new Map(),generation=0;
 const el=(tag,text,cls)=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n;};
 const btn=(text,fn)=>{const b=el("button",text,"small");b.type="button";b.addEventListener("click",fn);return b;};
 const fmt=n=>new Intl.NumberFormat("vi-VN").format(n)+" đ",signed=r=>(r.direction==="out"?"−":"+")+fmt(r.amount);
 const stateLabel=r=>decisions.has(r.key)?"Đã xác nhận có trong sổ":r.status==="NOT_FOUND"?"Chưa tìm thấy":r.status==="EXACT_FIELDS_REVIEW"?"Khớp 4 trường — cần xác nhận":"Có thể trùng";
 const reason={EXACT_FIELDS:"Khớp 4 trường",NEAR_TIME:"Gần giờ",SAME_AMOUNT_NEAR_DAY:"Cùng tiền, gần ngày",NEAR_AMOUNT_NEAR_DAY:"Gần số tiền và ngày"};
 function clearDraft(){draft.replaceChildren();draft.hidden=true;}
 function render(){
  list.replaceChildren();if(!plan)return;
  for(const r of plan.rows){
   const marked=decisions.has(r.key),mode=filter.value;
   if(mode==="missing"&&(marked||r.status!=="NOT_FOUND")||mode==="possible"&&(marked||r.status==="NOT_FOUND")||mode==="existing"&&!marked)continue;
   const card=el("article","","record");card.dataset.bankKey=r.key;card.dataset.bankStatus=marked?"EXISTING":r.status;
   card.append(el("strong",signed(r),r.direction==="out"?"negative":"positive"),el("p",r.when.date+" · "+r.when.time),el("p",stateLabel(r),"muted"));
   if(r.sharedCandidate)card.append(el("p","Ứng viên cũng khớp với dòng khác; kiểm tra riêng.","negative"));
   for(const c of r.candidates){
    const d=el("div","","setting");
    d.append(el("p",fmt(c.amount)+" · "+new Date(c.date).toLocaleString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh"})),el("p",c.category+" · "+c.payment+" · "+reason[c.reason],"muted"));
    if(c.note)d.append(el("p",c.note));
    const chosen=decisions.get(r.key)===c.id;
    const b=btn(chosen?"Bỏ xác nhận":"Đúng giao dịch đã ghi",()=>{
     if(chosen)decisions.delete(r.key);
     else{if([...decisions].some(([key,id])=>key!==r.key&&id===c.id)){status.textContent="Giao dịch này đã được dùng cho dòng khác.";return;}decisions.set(r.key,c.id);}
     clearDraft();render();
    });b.disabled=marked&&!chosen;d.append(b);card.append(d);
   }
   if(!marked)card.append(btn("Chuẩn bị thêm",()=>{
    clearDraft();draft.hidden=false;draft.append(el("h3","Giao dịch chuẩn bị thêm"),el("p",signed(r)),el("p",r.when.date+" · "+r.when.time),el("p",r.candidates.length?"Có ứng viên trong sổ. Kiểm tra trước khi thêm.":"Chưa tìm thấy theo quy tắc đối chiếu."),el("p","Chưa ghi thu chi. Bước lưu và kiểm tra lại sổ tại thời điểm lưu sẽ được tích hợp riêng.","hint"),btn("Đóng",clearDraft));
   }));
   list.append(card);
  }
  status.textContent=plan.rows.length+" giao dịch từ ảnh · "+plan.ledgerCount+" giao dịch trong sổ · "+decisions.size+" xác nhận đã có · "+plan.rows.filter(r=>!decisions.has(r.key)&&r.status==="NOT_FOUND").length+" chưa tìm thấy";
 }
 async function compare(next=groups){
  const token=++generation;plan=null;decisions.clear();clearDraft();list.replaceChildren();status.textContent="Đang đọc sổ thu chi…";
  try{
   if(!window.MoneySyncStore?.ready())throw Error("Sổ thu chi chưa sẵn sàng.");
   const snap=await window.MoneySyncStore.snapshot();
   const result=MoneyBankReconcile.reconcileCash(next,snap.state,MoneyCore);
   if(token!==generation)return;
   groups=next;plan=result;render();
  }catch(e){if(token===generation){groups=[];status.textContent="Không đối chiếu được: "+e.message;}}
 }
 $("bankImport").addEventListener("change",async e=>{
  const file=e.target.files[0];e.target.value="";if(!file)return;
  ++generation;groups=[];plan=null;decisions.clear();clearDraft();list.replaceChildren();
  const token=generation;
  try{
   if(file.size>2*1024*1024)throw Error("File quá lớn.");
   const data=JSON.parse(await file.text());
   if(token!==generation)return;
   if(data?.format!=="smart-money-bank-review-v1"||!Array.isArray(data.groups)||!data.groups.length||data.groups.length>1000)throw Error("Chọn JSON giao dịch đã duyệt từ ảnh.");
   // Only the four reviewed fields and local group keys are accepted.
   const next=data.groups.map(g=>({key:g.key,amount:g.amount,direction:g.direction,when:{date:g.when?.date,time:g.when?.time}}));
   await compare(next);
  }catch(e){if(token===generation)status.textContent="Không đọc được danh sách: "+e.message;}
 });
 $("bankRefresh").addEventListener("click",()=>{if(groups.length)compare();});
 filter.addEventListener("change",()=>{clearDraft();render();});
 // A changed ledger invalidates any prior decisions. No automatic save.
 for(const event of ["money-local-change","money-cloud-synced"])window.addEventListener(event,()=>{if(groups.length)compare();});
 panel.addEventListener("toggle",()=>{if(panel.open&&groups.length)compare();});
})();
