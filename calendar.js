"use strict";
// Same local calendar convention as MoneyExtra entry and report. Read-only projection.
const MoneyCalendar=(function(C,X){
 const empty=()=>({income:0,expense:0,count:0});
 function month(value){
  if(typeof value!=="string"||!X.parseDay(value+"-01"))throw Error("Tháng không hợp lệ.");
  const first=X.parseDay(value+"-01"),last=new Date(first.getFullYear(),first.getMonth()+1,0,12);
  return {from:X.day(first),to:X.day(last),offset:(first.getDay()+6)%7,days:last.getDate()};
 }
 function shift(value,n){
  const m=month(value),d=X.parseDay(m.from);if(n!==1&&n!==-1)throw Error("Bước tháng không hợp lệ.");
  d.setMonth(d.getMonth()+n);
  return d.getFullYear()<1000||d.getFullYear()>9999?null:C.monthKey(d);
 }
 function project(rows,value){
  const m=month(value),days=Array.from({length:m.days},(_,i)=>({date:value+"-"+String(i+1).padStart(2,"0"),...empty()})),total=empty();
  for(const r of rows){
   const k=X.day(new Date(r.date));if(k<m.from||k>m.to)continue;
   const d=days[Number(k.slice(-2))-1],field=r.type==="Thu"?"income":"expense";
   d[field]+=r.amount;total[field]+=r.amount;d.count++;total.count++;
  }
  return {...m,days,total:{...total,net:total.income-total.expense}};
 }
 function range(value,selected){const m=month(value);if(selected===null)return {from:m.from,to:m.to};if(!X.parseDay(selected)||selected<m.from||selected>m.to)throw Error("Ngày không thuộc tháng.");return {from:selected,to:selected};}
 return {month,shift,project,range};
})(MoneyCore,MoneyExtra);
