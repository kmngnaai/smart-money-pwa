"use strict";
const fs=require("node:fs");const src=fs.readFileSync(__dirname+"/SmartMoneyWidgetR2.js","utf8");
const factory=new Function("const ListWidget=class {constructor(){this.lines=[];}setPadding(){}addSpacer(){}addText(t){this.lines.push(t);return {centerAlignText(){}};}};const Font={boldSystemFont:n=>n,systemFont:n=>n};const Color=class {};"+src.slice(0,src.indexOf("async function requestJSON("))+"\nreturn {makeWidgetCloud,modelR2,buildWidget};")();
async function testWidgetR2(factory){
 const {makeWidgetCloud,modelR2,buildWidget}=factory;
 const a=(x,m)=>{if(!x)throw Error(m);},map=new Map(),vault={get:k=>map.get(k)??null,set:(k,v)=>map.set(k,v),remove:k=>map.delete(k)};
 let date=new Date(2026,11,10,12),offline=false,denied=false,wrong=false,empty=false,calls=[];
 const ledger={schema:1,rows:[{id:"1",type:"Chi",amount:25000,date:date.toISOString()},{id:"2",type:"Thu",amount:100000,date:date.toISOString()}]};
 const request=async(url,opt)=>{calls.push({url,method:opt.method});if(offline)throw Error("offline");if(url.includes("signInWithPassword"))return {status:200,data:{localId:"owner",idToken:"token",refreshToken:"refresh"}};if(url.includes("securetoken"))return {status:200,data:{user_id:wrong?"other":"owner",id_token:"token2",refresh_token:"refresh2"}};a(url.includes("/users/owner/money-v1.json?auth=")&&opt.method==="GET","owner GET only");return {status:denied?403:200,data:empty?null:{format:1,json:JSON.stringify(ledger)}};};
 const cloud=makeWidgetCloud({request,vault,now:()=>date});
 a((await cloud.refreshSummary()).kind==="login","no login");
 let result=await cloud.signIn("email","secret");a(result.kind==="live"&&result.summary.expense===25000&&result.summary.count===2,"live");
 a(!JSON.stringify([...map.values()]).includes("secret")&&!JSON.stringify([...map.values()]).includes('"rows"'),"no password or ledger cache");
 a(!modelR2("summary",result,cloud.quick(),date).url,"quick default off");
 cloud.setQuick(true);a(modelR2("summary",result,cloud.quick(),date).url.endsWith("#quick-chi"),"summary quick chi");a(modelR2("thu",result,true,date).url.endsWith("#quick-thu"),"thu route");a(!modelR2("demo",result,true,date).url,"demo no link");
 result=await cloud.refreshSummary();a(result.kind==="live","refresh");
 offline=true;result=await cloud.refreshSummary();a(result.kind==="stale"&&modelR2("summary",result,true,date).title.includes("CŨ"),"stale label");
 date=new Date(2026,11,11,1);result=await cloud.refreshSummary();a(result.kind==="offline"&&modelR2("summary",result,true,date).amount==="—","no yesterday as today");
 offline=false;empty=true;result=await cloud.refreshSummary();a(result.kind==="empty"&&!modelR2("summary",result,true,date).url,"empty no link");empty=false;
 denied=true;result=await cloud.refreshSummary();a(result.kind==="login"&&map.size===0,"denied clears");denied=false;
 await cloud.signIn("email","secret");wrong=true;result=await cloud.refreshSummary();a(result.kind==="login"&&map.size===0,"wrong UID clears");wrong=false;
 await cloud.signIn("email","secret");cloud.clear();a(map.size===0,"logout");
 a(calls.filter(c=>c.url.includes("firebasedatabase.app")).every(c=>c.method==="GET"),"no ledger writes");
 for(const family of ["accessoryRectangular","accessoryCircular","accessoryInline","small"])for(const mode of ["demo","summary","chi","thu"]){const w=buildWidget(mode,family,{kind:"offline"},false,date);a(w.lines.length>0&&!w.url,"mock render");}
 return "PASS Widget R2: auth, live totals, no ledger writes/cache, refresh, stale, date rollover, empty, denied, UID, logout, quick links, 4 layouts";
}
testWidgetR2(factory).then(console.log).catch(e=>{console.error(e);process.exitCode=1;});
