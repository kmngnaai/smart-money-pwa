"use strict";
// V1.4 foundation only. No ledger mutation, UI, or Cloud transport.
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
  const c=validate(catalog).find(x=>x.id===link.categoryId);
  if(!c||link.rowId!==row.id||c.type!==row.type||row.category!==fallback(c.type)||link.fingerprint!==fingerprint(row))return {status:"review",name:row.category};
  return {status:"custom",id:c.id,name:c.name,color:c.color,icon:c.icon,archived:c.archived};
 }
 return {key,colors,icons,fallback,validate,apply,fingerprint,bind,resolve};
})(typeof module!=="undefined"?require("./core.js"):MoneyCore);
if(typeof module!=="undefined")module.exports=MoneyCategories;
