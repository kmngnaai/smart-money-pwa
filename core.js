"use strict";
const MoneyCore = (function makeCore(){
 const cats={Chi:["Ăn uống","Cà phê","Mua sắm","Xăng xe","Sinh hoạt","Sức khỏe","Gia đình","Giải trí","Khác"],Thu:["Lương","Thưởng","Thu khác"]};
 const pays=["Tiền mặt","Chuyển khoản","Ví điện tử","Thẻ"];
 const initial=()=>({schema:1,rows:[],prefs:{Chi:{category:"Ăn uống",payment:"Tiền mặt"},Thu:{category:"Lương",payment:"Chuyển khoản"}}});
 function money(v){
  let s=String(v).trim().toLowerCase().replace(/\s/g,""); let m;
  if(/^\d{1,3}([.,]\d{3})+$/.test(s)) s=s.replace(/[.,]/g,"");
  if((m=/^(\d+(?:[.,]\d+)?)([km])$/.exec(s))) {const [a,b=""]=m[1].replace(",",".").split(".");const digits=m[2]==="k"?3:6;if(b.length>digits)return null;const n=Number(a)*10**digits+Number(b.padEnd(digits,"0"));return Number.isSafeInteger(n)&&n>0?n:null;}
  if(!/^\d+$/.test(s))return null;const n=Number(s);return Number.isSafeInteger(n)&&n>0?n:null;
 }
 function validRow(r){return !!r&&typeof r.id==="string"&&r.id.length>0&&r.id.length<=128&&Object.hasOwn(cats,r.type)&&Number.isSafeInteger(r.amount)&&r.amount>0&&cats[r.type].includes(r.category)&&pays.includes(r.payment)&&typeof r.note==="string"&&r.note.length<=500&&typeof r.date==="string"&&Number.isFinite(Date.parse(r.date));}
 function validate(s){
  if(!s||s.schema!==1||!Array.isArray(s.rows)||!s.prefs)throw Error("Bản sao lưu không hợp lệ.");
  const seen=new Set(); let total=0;
  for(const r of s.rows){if(!validRow(r)||seen.has(r.id))throw Error("Giao dịch sai hoặc trùng ID.");seen.add(r.id);total+=r.amount;if(!Number.isSafeInteger(total))throw Error("Tổng số tiền vượt giới hạn.");}
  for(const t of ["Thu","Chi"]){const p=s.prefs[t];if(!p||!cats[t].includes(p.category)||!pays.includes(p.payment))throw Error("Cài đặt không hợp lệ.");}
  return {schema:1,rows:s.rows.map(({id,type,amount,category,payment,note,date})=>({id,type,amount,category,payment,note,date})),prefs:{Thu:{...s.prefs.Thu},Chi:{...s.prefs.Chi}}};
 }
 function apply(s,op){
  s=validate(s);
  if(op.kind==="save"){
   const r=op.row;if(!validRow(r))throw Error("Thông tin giao dịch không hợp lệ.");
   const i=s.rows.findIndex(x=>x.id===r.id);
   if(op.edit){if(i<0)throw Error("Giao dịch không còn tồn tại.");s.rows[i]=r;}
   else {if(i>=0)throw Error("Giao dịch đã được lưu.");s.rows.push(r);}
   s.prefs[r.type]={category:r.category,payment:r.payment};
  }else if(op.kind==="delete"){if(!s.rows.some(r=>r.id===op.id))throw Error("Giao dịch không còn tồn tại.");s.rows=s.rows.filter(r=>r.id!==op.id);}
  else if(op.kind==="merge"){
   const b=validate(op.state); const map=new Map(s.rows.map(r=>[r.id,r]));
   for(const r of b.rows){if(map.has(r.id)&&JSON.stringify(map.get(r.id))!==JSON.stringify(r))throw Error("Trùng ID nhưng khác nội dung; chưa nhập dữ liệu.");map.set(r.id,r);}
   const empty=s.rows.length===0;s.rows=[...map.values()];if(empty)s.prefs=b.prefs;
  }else throw Error("Thao tác không hợp lệ.");
  return validate(s);
 }
 function monthKey(d){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");}
 function dayKey(d){return monthKey(d)+"-"+String(d.getDate()).padStart(2,"0");}
 function totals(rows,month,now=new Date()){
  let income=0,expense=0,today=0;const groups={};
  for(const r of rows){const d=new Date(r.date);if(r.type==="Chi"&&dayKey(d)===dayKey(now))today+=r.amount;if(monthKey(d)!==month)continue;if(r.type==="Thu")income+=r.amount;else{expense+=r.amount;groups[r.category]=(groups[r.category]||0)+r.amount;}}
  return {income,expense,net:income-expense,today,groups};
 }
 function csv(rows){const esc=v=>{let s=String(v);if(/^[\s]*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};return "\ufeff"+[["Ngày giờ","Loại","Số tiền VND","Danh mục","Thanh toán","Ghi chú","ID"].map(esc).join(","),...rows.map(r=>[r.date,r.type,r.amount,r.category,r.payment,r.note,r.id].map(esc).join(","))].join("\r\n");}
 return {cats,pays,initial,money,validRow,validate,apply,monthKey,totals,csv};
})();
if(typeof module!=="undefined")module.exports=MoneyCore;
