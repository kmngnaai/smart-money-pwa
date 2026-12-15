"use strict";
// P5 candidate: reviewed list; explicit individual add through existing atomic ledger save.
(function(){
 const $=id=>document.getElementById(id),panel=$("bankReview"),list=$("bankRows"),status=$("bankStatus"),filter=$("bankFilter"),draft=$("bankDraft");
 let groups=[],plan=null,catalog=[],decisions=new Map(),saved=new Map(),generation=0,saving=false;
 const el=(tag,text,cls)=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n;};
 const btn=(text,fn)=>{const b=el("button",text,"small");b.type="button";b.addEventListener("click",fn);return b;};
 const fmt=n=>new Intl.NumberFormat("vi-VN").format(n)+" đ",signed=r=>(r.direction==="out"?"−":"+")+fmt(r.amount);
 const stateLabel=r=>saved.has(r.key)?"Đã lưu từ ảnh":decisions.has(r.key)?"Đã xác nhận có trong sổ":r.status==="NOT_FOUND"?"Chưa tìm thấy":r.status==="EXACT_FIELDS_REVIEW"?"Khớp 4 trường — cần xác nhận":"Có thể trùng";
 const reason={EXACT_FIELDS:"Khớp 4 trường",NEAR_TIME:"Gần giờ",SAME_AMOUNT_NEAR_DAY:"Cùng tiền, gần ngày",NEAR_AMOUNT_NEAR_DAY:"Gần số tiền và ngày"};
 function clearDraft(){draft.replaceChildren();draft.hidden=true;}
 const marked=r=>saved.has(r.key)||decisions.has(r.key);
 function openDraft(r){
  if(saving||marked(r))return;
  clearDraft();draft.hidden=false;
  const type=r.direction==="out"?"Chi":"Thu";
  draft.append(el("h3","Thêm giao dịch "+type),el("p",signed(r)),el("p",r.when.date+" · "+r.when.time),el("p","Chưa ghi thu chi. Chọn danh mục và phương thức thanh toán, rồi lưu từng khoản.","hint"));
  if(r.when.time.length===5)draft.append(el("p","Ảnh chỉ có giờ và phút; lưu giây = 00.","hint"));
  const select=(id,label,options)=>{const l=el("label",label),s=document.createElement("select");l.htmlFor=id;s.id=id;const blank=el("option","Chọn…");blank.value="";s.append(blank);for(const [value,name] of options){const o=el("option",name);o.value=value;s.append(o);}draft.append(l,s);return s;};
  const cat=select("bankCategory","Danh mục",[...MoneyCore.cats[type].map(x=>["builtin:"+x,x]),...catalog.filter(c=>c.type===type&&!c.archived).map(c=>[c.id,c.name])]);
  const pay=select("bankPayment","Phương thức thanh toán",MoneyCore.pays.map(x=>[x,x]));
  const label=el("label","Ghi chú (không bắt buộc)"),note=document.createElement("input");note.id="bankNote";note.maxLength=500;label.htmlFor=note.id;draft.append(label,note);
  let separate=null;
  if(r.candidates.length){const l=el("label","Tôi đã đối chiếu: đây là khoản khác, không phải giao dịch đã ghi."),c=document.createElement("input");c.type="checkbox";c.id="bankSeparate";l.htmlFor=c.id;l.prepend(c);draft.append(l);separate=c;}
  const message=el("p","","hint");message.setAttribute("role","status");draft.append(message);
  const save=btn("Lưu giao dịch này",async()=>{
   if(saving||!cat.value||!pay.value||separate&&!separate.checked||marked(r))return;
   saving=true;save.disabled=true;close.disabled=true;$("bankImport").disabled=true;$("bankRefresh").disabled=true;filter.disabled=true;cat.disabled=true;pay.disabled=true;note.disabled=true;if(separate)separate.disabled=true;
   try{
    const result=await window.MoneyBankStore.save({group:{key:r.key,amount:r.amount,direction:r.direction,when:{...r.when}},reviewedCandidates:r.candidates,separate:separate?.checked===true,categoryKey:cat.value,categoryName:cat.selectedOptions[0].textContent,payment:pay.value,note:note.value});
    if(!result){message.textContent="Chưa lưu. Kiểm tra thông báo lỗi; đọc lại sổ nếu dữ liệu thay đổi.";return;}
    saved.set(r.key,result.id);saving=false;await compare();
   }catch(e){message.textContent=e.message;}
   finally{saving=false;$("bankImport").disabled=false;$("bankRefresh").disabled=false;filter.disabled=false;cat.disabled=false;pay.disabled=false;note.disabled=false;if(separate)separate.disabled=false;close.disabled=false;enable();}
  });
  const close=btn("Đóng",()=>{if(!saving)clearDraft();});
  function enable(){save.disabled=saving||!cat.value||!pay.value||!!(separate&&!separate.checked);}
  for(const x of [cat,pay,...(separate?[separate]:[])])x.addEventListener("change",enable);
  draft.append(save,close);enable();
 }
 function render(){
  list.replaceChildren();if(!plan)return;
  for(const r of plan.rows){
   const isMarked=marked(r),mode=filter.value;
   if(mode==="missing"&&(isMarked||r.status!=="NOT_FOUND")||mode==="possible"&&(isMarked||r.status==="NOT_FOUND")||mode==="existing"&&!isMarked)continue;
   const card=el("article","","record");card.dataset.bankKey=r.key;card.dataset.bankStatus=saved.has(r.key)?"SAVED":isMarked?"EXISTING":r.status;
   card.append(el("strong",signed(r),r.direction==="out"?"negative":"positive"),el("p",r.when.date+" · "+r.when.time),el("p",stateLabel(r),"muted"));
   if(r.sharedCandidate)card.append(el("p","Ứng viên cũng khớp với dòng khác; kiểm tra riêng.","negative"));
   for(const c of r.candidates){
    const d=el("div","","setting");
    d.append(el("p",fmt(c.amount)+" · "+new Date(c.date).toLocaleString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh"})),el("p",c.category+" · "+c.payment+" · "+reason[c.reason],"muted"));
    if(c.note)d.append(el("p",c.note));
    const chosen=decisions.get(r.key)===c.id;
    const b=btn(chosen?"Bỏ xác nhận":"Đúng giao dịch đã ghi",()=>{
     if(saving||saved.has(r.key))return;
     if(chosen)decisions.delete(r.key);
     else{if([...decisions].some(([key,id])=>key!==r.key&&id===c.id)){status.textContent="Giao dịch này đã được dùng cho dòng khác.";return;}decisions.set(r.key,c.id);}
     clearDraft();render();
    });b.disabled=saved.has(r.key)||isMarked&&!chosen;d.append(b);card.append(d);
   }
   if(!isMarked)card.append(btn("Thêm",()=>openDraft(r)));
   list.append(card);
  }
  status.textContent=plan.rows.length+" giao dịch từ ảnh · "+plan.ledgerCount+" giao dịch trong sổ · "+decisions.size+" xác nhận đã có · "+saved.size+" đã lưu từ ảnh · "+plan.rows.filter(r=>!marked(r)&&r.status==="NOT_FOUND").length+" chưa tìm thấy";
 }
 async function compare(next=groups){
  if(saving)return;
  const token=++generation;plan=null;decisions.clear();clearDraft();list.replaceChildren();status.textContent="Đang đọc sổ thu chi…";
  try{
   if(!window.MoneySyncStore?.ready())throw Error("Sổ thu chi chưa sẵn sàng.");
   const snap=await window.MoneyBankStore.snapshot();
   const result=MoneyBankReconcile.reconcileCash(next,snap.state,MoneyCore);
   if(token!==generation)return;
   groups=next;catalog=snap.catalog;plan=result;
   // Saved markers are session-only and survive refresh only while the exact row still exists.
   for(const [k,id] of saved){const r=plan.rows.find(x=>x.key===k),c=r?.candidates.find(x=>x.id===id);if(!c||c.deltaAmount!==0||c.deltaMs!==0)saved.delete(k);}
   render();
  }catch(e){if(token===generation){groups=[];status.textContent="Không đối chiếu được: "+e.message;}}
 }
 $("bankImport").addEventListener("change",async e=>{
  const file=e.target.files[0];e.target.value="";if(!file||saving)return;
  ++generation;groups=[];plan=null;decisions.clear();saved.clear();clearDraft();list.replaceChildren();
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
 filter.addEventListener("change",()=>{if(!saving){clearDraft();render();}});
 // A changed ledger invalidates manual decisions; refresh after our own committed save.
 for(const event of ["money-local-change","money-cloud-synced"])window.addEventListener(event,()=>{if(groups.length)compare();});
 panel.addEventListener("toggle",()=>{if(panel.open&&groups.length)compare();});
})();
