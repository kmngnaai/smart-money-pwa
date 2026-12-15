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
  const raw=p.budgets===undefined?[]:p.budgets;
  if(!Array.isArray(raw)||raw.length>500)throw Error("Ngân sách không hợp lệ.");
  const seen=new Set();
  const budgets=raw.map(b=>{
   if(!b||typeof b.month!=="string"||!/^\d{4}-(0[1-9]|1[0-2])$/.test(b.month)||b.month<p.start.slice(0,7)||b.month>p.end.slice(0,7)||typeof b.categoryKey!=="string"||!(/^(builtin:Chi:.{1,60}|custom:[a-zA-Z0-9_-]{1,100})$/u.test(b.categoryKey))||!cash(b.amount)||b.amount===0)throw Error("Ngân sách sai hoặc ngoài kỳ.");
   const id=b.month+"|"+b.categoryKey;if(seen.has(id))throw Error("Trùng ngân sách tháng/danh mục.");seen.add(id);
   return {month:b.month,categoryKey:b.categoryKey,amount:b.amount};
  });
  return {schema:1,name:p.name.trim(),start:p.start,end:p.end,opening:p.opening,target:p.target,items,budgets};
 }
 function calculate(p,ledger,C,asOf=day(new Date()),classify=null){
  p=validate(p);const s=C.validate(ledger);if(!p||!validDay(asOf))throw Error("Chưa có kế hoạch hoặc ngày tính sai.");
  const cutoff=asOf<p.end?asOf:p.end,actual=s.rows.filter(r=>day(r.date)>=p.start&&day(r.date)<=cutoff),byId=new Map(actual.map(r=>[r.id,r]));
  let actualIn=0,actualOut=0,forecastIn=0,forecastOut=0;
  for(const r of actual){if(r.type==="Thu")actualIn=add(actualIn,r.amount);else actualOut=add(actualOut,r.amount);}
  const items=p.items.map(i=>{
   const r=i.rowId?byId.get(i.rowId):null,settled=!!r&&r.type===i.type;
   if(!settled){if(i.type==="Thu")forecastIn=add(forecastIn,i.amount);else forecastOut=add(forecastOut,i.amount);}
   return {...i,settled,invalidLink:!!i.rowId&&!settled,overdue:!settled&&i.date<asOf,actualAmount:settled?r.amount:null,variance:settled?r.amount-i.amount:null};
  });
  const settledIds=new Set(items.filter(i=>i.settled).map(i=>i.rowId));
  const allocated=new Map();let reviewCount=0;
  for(const r of actual){
   if(r.type!=="Chi"||settledIds.has(r.id))continue;
   const category=classify?classify(r):{status:"builtin",key:"builtin:Chi:"+r.category};
   if(category.status==="review"){reviewCount++;continue;}
   const id=day(r.date).slice(0,7)+"|"+category.key;
   allocated.set(id,add(allocated.get(id)||0,r.amount));
  }
  const budgets=p.budgets.map(b=>{
   const spent=allocated.get(b.month+"|"+b.categoryKey)||0,left=Math.max(0,b.amount-spent),over=Math.max(0,spent-b.amount);
   const closed=asOf>p.end||b.month<asOf.slice(0,7);
   const future=closed?0:left;forecastOut=add(forecastOut,future);
   return {...b,spent,left,over,closed,future};
  });
  const current=add(p.opening,add(actualIn,-actualOut)),projected=add(add(current,forecastIn),-forecastOut),gap=Math.max(0,add(p.target,-projected));
  return {asOf,actualIn,actualOut,forecastIn,forecastOut,current,projected,gap,items,budgets,reviewCount,actual,expired:asOf>p.end};
 }
 // P3 report is derived exclusively from the same validated P2 calculation.
 function report(plan,ledger,C,asOf=day(new Date()),classify=null){
  const p=validate(plan),r=calculate(p,ledger,C,asOf,classify),months=new Map();
  const bucket=month=>{if(!months.has(month))months.set(month,{month,plannedIn:0,plannedOut:0,actualIn:0,actualOut:0,remainingIn:0,remainingOut:0});return months.get(month);};
  // Include boundary months even if empty, but do not enumerate arbitrary multi-year ranges.
  bucket(p.start.slice(0,7));bucket(p.end.slice(0,7));
  let plannedIn=0,plannedOut=0,unlinkedIncome=0,unallocatedExpense=0;
  const settled=new Set(r.items.filter(i=>i.settled).map(i=>i.rowId));
  const budgetKeys=new Set(r.budgets.map(b=>b.month+"|"+b.categoryKey));
  for(const i of r.items){
   const m=bucket(i.date.slice(0,7)),pk=i.type==="Thu"?"plannedIn":"plannedOut",fk=i.type==="Thu"?"remainingIn":"remainingOut";
   m[pk]=add(m[pk],i.amount);if(!i.settled)m[fk]=add(m[fk],i.amount);
   if(i.type==="Thu")plannedIn=add(plannedIn,i.amount);else plannedOut=add(plannedOut,i.amount);
  }
  for(const b of r.budgets){const m=bucket(b.month);m.plannedOut=add(m.plannedOut,b.amount);m.remainingOut=add(m.remainingOut,b.future);plannedOut=add(plannedOut,b.amount);}
  for(const a of r.actual){
   const month=day(a.date).slice(0,7),m=bucket(month),field=a.type==="Thu"?"actualIn":"actualOut";
   m[field]=add(m[field],a.amount);
   if(settled.has(a.id))continue;
   if(a.type==="Thu")unlinkedIncome=add(unlinkedIncome,a.amount);
   else{const c=classify?classify(a):{status:"builtin",key:"builtin:Chi:"+a.category};if(c.status==="review"||!budgetKeys.has(month+"|"+c.key))unallocatedExpense=add(unallocatedExpense,a.amount);}
  }
  const original=add(p.opening,add(plannedIn,-plannedOut)),projectedIncome=add(r.actualIn,r.forecastIn),projectedExpense=add(r.actualOut,r.forecastOut);
  const monthly=[...months.values()].sort((a,b)=>a.month.localeCompare(b.month)).map(m=>({...m,projectedIn:add(m.actualIn,m.remainingIn),projectedOut:add(m.actualOut,m.remainingOut),projectedNet:add(add(m.actualIn,m.remainingIn),-add(m.actualOut,m.remainingOut))}));
  const sums=field=>monthly.reduce((s,m)=>add(s,m[field]),0);
  if(sums("actualIn")!==r.actualIn||sums("actualOut")!==r.actualOut||sums("remainingIn")!==r.forecastIn||sums("remainingOut")!==r.forecastOut||add(p.opening,sums("projectedNet"))!==r.projected)throw Error("Báo cáo không khớp dự báo.");
  const pendingIncome=r.items.some(i=>i.type==="Thu"&&!i.settled),pendingExpense=r.items.some(i=>i.type==="Chi"&&!i.settled);
  return {start:p.start,end:p.end,asOf,opening:p.opening,target:p.target,plannedIn,plannedOut,original,actualIn:r.actualIn,actualOut:r.actualOut,current:r.current,remainingIn:r.forecastIn,remainingOut:r.forecastOut,projectedIncome,projectedExpense,projected:r.projected,gap:r.gap,variance:add(r.projected,-original),incomeVariance:add(projectedIncome,-plannedIn),expenseVariance:add(projectedExpense,-plannedOut),unlinkedIncome,unallocatedExpense,possibleOverlap:(pendingIncome&&unlinkedIncome>0)||(pendingExpense&&unallocatedExpense>0),overdueCount:r.items.filter(i=>i.overdue).length,invalidLinkCount:r.items.filter(i=>i.invalidLink).length,reviewCount:r.reviewCount,expired:r.expired,monthly};
 }
 function scenario(report,extraIncome=0,reduceExpense=0,extraExpense=0){
  if(!report||![report.projected,report.remainingOut,report.target].every(Number.isSafeInteger)||![extraIncome,reduceExpense,extraExpense].every(cash)||reduceExpense>report.remainingOut)throw Error("Mô phỏng không hợp lệ: chỉ giảm tối đa phần chi dự kiến còn lại.");
  const projected=add(add(add(report.projected,extraIncome),reduceExpense),-extraExpense);
  return {projected,gap:Math.max(0,add(report.target,-projected)),surplus:Math.max(0,add(projected,-report.target))};
 }
 return {key,day,validDay,validate,calculate,report,scenario};
})();
if(typeof module!=="undefined")module.exports=MoneyPlan;
