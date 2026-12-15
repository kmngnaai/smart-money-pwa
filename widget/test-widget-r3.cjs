"use strict";
const fs=require("node:fs");const src=fs.readFileSync(__dirname+"/SmartMoneyWidgetR3.js","utf8");
const r2src=fs.readFileSync(__dirname+"/SmartMoneyWidgetR2.js","utf8");
const r2Factory=new Function(r2src.slice(0,r2src.indexOf("async function requestJSON("))+"\nreturn {makeWidgetCloud};")();
const factory=new Function("const ListWidget=class {constructor(){this.lines=[];this.texts=[];}setPadding(){}addSpacer(){}addText(t){this.lines.push(t);const node={centerAlignText(){}};this.texts.push(node);return node;}};const Font={boldSystemFont:n=>n,systemFont:n=>n};const Color=class {};"+src.slice(0,src.indexOf("async function requestJSON("))+"\nreturn {makeWidgetCloud,modelR3,buildWidget};")();
async function testWidgetR3(factory,r2Factory){
 const {makeWidgetCloud,modelR3,buildWidget}=factory;
 const a=(x,m)=>{if(!x)throw Error(m);},map=new Map(),vault={get:k=>map.get(k)??null,set:(k,v)=>map.set(k,v),remove:k=>map.delete(k)};
 let date=new Date(2026,11,10,12),offline=false,denied=false,wrong=false,empty=false,calls=[];
 const row=(id,type,amount,d)=>({id,type,amount,date:d.toISOString()});
 const ledger={schema:1,rows:[row("1","Chi",25000,date),row("2","Thu",100000,date),row("3","Chi",1132000,new Date(2026,11,1)),row("4","Thu",999999,new Date(2026,11,2)),row("5","Chi",777,new Date(2026,10,30)),row("6","Chi",888,new Date(2025,11,10)),row("7","Chi",999,new Date(2026,11,20))]};
 const request=async(url,opt)=>{calls.push({url,method:opt.method});if(offline)throw Error("offline");if(url.includes("signInWithPassword"))return {status:200,data:{localId:"owner",idToken:"token",refreshToken:"refresh"}};if(url.includes("securetoken"))return {status:200,data:{user_id:wrong?"other":"owner",id_token:"token2",refresh_token:"refresh2"}};a(url.includes("/users/owner/money-v1.json?auth=")&&opt.method==="GET","owner GET only");return {status:denied?403:200,data:empty?null:{format:1,json:JSON.stringify(ledger)}};};
 const cloud=makeWidgetCloud({request,vault,now:()=>date});
 a((await cloud.refreshSummary()).kind==="login","no login");
 let result=await cloud.signIn("email","secret");a(result.kind==="live"&&result.summary.expense===25000&&result.summary.monthExpense===1157000&&result.summary.count===2,"live day/month, excludes income and future days, previous month/year");
 const model=modelR3("summary",result,false,date);a(model.amount==="25.000 đ"&&model.month==="T12: 1.157.000 đ"&&model.detail==="Cập nhật 12:00","exact displayed totals and time");
 const rect=buildWidget("summary","accessoryRectangular",result,false,date);a(JSON.stringify(rect.lines)===JSON.stringify(["Chi hôm nay","25.000 đ","T12: 1.157.000 đ","Cập nhật 12:00"]),"four lines, no transaction count");a(rect.refreshAfterDate.getTime()-date.getTime()===900000,"15 minutes");
 const fonts=w=>w.texts.map(t=>t.font);
 a(JSON.stringify(fonts(rect))===JSON.stringify([11,22,14,9]),"R3.1 rectangular font sizes");
 a(rect.texts.every(t=>t.lineLimit===1&&t.minimumScaleFactor===0.6),"auto shrink unchanged");
 a(JSON.stringify(fonts(buildWidget("summary","small",result,false,date)))===JSON.stringify([10,20,12,9]),"home widget font unchanged");
 a(JSON.stringify(fonts(buildWidget("chi","accessoryCircular",result,true,date)))===JSON.stringify([23,10,8]),"circular unchanged");
 a(JSON.stringify(fonts(buildWidget("summary","accessoryInline",result,true,date)))===JSON.stringify([12]),"inline unchanged");
 const large={kind:"live",summary:{...result.summary,expense:999999999,monthExpense:1234567890123}};a(buildWidget("summary","accessoryRectangular",large,false,date).lines[2]==="T12: 1.234.567.890.123 đ","large exact amount, physical fit pending");
 a(!JSON.stringify([...map.values()]).includes("secret")&&!JSON.stringify([...map.values()]).includes('"rows"'),"no password or ledger cache");
 a(!modelR3("summary",result,cloud.quick(),date).url,"quick default off");
 cloud.setQuick(true);a(modelR3("summary",result,cloud.quick(),date).url.endsWith("#quick-chi"),"summary quick chi");a(modelR3("thu",result,true,date).url.endsWith("#quick-thu"),"thu route");a(!modelR3("demo",result,true,date).url,"demo no link");
 const beforeCalls=calls.length;result=await cloud.refreshSummary();a(result.kind==="live"&&calls.length-beforeCalls===2,"refresh same request count");
 // Simulate R2 cache and credentials: R3 must not invent a monthly total.
 const cacheKey="smart-money-widget-r2-summary",authKey="smart-money-widget-r2-auth",quickKey="smart-money-widget-r2-quick";
 const r2=r2Factory.makeWidgetCloud({request,vault,now:()=>date});const oldLive=await r2.refreshSummary();a(oldLive.kind==="live"&&oldLive.summary.expense===25000&&!Object.hasOwn(oldLive.summary,"monthExpense"),"actual R2 cache");
 const credential=map.get(authKey);a(!!credential&&map.get(quickKey)==="true","existing R2 session and quick flag");
 offline=true;let old=await cloud.refreshSummary();a(old.kind==="offline"&&modelR3("summary",old,true,date).month==="T12: —","legacy cache cannot supply monthly total");
 offline=false;result=await cloud.refreshSummary();a(result.kind==="live"&&result.summary.monthExpense===1157000&&cloud.quick(),"R2 credentials reused without login");
 offline=true;result=await cloud.refreshSummary();a((await r2.refreshSummary()).kind==="stale","R2 rollback reads R3 cache");a(result.kind==="stale"&&modelR3("summary",result,true,date).title.includes("CŨ")&&modelR3("summary",result,true,date).month==="T12: 1.157.000 đ","stale label for both amounts");
 date=new Date(2026,11,11,1);result=await cloud.refreshSummary();a(result.kind==="offline"&&modelR3("summary",result,true,date).amount==="—","no yesterday as today");
 a(modelR3("summary",result,true,date).month==="T12: —","no old day cache");offline=false;result=await cloud.refreshSummary();a(result.summary.expense===0&&result.summary.monthExpense===1157000,"new day month retained from fresh data");
 offline=true;date=new Date(2027,0,1,1);result=await cloud.refreshSummary();a(result.kind==="offline"&&modelR3("summary",result,true,date).month==="T1: —","no previous month cache");
 offline=false;result=await cloud.refreshSummary();a(result.summary.expense===0&&result.summary.monthExpense===0,"new year and month zero");empty=true;result=await cloud.refreshSummary();a(result.kind==="empty"&&!modelR3("summary",result,true,date).url,"empty no link");empty=false;
 denied=true;result=await cloud.refreshSummary();a(result.kind==="login"&&map.size===0,"denied clears");denied=false;
 await cloud.signIn("email","secret");wrong=true;result=await cloud.refreshSummary();a(result.kind==="login"&&map.size===0,"wrong UID clears");wrong=false;
 await cloud.signIn("email","secret");cloud.clear();a(map.size===0,"logout");
 a(calls.filter(c=>c.url.includes("firebasedatabase.app")).every(c=>c.method==="GET"),"no ledger writes");
 a(buildWidget("summary","accessoryInline",{kind:"login"},false,date).lines[0].includes("Cần đăng nhập"),"inline login status retained");
 for(const family of ["accessoryRectangular","accessoryCircular","accessoryInline","small"])for(const mode of ["demo","summary","chi","thu"]){const w=buildWidget(mode,family,{kind:"offline"},false,date);a(w.lines.length>0&&!w.url,"mock render");}
 return "PASS Widget R3: day/month, future exclusion, exact layout, 15min, R2 session/cache compatibility, day/month/year rollover, large amounts, auth, live totals, no ledger writes/cache, refresh, stale, date rollover, empty, denied, UID, logout, quick links, 4 layouts";
}
testWidgetR3(factory,r2Factory).then(console.log).catch(e=>{console.error(e);process.exitCode=1;});
