"use strict";
// V1.4 catalog and exact-row assignment rules. No Cloud transport.
const MoneyCategories=(function(C){
 const key="custom-categories-v1",colors=["#2563eb","#f59e0b","#8b5cf6","#e85d75","#0891b2","#22a06b","#ea7835","#64748b"],icons=["tag","food","coffee","shopping","car","home","health","family","gift","work","money","other"];
 const fallback=t=>t==="Chi"?"Khác":t==="Thu"?"Thu khác":null;
 const norm=s=>s.normalize("NFC").toLocaleLowerCase("vi");
 const reserved=new Set(Object.getOwnPropertyNames(Object.prototype).map(norm));
 function validate(rows){
  if(!Array.isArray(rows)||rows.length>100)throw Error("Danh sách danh mục không hợp lệ.");
  const ids=new Set(),names=new Set();
  return rows.map(r=>{
   if(!r||typeof r.id!=="string"||!/^custom:[a-zA-Z0-9_-]{1,100}$/.test(r.id)||!fallback(r.type)||typeof r.name!=="string"||!r.name.trim()||r.name!==r.name.trim()||r.name.length>60||typeof r.archived!=="boolean"||!colors.includes(r.color)||!icons.includes(r.icon))throw Error("Danh mục không hợp lệ.");
   const n=norm(r.name),k=r.type+"|"+n;
   if(ids.has(r.id)||names.has(k)||reserved.has(n)||C.cats[r.type].some(x=>norm(x)===n))throw Error("Trùng hoặc không hợp lệ tên/ID danh mục.");
   ids.add(r.id);names.add(k);const {id,type,name,color,icon,archived}=r;return {id,type,name,color,icon,archived};
  });
 }
 function apply(rows,op){
  const next=validate(rows);
  if(op.kind==="add")next.push(op.row);
  else if(op.kind==="update"){
   const i=next.findIndex(r=>r.id===op.expected?.id);
   if(i<0||JSON.stringify(next[i])!==JSON.stringify(op.expected))throw Error("Danh mục đã thay đổi.");
   if(op.row.id!==next[i].id||op.row.type!==next[i].type)throw Error("Không đổi ID hoặc loại danh mục.");
   next[i]=op.row;
  }else if(op.kind==="reorder"){
   if(!Array.isArray(op.ids)||op.ids.length!==next.length||new Set(op.ids).size!==next.length)throw Error("Thứ tự danh mục không hợp lệ.");
   const map=new Map(next.map(r=>[r.id,r]));return validate(op.ids.map(id=>map.get(id)));
  }else throw Error("Thao tác danh mục không hợp lệ.");
  return validate(next);
 }
 // Bind to the exact canonical ledger row. An old client edit is never
 // silently interpreted as a custom classification; retain the link for review.
 function fingerprint(row){if(!C.validRow(row))throw Error("Giao dịch không hợp lệ.");return JSON.stringify([row.id,row.type,row.amount,row.category,row.payment,row.note,row.date]);}
 function bind(row,category){const c=validate([category])[0];if(c.archived||row.type!==c.type||row.category!==fallback(c.type))throw Error("Không thể gán danh mục.");return {rowId:row.id,categoryId:c.id,fingerprint:fingerprint(row)};}
 function resolve(row,link,catalog){
  if(!link)return {status:"builtin",name:row.category};
  return resolveWith(row,link,validate(catalog).find(x=>x.id===link.categoryId));
 }
 function resolveWith(row,link,c){
  if(!link)return {status:"builtin",name:row.category};
  if(!c||link.rowId!==row.id||c.type!==row.type||row.category!==fallback(c.type)||link.fingerprint!==fingerprint(row))return {status:"review",name:row.category};
  return {status:"custom",id:c.id,name:c.name,color:c.color,icon:c.icon,archived:c.archived};
 }
 // Build one validated index per projection; no ledger mutation.
 function classifier(catalog,links){
  const cats=new Map(validate(catalog).map(c=>[c.id,c])),byRow=new Map(validateLinks(links).map(l=>[l.rowId,l]));
  return row=>{
   const link=byRow.get(row.id),x=resolveWith(row,link,link?cats.get(link.categoryId):null);
   return {...x,key:x.status==="custom"?x.id:x.status+":"+row.type+":"+row.category,
    name:x.name+(x.status==="review"?" · Cần kiểm tra danh mục":"")};
  };
 }
 // Conservative local suggestion: exact normalized note, same direction,
 // at least two consistent historical rows. No guessing on ambiguity.
 function suggest(state,catalog,links,type,note){
  const normalize=s=>s.normalize("NFC").trim().replace(/\s+/g," ").toLocaleLowerCase("vi");
  const n=normalize(note);if(n.length<3||!fallback(type))return null;
  const classify=classifier(catalog,links);let candidate=null,count=0;
  for(const r of state.rows){
   if(r.type!==type||normalize(r.note)!==n)continue;
   const c=classify(r);
   if(c.status==="review"||c.archived||(c.status==="builtin"&&r.category===fallback(type)))return null;
   if(candidate&&candidate.key!==c.key)return null;
   candidate=c;count++;
  }
  return count>=2?{key:candidate.key,name:candidate.name,customId:candidate.status==="custom"?candidate.id:null,count}:null;
 }
 function csv(state,catalog,links){
  const classify=classifier(catalog,links);
  return C.csv(C.validate(state).rows.map(r=>({...r,category:classify(r).name})));
 }
 const linkKey="custom-category-links-v1",prefKey="custom-category-prefs-v1";
 function validatePrefs(p){
  if(!p||typeof p!=="object"||Array.isArray(p)||Object.keys(p).some(k=>!["Chi","Thu"].includes(k)))throw Error("Tùy chọn danh mục không hợp lệ.");
  const out={};for(const t of ["Chi","Thu"]){const v=p[t];if(v===undefined)continue;
   if(!v||typeof v.rowId!=="string"||!v.rowId||v.rowId.length>128||typeof v.categoryId!=="string"||!/^custom:[a-zA-Z0-9_-]{1,100}$/.test(v.categoryId))throw Error("Tùy chọn danh mục không hợp lệ.");
   out[t]={rowId:v.rowId,categoryId:v.categoryId};
  }return out;
 }
 function preferred(state,catalog,links,prefs,type){
  const p=validatePrefs(prefs)[type];if(!p)return null;
  const row=state.rows.find(r=>r.id===p.rowId),link=links.find(l=>l.rowId===p.rowId);
  if(!row||row.type!==type||state.prefs[type].category!==row.category||state.prefs[type].payment!==row.payment)return null;
  const c=resolve(row,link,catalog);return c.status==="custom"&&c.id===p.categoryId&&!c.archived?c.id:null;
 }
 function nextPrefs(prefs,op){
  const p=validatePrefs(prefs);
  if(op.kind==="save"){if(op.customId)p[op.row.type]={rowId:op.row.id,categoryId:op.customId};else delete p[op.row.type];}
  if(op.kind==="delete")for(const t of ["Chi","Thu"])if(p[t]?.rowId===op.id)delete p[t];
  return validatePrefs(p);
 }
 function validateLinks(rows){
  if(!Array.isArray(rows))throw Error("Liên kết danh mục không hợp lệ.");
  const seen=new Set();
  return rows.map(r=>{
   if(!r||typeof r.rowId!=="string"||typeof r.categoryId!=="string"||!/^custom:[a-zA-Z0-9_-]{1,100}$/.test(r.categoryId)||typeof r.fingerprint!=="string"||seen.has(r.rowId))throw Error("Liên kết danh mục sai hoặc trùng.");
   let a;try{a=JSON.parse(r.fingerprint);}catch(e){throw Error("Dấu giao dịch không hợp lệ.");}
   if(!Array.isArray(a)||a.length!==7)throw Error("Dấu giao dịch không hợp lệ.");
   const [id,type,amount,category,payment,note,date]=a;
   if(id!==r.rowId||category!==fallback(type)||fingerprint({id,type,amount,category,payment,note,date})!==r.fingerprint)throw Error("Dấu giao dịch không hợp lệ.");
   seen.add(id);return {rowId:id,categoryId:r.categoryId,fingerprint:r.fingerprint};
  });
 }
 function applyAssignment(state,links,catalog,op){
  const rows=validateLinks(links),cats=validate(catalog),current=C.validate(state);
  if(op.kind==="merge")return {state:C.apply(current,op),links:rows};
  if(!["save","delete"].includes(op.kind))throw Error("Thao tác liên kết không hợp lệ.");
  const id=op.kind==="save"?op.row.id:op.id,old=current.rows.find(r=>r.id===id),link=rows.find(r=>r.rowId===id)??null;
  if(op.expected&&JSON.stringify(old)!==JSON.stringify(op.expected))throw Error("Giao dịch đã thay đổi; mở lại lịch sử trước khi sửa hoặc xóa.");
  if((op.edit||op.kind==="delete")&&JSON.stringify(link)!==JSON.stringify(op.expectedLink??null))throw Error("Danh mục giao dịch đã thay đổi; mở lại lịch sử.");
  if(op.kind==="save"&&!op.edit&&link)throw Error("ID giao dịch có liên kết cũ; không ghi đè.");
  let nextLink=null;
  if(op.kind==="save"){
   const resolved=old?resolve(old,link,cats):null;
   if(resolved?.status==="review"&&!op.categoryConfirmed)throw Error("Cần xác nhận lại danh mục trước khi lưu.");
   if(op.customId){
    const c=cats.find(x=>x.id===op.customId);
    if(!c||c.type!==op.row.type||op.row.category!==fallback(c.type))throw Error("Danh mục không còn hợp lệ; chọn lại.");
    if(c.archived&&!(op.edit&&resolved?.status==="custom"&&resolved.id===c.id))throw Error("Danh mục đã ẩn; chọn lại.");
    nextLink=bind(op.row,{...c,archived:false});
   }
  }
  const next=C.apply(current,op),out=rows.filter(r=>r.rowId!==id);
  if(nextLink)out.push(nextLink);
  return {state:next,links:validateLinks(out)};
 }
 return {key,linkKey,colors,icons,fallback,validate,apply,fingerprint,bind,resolve,validateLinks,applyAssignment,classifier,csv,prefKey,validatePrefs,preferred,nextPrefs,suggest};
})(typeof module!=="undefined"?require("./core.js"):MoneyCore);
if(typeof module!=="undefined")module.exports=MoneyCategories;
