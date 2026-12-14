"use strict";
const MoneyExtra = (function extraFactory(C){
 function keypad(value,key){
  let s=String(value).trim().toLowerCase().replace(/,/g,".");
  if(key==="C")return "";
  if(key==="back")return s.slice(0,-1);
  if(key==="K"||key==="M"){
   if(!/^\d+(\.\d+)?$/.test(s))return s;
   const v=C.money(s+key.toLowerCase());return v===null?s:String(v);
  }
  if(key.startsWith("preset:")){const n=C.money(key.slice(7));return n===null?s:String(n);}
  if(!/^(?:[0-9]|000|\.)$/.test(key))return s;
  if(!/^\d*(?:\.\d*)?$/.test(s)){const n=C.money(s);s=n===null?"":String(n);}
  if(key===".")return s.includes(".")?s:(s||"0")+".";
  const v=(s+key).replace(/^0+(?=\d)/,"");
  return v.length>16||(!v.includes(".")&&!Number.isSafeInteger(Number(v)))?s:v;
 }
 const day=d=>C.monthKey(d)+"-"+String(d.getDate()).padStart(2,"0");
 function parseDay(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;const [y,m,d]=s.split("-").map(Number);if(y<1000||y>9999)return null;const dt=new Date(y,m-1,d,12);return day(dt)===s?dt:null;}
 function plus(d,n){const a=new Date(d);a.setDate(a.getDate()+n);return a;}
 const monday=d=>plus(d,-((d.getDay()+6)%7));
 // A calendar date is local, not UTC. Preserve the exact original timestamp
 // when editing without changing its calendar day; use noon for date-only backfill.
 function entryDate(mode,custom,original=null,now=new Date()){
  const today=day(now),key=mode==="today"?today:mode==="yesterday"?day(plus(now,-1)):mode==="custom"?custom:null;
  const chosen=typeof key==="string"?parseDay(key):null;
  if(!chosen)throw Error("Chọn ngày giao dịch hợp lệ.");
  if(original&&Number.isFinite(Date.parse(original))&&day(new Date(original))===key)return original;
  if(key>today)throw Error("Ngày giao dịch không được sau hôm nay.");
  return (key===today?now:chosen).toISOString();
 }
 function preset(mode,now=new Date()){
  const d=new Date(now.getFullYear(),now.getMonth(),now.getDate(),12);let from,to;
  if(mode==="day")from=to=d;
  else if(mode==="week"){from=monday(d);to=plus(from,6);}
  else if(mode==="month"){from=new Date(d.getFullYear(),d.getMonth(),1,12);to=new Date(d.getFullYear(),d.getMonth()+1,0,12);}
  else if(mode==="year"){from=new Date(d.getFullYear(),0,1,12);to=new Date(d.getFullYear(),11,31,12);}
  else throw Error("Kỳ báo cáo không hợp lệ.");
  return {from:day(from),to:day(to)};
 }
 function summarize(rows,from,to,now=new Date(),classify=null){
  const a=parseDay(from),b=parseDay(to);
  if(!a||!b||from>to)throw Error("Chọn khoảng ngày hợp lệ: Từ ngày không sau Đến ngày.");
  const days=Math.round((Date.UTC(b.getFullYear(),b.getMonth(),b.getDate())-Date.UTC(a.getFullYear(),a.getMonth(),a.getDate()))/86400000)+1;
  const grain=days<=14?"day":days<=90?"week":days<=730?"month":"year";
  const buckets=new Map(),groups={},detail=new Map();let income=0,expense=0,count=0,today=0;
  for(const r of rows){const d=new Date(r.date),k=day(d);if(k===day(now)&&r.type==="Chi")today+=r.amount;if(k<from||k>to)continue;
   count++;const key=grain==="day"?k:grain==="week"?day(monday(d)):grain==="month"?C.monthKey(d):String(d.getFullYear());
   const v=buckets.get(key)||{key,income:0,expense:0};
   if(r.type==="Thu"){income+=r.amount;v.income+=r.amount;}else{expense+=r.amount;v.expense+=r.amount;groups[r.category]=(groups[r.category]||0)+r.amount;if(classify){const c=classify(r),g=detail.get(c.key)||{key:c.key,name:c.name,color:c.color||null,amount:0};g.amount+=r.amount;detail.set(c.key,g);}}
   buckets.set(key,v);
  }
  return {income,expense,net:income-expense,count,today,groups,...(classify?{groupDetails:[...detail.values()]}:{}),grain,buckets:[...buckets.values()].sort((a,b)=>a.key.localeCompare(b.key))};
 }
 function route(hash){return ({"#chi":"Chi","#thu":"Thu","#report":"report"})[String(hash).toLowerCase()]||null;}
 function quickRoute(hash){return ({"#quick-chi":"Chi","#quick-thu":"Thu"})[String(hash).toLowerCase()]||null;}
 return {keypad,day,parseDay,entryDate,preset,summarize,route,quickRoute};
})(MoneyCore);
