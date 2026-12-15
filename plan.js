"use strict";
const MoneyPlan=(()=>{
 const key="savings-plan-v1";
 const day=value=>new Date(new Date(value).getTime()+25200000).toISOString().slice(0,10);
 const validDay=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+"T00:00:00Z"))&&new Date(s+"T00:00:00Z").toISOString().slice(0,10)===s;
 const cash=n=>Number.isSafeInteger(n)&&n>=0,add=(a,b)=>{const n=a+b;if(!Number.isSafeInteger(n))throw Error("Tổng tiền vượt giới hạn.");return n;};
 function validate(p){
  if(p==null)return null;
  if(p.schema!==1||typeof p.name!=="string"||!p.name.trim()||p.name.length>80||!validDay(p.start)||!validDay(p.end)||p.start>p.end||!cash(p.opening)||!cash(p.target)||p.target===0||!Array.isArray(p.items)||p.items.length>500)throw Error("Kế hoạch không hợp lệ.");
  const ids=new Set(),links=new Set(),items=p.items.map(i=>{
   if(!i||typeof i.id!=="string"||!i.id||i.id.length>128||ids.has(i.id)||!["Thu","Chi"].includes(i.type)||typeof i.name!=="string"||!i.name.trim()||i.name.length>100||!validDay(i.date)||i.date<p.start||i.date>p.end||!cash(i.amount)||!i.amount||!(i.rowId===null||typeof i.rowId==="string"&&i.rowId.length>0&&i.rowId.length<=128&&!links.has(i.rowId)))throw Error("Khoản dự trù sai, ngoài kỳ hoặc trùng liên kết.");
   ids.add(i.id);if(i.rowId)links.add(i.rowId);return {id:i.id,type:i.type,name:i.name.trim(),date:i.date,amount:i.amount,rowId:i.rowId};
  });
  return {schema:1,name:p.name.trim(),start:p.start,end:p.end,opening:p.opening,target:p.target,items};
 }
 function calculate(p,ledger,C,asOf=day(new Date())){
  p=validate(p);const s=C.validate(ledger);if(!p||!validDay(asOf))throw Error("Chưa có kế hoạch hoặc ngày tính sai.");
  const cutoff=asOf<p.end?asOf:p.end,actual=s.rows.filter(r=>day(r.date)>=p.start&&day(r.date)<=cutoff),byId=new Map(actual.map(r=>[r.id,r]));
  let actualIn=0,actualOut=0,forecastIn=0,forecastOut=0;
  for(const r of actual){if(r.type==="Thu")actualIn=add(actualIn,r.amount);else actualOut=add(actualOut,r.amount);}
  const items=p.items.map(i=>{
   const r=i.rowId?byId.get(i.rowId):null,settled=!!r&&r.type===i.type;
   if(!settled){if(i.type==="Thu")forecastIn=add(forecastIn,i.amount);else forecastOut=add(forecastOut,i.amount);}
   return {...i,settled,invalidLink:!!i.rowId&&!settled,overdue:!settled&&i.date<asOf,actualAmount:settled?r.amount:null,variance:settled?r.amount-i.amount:null};
  });
  const current=add(p.opening,add(actualIn,-actualOut)),projected=add(add(current,forecastIn),-forecastOut),gap=Math.max(0,add(p.target,-projected));
  return {asOf,actualIn,actualOut,forecastIn,forecastOut,current,projected,gap,items,actual,expired:asOf>p.end};
 }
 return {key,day,validDay,validate,calculate};
})();
if(typeof module!=="undefined")module.exports=MoneyPlan;
