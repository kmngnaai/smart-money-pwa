"use strict";
// Device-local templates, independent of the schema-1 ledger and Cloud.
const MoneyTemplates=(function(C){
 const key="entry-templates-v1",limit=50;
 const nameKey=s=>s.normalize("NFC").toLocaleLowerCase("vi");
 function validate(rows){
  if(!Array.isArray(rows)||rows.length>limit)throw Error("Danh sách mẫu không hợp lệ.");
  const ids=new Set(),names=new Set();
  return rows.map(r=>{
   if(!r||typeof r.id!=="string"||!r.id||r.id.length>128||typeof r.name!=="string"||!r.name.trim()||r.name!==r.name.trim()||r.name.length>60||!C.validRow({...r,date:"2000-01-01T00:00:00.000Z"}))throw Error("Mẫu giao dịch không hợp lệ.");
   const n=nameKey(r.name);if(ids.has(r.id)||names.has(n))throw Error("Trùng tên hoặc ID mẫu giao dịch.");ids.add(r.id);names.add(n);
   const {id,name,type,amount,category,payment,note}=r;return {id,name,type,amount,category,payment,note};
  });
 }
 const backupFormat="smart-money-entry-templates-v1";
 function encodeBackup(rows){return {format:backupFormat,templates:validate(rows)};}
 function decodeBackup(value){if(!value||value.format!==backupFormat)throw Error("Tệp sao lưu mẫu không hợp lệ.");return validate(value.templates);}
 function apply(rows,op){
  const next=validate(rows);
  if(op.kind==="add"){next.push(op.row);}
  else if(op.kind==="update"||op.kind==="delete"){
   const i=next.findIndex(r=>r.id===op.expected?.id);
   if(i<0||JSON.stringify(next[i])!==JSON.stringify(op.expected))throw Error("Mẫu đã thay đổi; mở lại danh sách.");
   if(op.kind==="delete")next.splice(i,1);else{if(op.row.id!==next[i].id)throw Error("Không được đổi ID mẫu.");next[i]=op.row;}
  }else if(op.kind==="merge"){
   const map=new Map(next.map(r=>[r.id,r]));
   for(const r of validate(op.rows)){
    if(map.has(r.id)){if(JSON.stringify(map.get(r.id))!==JSON.stringify(r))throw Error("Trùng ID mẫu nhưng khác nội dung; chưa nhập mẫu.");}
    else{next.push(r);map.set(r.id,r);}
   }
  }else throw Error("Thao tác mẫu không hợp lệ.");
  return validate(next);
 }
 const customKey="custom-category-templates-v1";
 function validateCustom(rows){
  const base=validate(rows);
  return base.map((r,i)=>{const id=rows[i].customId;
   if(typeof id!=="string"||!/^custom:[a-zA-Z0-9_-]{1,100}$/.test(id)||r.category!==(r.type==="Chi"?"Khác":"Thu khác"))throw Error("Mẫu danh mục tùy chỉnh không hợp lệ.");
   return {...r,customId:id};
  });
 }
 function customCategory(row,catalog){return catalog.find(c=>c.id===row.customId&&c.type===row.type&&!c.archived)??null;}
 function applyCustom(rows,op,catalog){
  const next=validateCustom(rows);
  if(op.kind==="add"||op.kind==="update"){
   if(!customCategory(op.row,catalog))throw Error("Danh mục mẫu đã ẩn hoặc không còn hợp lệ.");
  }
  if(op.kind==="add")next.push(op.row);
  else if(op.kind==="update"||op.kind==="delete"){
   const i=next.findIndex(r=>r.id===op.expected?.id);
   if(i<0||JSON.stringify(next[i])!==JSON.stringify(op.expected))throw Error("Mẫu đã thay đổi; mở lại danh sách.");
   if(op.kind==="delete")next.splice(i,1);else{if(op.row.id!==next[i].id)throw Error("Không được đổi ID mẫu.");next[i]=op.row;}
  }else throw Error("Thao tác mẫu tùy chỉnh không hợp lệ.");
  return validateCustom(next);
 }
 return {key,validate,apply,encodeBackup,decodeBackup,customKey,validateCustom,customCategory,applyCustom};
})(typeof module!=="undefined"?require("./core.js"):MoneyCore);
if(typeof module!=="undefined")module.exports=MoneyTemplates;
