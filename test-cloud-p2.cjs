"use strict";
const make=require("./cloud-p1.js"),mount=require("./cloud-ui.js"),C=require("./core.js");
async function testP2(make,mount,C){
 const assert=(x,m)=>{if(!x)throw Error(m);};
 const ids=["cloudLogin","cloudEmail","cloudPassword","cloudConnect","cloudActions","cloudCheck","cloudLogout","cloudStatus","cloudCount"];
 const els=Object.fromEntries(ids.map(id=>[id,{value:"",textContent:"",hidden:false,disabled:false,handlers:{},classList:{toggle(){}},addEventListener(n,f){this.handlers[n]=f;}}]));
 const doc={getElementById:id=>els[id]};
 let calls=[],fail=false,now=0,refreshUser="owner",cloudData=null;
 const response=(status,data,tag=null)=>({status,json:async()=>data,headers:{get:()=>tag}});
 const fetcher=async(url,opt)=>{
  calls.push({url,method:opt.method||"GET"});
  if(fail)throw Error("offline");
  if(url.includes("signInWithPassword"))return response(200,{localId:"owner",idToken:"token",refreshToken:"refresh",expiresIn:"3600"});
  if(url.includes("securetoken"))return response(200,{user_id:refreshUser,id_token:"token2",refresh_token:"refresh2",expires_in:"3600"});
  assert(url.includes("/users/owner/money-v1.json?auth="),"dynamic UID path");
  assert(!opt.method||opt.method==="GET","P2 must not write database");
  return response(200,cloudData,"etag");
 };
 const cloud=make({base:"https://demo.asia-southeast1.firebasedatabase.app",key:"demo",validate:C.validate,fetcher,clock:()=>now});
 mount({doc,cloud});
 const submit=()=>els.cloudLogin.handlers.submit({preventDefault(){}});
 const check=()=>els.cloudCheck.handlers.click();
 const logout=()=>els.cloudLogout.handlers.click();
 assert(!els.cloudConnect.disabled&&els.cloudActions.hidden,"initial UI");
 els.cloudEmail.value="owner@example.test";els.cloudPassword.value="test";
 fail=true;await submit();assert(!els.cloudLogin.hidden&&els.cloudPassword.value===""&&els.cloudActions.hidden,"login failure safe");
 fail=false;els.cloudEmail.value="owner@example.test";els.cloudPassword.value="test";await submit();
 assert(els.cloudLogin.hidden&&!els.cloudActions.hidden&&els.cloudCount.textContent.includes("chưa có"),"login empty cloud");
 const row={id:"x",type:"Chi",amount:26000,category:"Ăn uống",payment:"Tiền mặt",note:"",date:"2026-12-10T00:00:00Z"};
 cloudData={format:1,json:JSON.stringify(C.apply(C.initial(),{kind:"save",row,edit:false}))};
 await check();assert(els.cloudCount.textContent.includes("1 giao dịch"),"read count");
 fail=true;await check();assert(els.cloudCount.textContent===""&&els.cloudStatus.textContent.includes("Không đọc"),"offline clears stale count");fail=false;
 now=3600000;refreshUser="other";await check();assert(els.cloudCount.textContent===""&&els.cloudStatus.textContent.includes("Không đọc"),"refresh UID mismatch");
 logout();assert(!els.cloudLogin.hidden&&els.cloudActions.hidden&&els.cloudCount.textContent==="","logout");
 assert(calls.filter(c=>c.url.includes("firebasedatabase.app")).every(c=>c.method==="GET"),"no DB writes");
 return "PASS P2: login failure, empty Cloud, actual schema count, offline, refresh UID guard, logout, read-only network";
}
testP2(make,mount,C).then(console.log).catch(e=>{console.error(e);process.exitCode=1;});
