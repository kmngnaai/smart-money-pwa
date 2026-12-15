"use strict";
(function app(){
 const C=MoneyCore,$=id=>document.getElementById(id),fmt=n=>new Intl.NumberFormat("vi-VN").format(n)+" đ";
 const K=MoneyCategories;
 let db,state,type="Chi",category,payment,edit=null,busy=false,noticeTimer,ready=false,cloudRefresh=false,pendingQuick=null;
 let catalog=[],links=[],categoryPrefs={},customId=null,editLink=null,categoryConfirmed=true;
 const req=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
 function openDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open("smart-money-pwa-v1",1);r.onupgradeneeded=()=>{r.result.createObjectStore("app");};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error("Hãy đóng các cửa sổ Thu Chi khác."));});}
 function read(){return new Promise((resolve,reject)=>{
  const t=db.transaction("app"),o=t.objectStore("app"),a=o.get("state"),b=o.get(K.key),c=o.get(K.linkKey),d=o.get(K.prefKey);
  t.oncomplete=()=>{try{const next=C.validate(a.result??C.initial()),cats=K.validate(b.result??[]),ls=K.validateLinks(c.result??[]),prefs=K.validatePrefs(d.result??{});catalog=cats;links=ls;categoryPrefs=prefs;resolve(next);}catch(e){reject(e);}};
  t.onabort=()=>reject(t.error||Error("Không đọc được kho."));
 });}
 const linkFor=r=>links.find(x=>x.rowId===r.id)??null;
 const classification=r=>K.resolve(r,linkFor(r),catalog);
 const labelFor=r=>{const x=classification(r);return x.name+(x.status==="review"?" · Cần kiểm tra danh mục":"");};
 let templates=[],templateBusy=false;
 function templateStore(op){return new Promise((resolve,reject)=>{
  const T=MoneyTemplates,t=db.transaction("app",op?"readwrite":"readonly"),o=t.objectStore("app"),r=o.get(T.key),s=o.get(T.customKey),c=o.get(K.key);let next,err;
  t.oncomplete=()=>resolve(next);t.onabort=()=>reject(err||t.error||Error("Không đọc/lưu được mẫu."));t.onerror=()=>{};
  c.onsuccess=()=>{try{
   let ordinary=T.validate(r.result??[]),custom=T.validateCustom(s.result??[]);
   if(op){
    const isCustom=!!(op.row?.customId||op.expected?.customId);
    if(op.row&&op.kind!=="merge"&&(isCustom?ordinary:custom).some(x=>x.name.normalize("NFC").toLocaleLowerCase("vi")===op.row.name.normalize("NFC").toLocaleLowerCase("vi")))throw Error("Trùng tên mẫu giao dịch.");
    if(isCustom){custom=T.applyCustom(custom,op,K.validate(c.result??[]));o.put(custom,T.customKey);}
    else{ordinary=T.apply(ordinary,op);o.put(ordinary,T.key);}
   }
   next=[...ordinary,...custom];
  }catch(e){err=e;t.abort();}};
 });}
 const templateMetaKey="entry-templates-cloud-meta-v1",templateBackupKey="entry-templates-cloud-first-backup-v1";
 function templateSnapshot(){return new Promise((resolve,reject)=>{
  const t=db.transaction("app"),o=t.objectStore("app"),a=o.get(MoneyTemplates.key),b=o.get(templateMetaKey),c=o.get("cloud-meta");
  t.oncomplete=()=>{try{resolve({rows:MoneyTemplates.validate(a.result??[]),meta:b.result??null,ledgerUid:c.result?.uid??null});}catch(e){reject(e);}};
  t.onabort=()=>reject(t.error||Error("Không đọc được kho mẫu."));
 });}
 function templateSyncTransaction(snap,uid,fn){return new Promise((resolve,reject)=>{
  const t=db.transaction("app","readwrite"),o=t.objectStore("app"),a=o.get(MoneyTemplates.key),b=o.get(templateMetaKey),c=o.get("cloud-meta"),d=o.get(templateBackupKey);let result,err;
  t.oncomplete=()=>resolve(result);t.onabort=()=>reject(err||t.error||Error("Không lưu được đồng bộ mẫu."));t.onerror=()=>{};
  d.onsuccess=()=>{try{if(c.result?.uid!==uid||JSON.stringify(b.result??null)!==JSON.stringify(snap.meta))throw Error("Phiên đồng bộ mẫu đã thay đổi.");
   result=fn(o,MoneyTemplates.validate(a.result??[]),d.result);
  }catch(e){err=e;t.abort();}};
 });}
 function templateSyncBackup(snap,uid){return templateSyncTransaction(snap,uid,(o,rows,saved)=>{
  if(!MoneyTemplateSync.same(rows,snap.rows))throw Error("Mẫu đã thay đổi; xác nhận lại.");
  if(saved&&saved.uid!==uid)throw Error("Bản sao mẫu thuộc tài khoản khác.");
  if(!saved)o.put({uid,rows,createdAt:new Date().toISOString()},templateBackupKey);
 });}
 async function templateSyncCommit(snap,meta,merge){
  const rows=await templateSyncTransaction(snap,meta.uid,(o,current)=>{
   const next=merge(snap.rows,current,meta.base);
   if(!MoneyTemplateSync.same(next,current))o.put(next,MoneyTemplates.key);
   o.put(meta,templateMetaKey);return next;
  });
  if($("templatePanel").open)await refreshTemplates();return rows;
 }
 window.MoneyTemplateStore={snapshot:templateSnapshot,backup:templateSyncBackup,commit:templateSyncCommit};
 const categoryMetaKey="custom-category-cloud-meta-v1",categoryBackupKey="custom-category-cloud-first-backup-v1";
 const categoryKeys={catalog:K.key,links:K.linkKey,customTemplates:MoneyTemplates.customKey};
 function categoryCloudTransaction(snap=null,uid=null,fn=null){return new Promise((resolve,reject)=>{
  const t=db.transaction("app",fn?"readwrite":"readonly"),o=t.objectStore("app"),a=Object.fromEntries(Object.entries(categoryKeys).map(([k,v])=>[k,o.get(v)])),b=o.get(categoryMetaKey),c=o.get("cloud-meta"),d=o.get(categoryBackupKey);let result,err;
  t.oncomplete=()=>resolve(result);t.onabort=()=>reject(err||t.error||Error("Không đọc/lưu được danh mục Cloud."));t.onerror=()=>{};
  d.onsuccess=()=>{try{
   const data=MoneyCategorySync.canonical(Object.fromEntries(Object.entries(a).map(([k,r])=>[k,r.result??[]]))),meta=b.result??null,ledgerUid=c.result?.uid??null;
   if(!fn){result={data,meta,ledgerUid};return;}
   if(ledgerUid!==uid||JSON.stringify(meta)!==JSON.stringify(snap.meta))throw Error("Phiên đồng bộ danh mục đã thay đổi.");
   result=fn(o,data,d.result);
  }catch(e){err=e;t.abort();}};
 });}
 window.MoneyCategoryStore={
  snapshot:()=>categoryCloudTransaction(),
  backup:(snap,uid)=>categoryCloudTransaction(snap,uid,(o,data,saved)=>{
   if(!MoneyCategorySync.same(data,snap.data))throw Error("Danh mục đã thay đổi; xác nhận lại.");
   if(saved&&saved.uid!==uid)throw Error("Bản sao danh mục thuộc tài khoản khác.");
   if(!saved)o.put({uid,data,createdAt:new Date().toISOString()},categoryBackupKey);
  }),
  commit:async(snap,meta,merge)=>{
   const next=await categoryCloudTransaction(snap,meta.uid,(o,data)=>{
    const result=merge(snap.data,data,meta.base);
    for(const [k,v] of Object.entries(categoryKeys))if(JSON.stringify(result[k])!==JSON.stringify(data[k]))o.put(result[k],v);
    o.put(meta,categoryMetaKey);return result;
   });
   await refreshCloudView();if($("templatePanel").open)await refreshTemplates();return next;
  }
 };
 const templateOptionId=r=>(r.customId?"custom:":"legacy:")+r.id;
 function selectedTemplate(){return templates.find(r=>templateOptionId(r)===$("templateSelect").value);}
 function templateButtons(){const selected=!!selectedTemplate();for(const id of ["templateLoad","templateUpdate","templateDelete"])$(id).disabled=templateBusy||!selected;$("templateAdd").disabled=templateBusy;$("templateSelect").disabled=templateBusy;$("templateBackup").disabled=templateBusy;$("templateRestore").disabled=templateBusy;}
 function renderTemplates(id="",preserveName=false){
  const select=$("templateSelect");select.replaceChildren(new Option("Chọn mẫu…",""),...templates.map(r=>new Option(r.name+" · "+r.type+" · "+fmt(r.amount)+(r.customId?" · "+(MoneyTemplates.customCategory(r,catalog)?.name||"Danh mục cần kiểm tra")+" (tùy chỉnh)":""),templateOptionId(r))));select.value=id;
  if(!preserveName)$("templateName").value=selectedTemplate()?.name||"";templateButtons();
 }
 async function refreshTemplates(){if(templateBusy)return;templateBusy=true;templateButtons();try{const id=$("templateSelect").value;templates=await templateStore();renderTemplates(id,true);}catch(e){reportError(e);}finally{templateBusy=false;templateButtons();}}
 async function mutateTemplate(kind){
  if(busy||templateBusy)return;const selected=selectedTemplate();if(kind!=="add"&&!selected)return;
  try{
   let op;
   if(kind==="delete"){if(!confirm("Xóa mẫu "+selected.name+"? Không xóa giao dịch."))return;op={kind,expected:selected};}
   else{
    const amount=C.money($("amount").value),name=$("templateName").value.trim();
    if(!categoryConfirmed)throw Error("Chọn lại danh mục trước khi lưu mẫu.");
    if(kind==="update"&&!!selected.customId!==!!customId)throw Error("Đổi giữa mẫu thường và mẫu tùy chỉnh: hãy lưu mẫu mới.");
    if(!name||!amount)throw Error("Nhập tên mẫu và số tiền hợp lệ trước khi lưu mẫu.");
    const row={id:kind==="add"?crypto.randomUUID():selected.id,name,type,amount,category,payment,note:$("note").value.trim(),...(customId?{customId}:{})};
    if(kind==="update"&&!confirm("Cập nhật mẫu "+selected.name+" bằng nội dung đang nhập?"))return;
    op={kind,row,expected:selected};
   }
   templateBusy=true;templateButtons();templates=await templateStore(op);renderTemplates(op.row?templateOptionId(op.row):"");toast(kind==="delete"?"Đã xóa mẫu":"Đã lưu mẫu (chưa ghi giao dịch)");window.dispatchEvent(new Event(op.row?.customId||op.expected?.customId?"money-category-change":"money-template-change"));
  }catch(e){reportError(e);}finally{templateBusy=false;templateButtons();}
 }
 function loadTemplate(){
  if(busy||templateBusy)return;const r=selectedTemplate();if(!r)return;
  if(r.customId&&!MoneyTemplates.customCategory(r,catalog)){toast("Danh mục mẫu đã ẩn hoặc không còn hợp lệ; hãy sửa mẫu.",true);return;}
  if((edit||$("amount").value||$("note").value)&&!confirm("Thay nội dung đang nhập bằng mẫu "+r.name+"?"))return;
  const mode=edit?"today":$("entryDateMode").value,d=$("entryDate").value;
  reset(r.type);setEntryDate(mode,d);category=r.category;customId=r.customId??null;categoryConfirmed=true;payment=r.payment;$("amount").value=String(r.amount);$("note").value=r.note;renderChoices();preview();$("templatePanel").open=false;
 }
 function change(op){return new Promise((resolve,reject)=>{
  const t=db.transaction("app","readwrite"),o=t.objectStore("app"),a=o.get("state"),b=o.get(K.key),c=o.get(K.linkKey),d=o.get(K.prefKey),q=op.kind==="bank-add"?o.get(MoneyBankReconcile.queueKey):null;let result,cats,prefs,err;
  t.oncomplete=()=>{catalog=cats;links=result.links;categoryPrefs=prefs;resolve(result.state);};t.onabort=()=>reject(err||t.error||Error("Không lưu được."));t.onerror=()=>{};
  (q||d).onsuccess=()=>{try{cats=K.validate(b.result??[]);const current=a.result??C.initial(),actual=op.kind==="bank-add"?MoneyBankReconcile.prepareBankSave(op.request,current,cats,C,K):op;const nextQueue=q?MoneyBankReconcile.markQueueSaved(q.result,op.request,actual.row.id,C):null;result=K.applyAssignment(current,c.result??[],cats,actual);prefs=K.nextPrefs(d.result??{},actual);if(nextQueue)o.put(nextQueue,MoneyBankReconcile.queueKey);o.put(result.state,"state");if(JSON.stringify(result.links)!==JSON.stringify(c.result??[]))o.put(result.links,K.linkKey);if(JSON.stringify(prefs)!==JSON.stringify(d.result??{}))o.put(prefs,K.prefKey);}catch(e){err=e;t.abort();}};
 });}
 function toast(s,error=false){clearTimeout(noticeTimer);$("toast").textContent=s;$("toast").classList.toggle("error",error);$("toast").hidden=false;if(!error)noticeTimer=setTimeout(()=>$("toast").hidden=true,2200);}
 function reportError(e){toast(e?.message||"Có lỗi xảy ra.",true);}
 function button(text,fn,cls=""){const b=document.createElement("button");b.type="button";b.textContent=text;b.className=cls;b.addEventListener("click",fn);return b;}
 function choices(el,values,selected,choose){el.replaceChildren(...values.map(v=>{const b=button(v,()=>{choose(v);renderChoices();},"chip"+(v===selected?" selected":""));b.setAttribute("aria-pressed",String(v===selected));return b;}));}
 function renderSuggestion(){
  const b=$("categorySuggestion");const s=!edit&&state?K.suggest(state,catalog,links,type,$("note").value):null;
  const same=s&&categoryConfirmed&&(s.customId?customId===s.customId:!customId&&category===s.name);
  b.hidden=!s||same;b.textContent=s?"Gợi ý: "+s.name+" · "+s.count+" giao dịch tương tự":"";
 }
 function renderChoices(){
  if(customId){const c=catalog.find(x=>x.id===customId&&x.type===type);if(!c||(c.archived&&!(edit&&editLink?.categoryId===c.id))){customId=null;categoryConfirmed=false;}}
  const el=$("categories");choices(el,C.cats[type],customId||!categoryConfirmed?null:category,v=>{category=v;customId=null;categoryConfirmed=true;preview();});
  for(const c of catalog.filter(x=>x.type===type&&(!x.archived||x.id===customId))){
   const b=button(c.name+(c.archived?" (đã ẩn)":""),()=>{if(busy)return;customId=c.id;category=K.fallback(type);categoryConfirmed=true;renderChoices();preview();},"chip category-color-"+K.colors.indexOf(c.color)+(customId===c.id?" selected":""));
   b.dataset.customCategoryId=c.id;b.setAttribute("aria-pressed",String(customId===c.id));b.disabled=c.archived&&customId!==c.id;el.append(b);
  }
  $("categoryReview").hidden=categoryConfirmed;renderSuggestion();
  choices($("payments"),C.pays,payment,v=>payment=v);for(const b of document.querySelectorAll("[data-type]")){b.classList.toggle("selected",b.dataset.type===type);b.setAttribute("aria-pressed",String(b.dataset.type===type));}
 }
 function setEntryDate(mode="today",value=""){
  const today=MoneyExtra.day(new Date()),original=edit?MoneyExtra.day(new Date(edit.date)):"";
  $("entryDateMode").value=mode;$("entryDate").max=original>today?original:today;
  $("entryDate").value=value||today;$("entryDateField").hidden=mode!=="custom";$("entryDate").disabled=mode!=="custom";
 }
 function entryTimestamp(){return MoneyExtra.entryDate($("entryDateMode").value,$("entryDate").value,edit?.date);}
 function reset(t=type){type=t;edit=null;editLink=null;customId=null;categoryConfirmed=true;setEntryDate();({category,payment}=state.prefs[t]);customId=K.preferred(state,catalog,links,categoryPrefs,t);$("amount").value="";$("note").value="";$("formTitle").textContent="Ghi giao dịch";$("save").textContent="Lưu giao dịch";$("cancelEdit").hidden=true;renderChoices();preview();}
 function preview(){const n=C.money($("amount").value);$("preview").textContent=n?fmt(n):"0 đ";let validDate=true;try{entryTimestamp();}catch(e){validDate=false;}$("save").disabled=!ready||busy||!!pendingQuick||!n||!validDate||!categoryConfirmed;}
 function tab(name){for(const p of document.querySelectorAll("[data-page]"))p.hidden=p.dataset.page!==name;for(const b of document.querySelectorAll("[data-tab]")){b.classList.toggle("active",b.dataset.tab===name);b.setAttribute("aria-current",b.dataset.tab===name?"page":"false");}if(name==="report")report();if(name==="history")history();window.scrollTo(0,0);}
 function rowText(tag,txt,cls){const x=document.createElement(tag);x.textContent=txt;if(cls)x.className=cls;return x;}
 function report(){MoneyReport.render(state.rows,K.classifier(catalog,links));}
 function history(){const list=$("records");list.replaceChildren();const q=$("search").value.trim().toLocaleLowerCase("vi");const rows=state.rows.slice().sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)).filter(r=>!q||[labelFor(r),r.payment,r.note,r.type,String(r.amount)].join(" ").toLocaleLowerCase("vi").includes(q));for(const r of rows){const item=document.createElement("article");item.className="record";const line=document.createElement("div");line.className="between";line.append(rowText("strong",labelFor(r)),rowText("strong",(r.type==="Chi"?"−":"+")+fmt(r.amount),r.type==="Chi"?"negative":"positive"));item.append(line,rowText("div",new Date(r.date).toLocaleString("vi-VN")+" · "+r.payment,"muted"));if(r.note)item.append(rowText("p",r.note));const actions=document.createElement("div");actions.className="record-actions";actions.append(button("Sửa",()=>{if(busy)return;type=r.type;edit=r;editLink=linkFor(r);const resolved=classification(r);customId=resolved.status==="custom"?resolved.id:null;categoryConfirmed=resolved.status!=="review";setEntryDate("custom",MoneyExtra.day(new Date(r.date)));category=r.category;payment=r.payment;$("amount").value=r.amount;$("note").value=r.note;$("formTitle").textContent="Sửa giao dịch";$("save").textContent="Lưu thay đổi";$("cancelEdit").hidden=false;renderChoices();preview();tab("entry");},"small"),button("Xóa",async()=>{if(busy||!confirm("Xóa giao dịch "+fmt(r.amount)+"?"))return;await operate({kind:"delete",id:r.id,expected:r,expectedLink:linkFor(r)},"Đã xóa giao dịch");history();},"small danger"));item.append(actions);list.append(item);}if(!rows.length)list.append(rowText("p","Không có giao dịch.","muted"));}
 async function operate(op,msg){if(busy)return false;busy=true;preview();try{state=await change(op);toast(msg);window.dispatchEvent(new Event("money-local-change"));return true;}catch(e){reportError(e);return false;}finally{busy=false;preview();if(cloudRefresh)refreshCloudView();}}
 async function refreshCloudView(){if(busy){cloudRefresh=true;return;}cloudRefresh=false;try{state=await read();renderChoices();preview();if(!$("history").hidden)history();if(!$("report").hidden)report();}catch(e){reportError(e);}}
 function syncSnapshot(){if(!ready)throw Error("Kho cục bộ chưa sẵn sàng.");return new Promise((resolve,reject)=>{const t=db.transaction("app"),o=t.objectStore("app"),a=o.get("state"),b=o.get("cloud-meta");t.oncomplete=()=>{try{resolve({state:C.validate(a.result??C.initial()),meta:b.result??null});}catch(e){reject(e);}};t.onabort=()=>reject(t.error||Error("Không đọc được kho."));});}
 function syncCommit(snap,meta,merge){return new Promise((resolve,reject)=>{const t=db.transaction("app","readwrite"),o=t.objectStore("app"),a=o.get("state"),b=o.get("cloud-meta");let next,err;t.onabort=()=>reject(err||t.error||Error("Không lưu được đồng bộ."));t.oncomplete=()=>{refreshCloudView();resolve(next);};b.onsuccess=()=>{try{if(JSON.stringify(b.result??null)!==JSON.stringify(snap.meta))throw Error("Phiên đồng bộ khác đã cập nhật; thử lại.");const current=C.validate(a.result??C.initial());next=merge(snap.state,current,meta.base);if(!window.MoneySync.same(next,current))o.put(next,"state");if(JSON.stringify(b.result??null)!==JSON.stringify(meta))o.put(meta,"cloud-meta");}catch(e){err=e;t.abort();}};});}
 function syncBackup(snap,uid){return new Promise((resolve,reject)=>{const t=db.transaction("app","readwrite"),o=t.objectStore("app"),a=o.get("state"),b=o.get("cloud-meta"),c=o.get("cloud-first-backup");let err;t.oncomplete=()=>resolve();t.onabort=()=>reject(err||t.error||Error("Không lưu được bản sao trước đồng bộ."));c.onsuccess=()=>{try{const current=C.validate(a.result??C.initial());if(b.result||!window.MoneySync.same(current,snap.state))throw Error("Dữ liệu đã thay đổi; xem lại kế hoạch liên kết.");if(c.result===undefined)o.put({uid,createdAt:new Date().toISOString(),state:current},"cloud-first-backup");else if(c.result.uid!==uid)throw Error("Bản sao trước đồng bộ thuộc tài khoản khác.");}catch(e){err=e;t.abort();}};});}
 async function exportFirstBackup(){const t=db.transaction("app"),saved=await req(t.objectStore("app").get("cloud-first-backup"));if(!saved)throw Error("Chưa có bản sao trước đồng bộ.");exportFile("SmartMoney-before-cloud.json",JSON.stringify(C.validate(saved.state),null,2),"application/json");}
 window.MoneySyncStore={snapshot:syncSnapshot,commit:syncCommit,backup:syncBackup,ready:()=>ready};
 // Bank view reads the ledger and available categories from one snapshot.
 function bankSnapshot(){if(!ready)throw Error("Sổ thu chi chưa sẵn sàng.");return new Promise((resolve,reject)=>{const t=db.transaction("app"),o=t.objectStore("app"),a=o.get("state"),b=o.get(K.key),q=o.get(MoneyBankReconcile.queueKey);t.oncomplete=()=>{try{resolve({state:C.validate(a.result??C.initial()),catalog:K.validate(b.result??[]),queue:MoneyBankReconcile.validateQueue(q.result,C)});}catch(e){reject(e);}};t.onabort=()=>reject(t.error||Error("Không đọc được sổ."));});}
 function bankReplaceQueue(expected,groups,append=false){if(!ready||busy)throw Error("Sổ đang bận.");return new Promise((resolve,reject)=>{const t=db.transaction("app","readwrite"),o=t.objectStore("app"),q=o.get(MoneyBankReconcile.queueKey);let next,err;t.oncomplete=()=>resolve(next);t.onabort=()=>reject(err||t.error||Error("Không lưu được danh sách chờ."));q.onsuccess=()=>{try{const current=MoneyBankReconcile.validateQueue(q.result,C);if(JSON.stringify(current)!==JSON.stringify(expected))throw Error("Danh sách chờ đã thay đổi ở cửa sổ khác. Đọc lại.");if(groups===null){next=null;o.delete(MoneyBankReconcile.queueKey);return;}if(append){next=MoneyBankReconcile.appendQueue(current,groups,C,crypto.randomUUID());if(JSON.stringify(next)!==JSON.stringify(current))o.put(next,MoneyBankReconcile.queueKey);return;}const valid=MoneyBankReconcile.validateGroups(groups,C);if(current&&JSON.stringify(current.groups)===JSON.stringify(valid)){next=current;return;}next=MoneyBankReconcile.validateQueue({format:"smart-money-bank-queue-v1",batchId:crypto.randomUUID(),groups:valid,saved:[]},C);o.put(next,MoneyBankReconcile.queueKey);}catch(e){err=e;t.abort();}};});}
 window.MoneyBankStore={snapshot:bankSnapshot,replaceQueue:bankReplaceQueue,save:async request=>{if(!ready||busy||pendingQuick)return null;const id=crypto.randomUUID();const ok=await operate({kind:"bank-add",request:{...request,id}},"Đã lưu "+fmt(request.group.amount));return ok?{id}:null;}};
 const fullKeys={state:"state",catalog:K.key,links:K.linkKey,prefs:K.prefKey,templates:MoneyTemplates.key,customTemplates:MoneyTemplates.customKey};
 function fullBackupTransaction(incoming=null,expected=null){return new Promise((resolve,reject)=>{
  const t=db.transaction("app",incoming?"readwrite":"readonly"),o=t.objectStore("app"),requests=Object.fromEntries(Object.entries(fullKeys).map(([k,v])=>[k,o.get(v)]));let result,err;
  t.oncomplete=()=>resolve(result);t.onabort=()=>reject(err||t.error||Error("Không đọc/lưu được bản sao đầy đủ."));t.onerror=()=>{};
  requests.customTemplates.onsuccess=()=>{try{
   const B=window.MoneyCategoryBackup,local=B.encode(Object.fromEntries(Object.entries(requests).map(([k,r])=>[k,r.result??(k==="state"?C.initial():k==="prefs"?{}:[])])));
   if(!incoming){result=local;return;}
   if(JSON.stringify(local)!==JSON.stringify(expected))throw Error("Dữ liệu đã thay đổi; mở lại bản sao lưu.");
   result=B.merge(local,incoming).bundle;
   for(const [k,v] of Object.entries(fullKeys))if(JSON.stringify(local[k])!==JSON.stringify(result[k]))o.put(result[k],v);
  }catch(e){err=e;t.abort();}};
 });}
 function exportFile(name,text,mime){const url=URL.createObjectURL(new Blob([text],{type:mime}));const a=document.createElement("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
 async function start(){
  try{db=await openDB();state=await read();MoneyCategoryUI.mount(document,db,toast,(rows,changed)=>{catalog=rows;renderChoices();preview();if(changed)window.dispatchEvent(new Event("money-category-change"));});ready=true;$("status").textContent="Lưu trên thiết bị · V1.5.0-p6fast";MoneyReport.setPeriod("month");reset();tab("entry");
   $("entryForm").addEventListener("submit",async e=>{e.preventDefault();if(busy||pendingQuick||!categoryConfirmed)return;const amount=C.money($("amount").value);if(!amount){toast("Số tiền không hợp lệ.",true);return;}let timestamp;try{timestamp=entryTimestamp();}catch(e){reportError(e);return;}const r={id:edit?.id||crypto.randomUUID(),type,amount,category,payment,note:$("note").value.trim(),date:timestamp};if(await operate({kind:"save",row:r,edit:!!edit,expected:edit,expectedLink:editLink,customId,categoryConfirmed},"Đã lưu "+fmt(amount)))reset();});
   $("templatePanel").addEventListener("toggle",()=>{if($("templatePanel").open)refreshTemplates();});
   $("templateSelect").addEventListener("change",()=>{$("templateName").value=selectedTemplate()?.name||"";templateButtons();});
   $("templateName").addEventListener("keydown",e=>{if(e.key==="Enter")e.preventDefault();});
   $("templateLoad").addEventListener("click",loadTemplate);
   for(const [id,kind] of [["templateAdd","add"],["templateUpdate","update"],["templateDelete","delete"]])$(id).addEventListener("click",()=>mutateTemplate(kind));
   $("amount").addEventListener("input",preview);
   $("note").addEventListener("input",renderSuggestion);
   $("categorySuggestion").addEventListener("click",()=>{
    if(busy||edit)return;const s=K.suggest(state,catalog,links,type,$("note").value);if(!s){renderSuggestion();return;}
    customId=s.customId;category=customId?K.fallback(type):s.name;categoryConfirmed=true;renderChoices();preview();
   });
   $("entryDateMode").addEventListener("change",()=>{setEntryDate($("entryDateMode").value,$("entryDate").value);preview();});
   $("entryDate").addEventListener("input",preview);$("entryDate").addEventListener("change",preview);
   $("cancelEdit").addEventListener("click",()=>reset());for(const b of document.querySelectorAll("[data-type]"))b.addEventListener("click",()=>{if(!busy&&b.dataset.type!==type){if(edit&&!confirm("Bỏ thay đổi đang sửa?"))return;const a=$("amount").value,n=$("note").value,mode=edit?"today":$("entryDateMode").value,d=$("entryDate").value;reset(b.dataset.type);setEntryDate(mode,d);$("amount").value=a;$("note").value=n;renderSuggestion();preview();}});
   for(const b of document.querySelectorAll("[data-tab]"))b.addEventListener("click",()=>{if(!busy)tab(b.dataset.tab);});for(const b of document.querySelectorAll("[data-period]"))b.addEventListener("click",()=>{MoneyReport.setPeriod(b.dataset.period);report();});for(const id of ["dateFrom","dateTo"])$(id).addEventListener("change",()=>{MoneyReport.setPeriod("custom");report();});$("search").addEventListener("input",history);
   $("categoryFirstBackup").addEventListener("click",async()=>{try{const saved=await req(db.transaction("app").objectStore("app").get(categoryBackupKey));if(!saved)throw Error("Chưa có bản sao danh mục trước Cloud.");exportFile("SmartMoney-categories-before-cloud.json",JSON.stringify({format:"smart-money-category-sidecar-v1",data:MoneyCategorySync.canonical(saved.data)},null,2),"application/json");}catch(e){reportError(e);}});
   $("fullBackup").addEventListener("click",async()=>{if(busy||templateBusy)return;try{const b=await fullBackupTransaction();exportFile("SmartMoney-full-"+new Date().toISOString().slice(0,10)+".json",JSON.stringify(b,null,2),"application/json");}catch(e){reportError(e);}});
   $("fullRestore").addEventListener("change",async e=>{
    const f=e.target.files[0];e.target.value="";if(!f||busy||templateBusy)return;busy=true;templateBusy=true;preview();templateButtons();
    try{
     if(f.size>40*1024*1024)throw Error("Tệp sao lưu đầy đủ quá lớn.");
     const B=window.MoneyCategoryBackup,incoming=B.validate(JSON.parse(await f.text())),local=await fullBackupTransaction(),plan=B.merge(local,incoming);
     if(!confirm("Nhập gộp "+incoming.state.rows.length+" giao dịch, "+incoming.catalog.length+" danh mục và "+(incoming.templates.length+incoming.customTemplates.length)+" mẫu? "+plan.attached+" giao dịch hiện có sẽ nhận liên kết danh mục từ tệp. Không ghi đè nội dung khác nhau. Nếu đã bật từng phần Cloud, giao dịch, mẫu thường và dữ liệu danh mục (gồm liên kết và mẫu tùy chỉnh) có thể đồng bộ sau khi nhập."))return;
     const result=await fullBackupTransaction(incoming,local);state=result.state;catalog=result.catalog;links=result.links;categoryPrefs=result.prefs;templates=[...result.templates,...result.customTemplates];renderTemplates();reset();toast("Đã nhập gộp bản sao đầy đủ.");
     window.dispatchEvent(new Event("money-local-change"));window.dispatchEvent(new Event("money-template-change"));window.dispatchEvent(new Event("money-category-change"));
    }catch(e){reportError(e);}finally{busy=false;templateBusy=false;preview();templateButtons();if(cloudRefresh)refreshCloudView();}
   });
   $("backup").addEventListener("click",async()=>{try{state=await read();exportFile("SmartMoney-"+new Date().toISOString().slice(0,10)+".json",JSON.stringify(state,null,2),"application/json");}catch(e){reportError(e);}});
   $("templateBackup").addEventListener("click",async()=>{if(templateBusy)return;templateBusy=true;templateButtons();try{const rows=await templateStore();exportFile("SmartMoney-templates-"+new Date().toISOString().slice(0,10)+".json",JSON.stringify(MoneyTemplates.encodeBackup(rows.filter(r=>!r.customId)),null,2),"application/json");}catch(e){reportError(e);}finally{templateBusy=false;templateButtons();}});
   $("templateRestore").addEventListener("change",async e=>{const f=e.target.files[0];e.target.value="";if(!f||templateBusy)return;templateBusy=true;templateButtons();try{if(f.size>1024*1024)throw Error("Tệp mẫu quá lớn.");const rows=MoneyTemplates.decodeBackup(JSON.parse(await f.text()));if(confirm("Nhập gộp "+rows.length+" mẫu? Không ghi đè mẫu hoặc giao dịch đang có.")){const id=$("templateSelect").value;templates=await templateStore({kind:"merge",rows});renderTemplates(id,true);toast("Đã nhập gộp mẫu (không ghi đè).");window.dispatchEvent(new Event("money-template-change"));}}catch(e){reportError(e);}finally{templateBusy=false;templateButtons();}});
   $("templateFirstBackup").addEventListener("click",async()=>{try{const saved=await req(db.transaction("app").objectStore("app").get(templateBackupKey));if(!saved)throw Error("Chưa có bản sao mẫu trước đồng bộ.");exportFile("SmartMoney-templates-before-cloud.json",JSON.stringify(MoneyTemplates.encodeBackup(saved.rows),null,2),"application/json");}catch(e){reportError(e);}});
   $("cloudBackup").addEventListener("click",async()=>{try{await exportFirstBackup();}catch(e){reportError(e);}});
   $("csv").addEventListener("click",async()=>{try{state=await read();exportFile("SmartMoney.csv",K.csv(state,catalog,links),"text/csv;charset=utf-8");}catch(e){reportError(e);}});
   $("restore").addEventListener("change",async e=>{const f=e.target.files[0];e.target.value="";if(!f||busy)return;try{if(f.size>20*1024*1024)throw Error("Tệp quá lớn.");const b=C.validate(JSON.parse(await f.text()));if(confirm("Nhập gộp "+b.rows.length+" giao dịch? Không ghi đè dữ liệu đang có.")){if(await operate({kind:"merge",state:b},"Đã nhập bản sao lưu"))reset();}}catch(e){reportError(e);}});
   if(navigator.storage?.persist)$("protect").addEventListener("click",async()=>{try{const ok=await navigator.storage.persist();toast(ok?"Đã cấp chế độ lưu bền vững.":"Trình duyệt chưa cấp lưu bền vững; hãy sao lưu.",!ok);}catch(e){reportError(e);}});else $("protect").hidden=true;
   function openRoute(route){if(route==="report"){tab("report");return true;}if((edit||$("amount").value||$("note").value||$("entryDateMode").value!=="today")&&!confirm("Bỏ nội dung đang nhập để mở chức năng mới?"))return false;reset(route);tab("entry");return true;}
   function clearQuick(){pendingQuick=null;$("quickStatus").hidden=true;$("quickHelp").hidden=true;preview();}
   function quickStatus(){if(!pendingQuick)return;const phase=window.MoneyCloudPhase,needsHelp=["login","unlinked","error"].includes(phase);$("quickStatus").textContent=phase==="login"?"Cần đăng nhập Cloud trước khi lưu.":phase==="unlinked"?"Cần bật đồng bộ Cloud trước khi lưu.":phase==="error"?"Chưa đồng bộ Cloud. Kiểm tra kết nối hoặc mở cài đặt. Nội dung đang nhập vẫn giữ nguyên.":"Đang kiểm tra Cloud… Bạn có thể nhập tiền ngay."; $("quickStatus").hidden=false;$("quickHelp").hidden=!needsHelp;preview();}
   $("quickHelp").addEventListener("click",()=>{if(!busy)tab("settings");});
   function routeEntry(){if(busy)return;const hash=window.location.hash,quick=MoneyExtra.quickRoute(hash),route=quick||MoneyExtra.route(hash);if(!route)return;window.history.replaceState(null,"",window.location.pathname+window.location.search);if(!openRoute(route))return;if(quick){pendingQuick={route:quick};quickStatus();window.MoneyCloudCheckQuick?.();}else if(route!=="report")clearQuick();}
   window.addEventListener("money-cloud-state",quickStatus);
   window.addEventListener("money-cloud-synced",async()=>{const request=pendingQuick;if(!request||!window.MoneyCloudReady)return;try{const latest=await read();if(pendingQuick!==request||!window.MoneyCloudReady)return;state=latest;clearQuick();}catch(e){if(pendingQuick===request){$("quickStatus").textContent="Chưa đọc được kho cục bộ. Thử đồng bộ lại trong cài đặt.";$("quickHelp").hidden=false;preview();}}});
   window.addEventListener("hashchange",routeEntry);routeEntry();window.dispatchEvent(new Event("money-local-ready"));
   document.addEventListener("visibilitychange",async()=>{if(!document.hidden&&!busy){try{state=await read();renderChoices();preview();if(!$("history").hidden)history();if(!$("report").hidden)report();}catch(e){reportError(e);}}});
  }catch(e){$("status").textContent="Không mở được kho dữ liệu";reportError(e);}
  if("serviceWorker"in navigator){try{await navigator.serviceWorker.register("./sw.js");await navigator.serviceWorker.ready;$("offline").textContent="Đã chuẩn bị bộ nhớ offline.";}catch(e){$("offline").textContent="Chưa sẵn sàng offline: "+e.message;}}
 }
 const standalone=window.matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;$("mode").textContent=standalone?"Ứng dụng màn hình chính":"Trình duyệt / Phím tắt";$("storageWarning").textContent="Safari và ứng dụng đã ghim có kho riêng. Liên kết Cloud ở cả hai trước khi nhập.";
 start();
})();
