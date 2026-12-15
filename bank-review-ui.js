"use strict";
// P5 candidate: reviewed list; explicit individual add through existing atomic ledger save.
(function(){
 const $=id=>document.getElementById(id),panel=$("bankReview"),list=$("bankRows"),status=$("bankStatus"),filter=$("bankFilter"),draft=$("bankDraft");
 let groups=[],plan=null,catalog=[],queue=null,decisions=new Map(),saved=new Map(),generation=0,saving=false,importing=false;
 const el=(tag,text,cls)=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n;};
 const btn=(text,fn)=>{const b=el("button",text,"small");b.type="button";b.addEventListener("click",fn);return b;};
 const fmt=n=>new Intl.NumberFormat("vi-VN").format(n)+" đ",signed=r=>(r.direction==="out"?"−":"+")+fmt(r.amount);
 const savedExact=r=>r.candidates.some(c=>c.id===saved.get(r.key)&&c.deltaAmount===0&&c.deltaMs===0);
 const stateLabel=r=>saved.has(r.key)?(savedExact(r)?"Đã lưu từ ảnh":"Đã lưu trước đây — giao dịch trong sổ đã thay đổi"):decisions.has(r.key)?"Đã xác nhận có trong sổ":r.status==="NOT_FOUND"?"Chưa tìm thấy":r.status==="EXACT_FIELDS_REVIEW"?"Khớp 4 trường — cần xác nhận":"Có thể trùng";
 const reason={EXACT_FIELDS:"Khớp 4 trường",NEAR_TIME:"Gần giờ",SAME_AMOUNT_NEAR_DAY:"Cùng tiền, gần ngày",NEAR_AMOUNT_NEAR_DAY:"Gần số tiền và ngày"};
 function clearDraft(){draft.replaceChildren();draft.hidden=true;}
 const marked=r=>saved.has(r.key)||decisions.has(r.key);
 function openDraft(r){
  if(saving||importing||marked(r))return;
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
    const result=await window.MoneyBankStore.save({batchId:queue?.batchId,group:{key:r.key,amount:r.amount,direction:r.direction,when:{...r.when}},reviewedCandidates:r.candidates,separate:separate?.checked===true,categoryKey:cat.value,categoryName:cat.selectedOptions[0].textContent,payment:pay.value,note:note.value});
    if(!result){message.textContent="Chưa lưu. Kiểm tra thông báo lỗi; đọc lại sổ nếu dữ liệu thay đổi.";return;}
    saving=false;await compare();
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
   if(saved.has(r.key)&&!savedExact(r))card.append(el("p","Kiểm tra lịch sử: khoản đã thêm bị sửa hoặc xóa. Không tự mở lại nút Thêm.","negative"));
   if(r.sharedCandidate)card.append(el("p","Ứng viên cũng khớp với dòng khác; kiểm tra riêng.","negative"));
   for(const c of r.candidates){
    const d=el("div","","setting");
    d.append(el("p",fmt(c.amount)+" · "+new Date(c.date).toLocaleString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh"})),el("p",c.category+" · "+c.payment+" · "+reason[c.reason],"muted"));
    if(c.note)d.append(el("p",c.note));
    const chosen=decisions.get(r.key)===c.id;
    const b=btn(chosen?"Bỏ xác nhận":"Đúng giao dịch đã ghi",()=>{
     if(saving||importing||saved.has(r.key))return;
     if(chosen)decisions.delete(r.key);
     else{if([...decisions,...saved].some(([key,id])=>key!==r.key&&id===c.id)){status.textContent="Giao dịch này đã được dùng cho dòng khác.";return;}decisions.set(r.key,c.id);}
     clearDraft();render();
    });b.disabled=saved.has(r.key)||isMarked&&!chosen;d.append(b);card.append(d);
   }
   if(!isMarked)card.append(btn("Thêm",()=>openDraft(r)));
   list.append(card);
  }
  $("bankClear").disabled=!queue||saving||importing;
  status.textContent=plan.rows.length+" giao dịch từ ảnh · "+plan.ledgerCount+" giao dịch trong sổ · "+decisions.size+" xác nhận đã có · "+saved.size+" đã lưu từ ảnh · "+plan.rows.filter(r=>!marked(r)&&r.status==="NOT_FOUND").length+" chưa tìm thấy";
 }
 async function compare(){
  if(saving||importing)return;
  const token=++generation;plan=null;decisions.clear();clearDraft();list.replaceChildren();$("bankClear").disabled=true;status.textContent="Đang đọc sổ thu chi…";
  try{
   if(!window.MoneySyncStore?.ready())throw Error("Sổ thu chi chưa sẵn sàng.");
   const snap=await window.MoneyBankStore.snapshot();
   const next=snap.queue?.groups||[],result=MoneyBankReconcile.reconcileCash(next,snap.state,MoneyCore);
   if(token!==generation)return;
   queue=snap.queue;groups=next;catalog=snap.catalog;plan=result;saved=new Map((queue?.saved||[]).map(s=>[s.key,s.rowId]));render();
  }catch(e){if(token===generation)status.textContent="Không đối chiếu được: "+e.message;}
 }
 async function editQueue(groupsNext){
  const snap=await window.MoneyBankStore.snapshot(),current=snap.queue;
  if(groupsNext!==null&&current&&JSON.stringify(current.groups)===JSON.stringify(groupsNext))return true;
  if(current&&!window.confirm(groupsNext===null?"Xóa danh sách chờ trên thiết bị này? Không xóa giao dịch trong sổ.":"Thay danh sách chờ hiện tại? Các khoản chưa thêm trong danh sách cũ sẽ không còn hiển thị. Sổ thu chi không thay đổi."))return false;
  await window.MoneyBankStore.replaceQueue(current,groupsNext);return true;
 }
 $("bankImport").addEventListener("change",async e=>{
  const file=e.target.files[0];e.target.value="";if(!file||saving||importing)return;
  ++generation;importing=true;clearDraft();$("bankImport").disabled=true;$("bankClear").disabled=true;$("bankRefresh").disabled=true;
  let error=null;
  try{
   if(file.size>2*1024*1024)throw Error("File quá lớn.");
   const data=JSON.parse(await file.text());
   if(data?.format!=="smart-money-bank-review-v1")throw Error("Chọn JSON giao dịch đã duyệt từ ảnh.");
   const next=MoneyBankReconcile.validateGroups(data.groups,MoneyCore);
   await editQueue(next);
  }catch(e){error="Không đọc được danh sách: "+e.message;}
  finally{importing=false;$("bankImport").disabled=false;$("bankRefresh").disabled=false;await compare();if(error)status.textContent=error+" · Giữ nguyên danh sách đã lưu.";}
 });
 $("bankClear").addEventListener("click",async()=>{
  if(saving||importing)return;importing=true;$("bankClear").disabled=true;$("bankImport").disabled=true;$("bankRefresh").disabled=true;clearDraft();
  let error=null;try{await editQueue(null);}catch(e){error=e.message;}
  finally{importing=false;$("bankImport").disabled=false;$("bankRefresh").disabled=false;await compare();if(error)status.textContent=error;}
 });
 const frame=$("bankOcrFrame"),ocrPanel=$("bankOcrPanel");
 function closeOcr(){ocrPanel.hidden=true;frame.removeAttribute("src");}
 $("bankOcrOpen").addEventListener("click",()=>{
  if(saving||importing||!ocrPanel.hidden)return;
  ocrPanel.hidden=false;frame.src="./bank-ocr.html";
 });
 $("bankOcrClose").addEventListener("click",()=>{if(!importing)closeOcr();});
 window.addEventListener("message",async e=>{
  if(ocrPanel.hidden||e.origin!==location.origin||e.source!==frame.contentWindow||!["smart-money-bank-ocr-reviewed-v1","smart-money-bank-ocr-append-v2"].includes(e.data?.type)||saving||importing)return;
  importing=true;++generation;clearDraft();$("bankImport").disabled=true;$("bankRefresh").disabled=true;$("bankClear").disabled=true;
  let error=null,accepted=false;const append=e.data.type==="smart-money-bank-ocr-append-v2";let keys=[];
  try{const next=MoneyBankReconcile.validateGroups(e.data.groups,MoneyCore);keys=next.map(g=>g.key);if(append){const snap=await window.MoneyBankStore.snapshot();await window.MoneyBankStore.replaceQueue(snap.queue,next,true);accepted=true;}else accepted=await editQueue(next);}
  catch(e){error=e.message;}
  finally{importing=false;$("bankImport").disabled=false;$("bankRefresh").disabled=false;if(append){frame.contentWindow?.postMessage({type:"smart-money-bank-ocr-append-result-v2",ok:accepted,keys,error},location.origin);}else if(accepted)closeOcr();await compare();if(error)status.textContent="Không lưu được danh sách OCR: "+error;}
 });
 $("bankRefresh").addEventListener("click",()=>compare());
 filter.addEventListener("change",()=>{if(!saving&&!importing){clearDraft();render();}});
 // A changed ledger invalidates manual decisions; refresh after our own committed save.
 for(const event of ["money-local-change","money-cloud-synced"])window.addEventListener(event,()=>{if(groups.length)compare();});
 panel.addEventListener("toggle",()=>{if(panel.open&&window.MoneySyncStore?.ready())compare();});
 window.addEventListener("money-local-ready",()=>{if(panel.open)compare();});
})();
