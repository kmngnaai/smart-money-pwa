"use strict";
const makeMoneyCloud=require("./cloud-p1.js");
async function testMoneyCloud(make) {
  const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
  const rejects=async(fn,match)=>{try{await fn();}catch(e){assert(e.message.includes(match),e.message);return;}throw Error("Expected rejection: "+match);};
  const validate=s=>{if(!s||s.schema!==1||!Array.isArray(s.rows))throw Error("Invalid state");return JSON.parse(JSON.stringify(s));};
  const state={schema:1,rows:[{id:"a",amount:1100000}],prefs:{}};
  let data=null,etag="null_etag",writes=0,now=0,wrong=false,race=false,refreshes=0,offline=false,corrupt=false;
  const response=(status,data,tag=null)=>({status,json:async()=>JSON.parse(JSON.stringify(data)),headers:{get:()=>tag}});
  const fetcher=async(url,opt)=>{
    if(offline)throw Error("network");
    if(url.includes("signInWithPassword"))return response(200,{localId:wrong?"other":"owner",idToken:"id",refreshToken:"refresh",expiresIn:"3600"});
    if(url.includes("securetoken")){refreshes++;return response(200,{user_id:"owner",id_token:"new",refresh_token:"refresh2",expires_in:"3600"});}
    assert(url.startsWith("https://demo.asia-southeast1.firebasedatabase.app/users/owner/money-v1.json?auth="),"wrong endpoint");
    if(opt.method==="PUT"){
      writes++;
      if(race||opt.headers["if-match"]!==etag)return response(412,data,etag);
      data=JSON.parse(opt.body);etag="v1";return response(200,data,etag);
    }
    assert(opt.headers["X-Firebase-ETag"]==="true","missing ETag request");
    return response(200,corrupt?{format:99}:data,etag);
  };
  let templateData=null,templateTag="t0",templateWrites=0,templateDeny=false,templateCorrupt=false;
  let categoryData=null,categoryTag="c0",categoryWrites=0;
  const originalFetcher=fetcher;
  const combined=async(url,opt)=>{
    if(url.includes("/custom-category-data-v1.json?")){
      assert(url.startsWith("https://demo.asia-southeast1.firebasedatabase.app/users/owner/custom-category-data-v1.json?auth="),"wrong category endpoint");
      if(opt.method==="PUT"){if(opt.headers["if-match"]!==categoryTag)return response(412,categoryData,categoryTag);categoryData=JSON.parse(opt.body);categoryTag="c1";categoryWrites++;return response(200,categoryData,categoryTag);}
      assert(opt.headers["X-Firebase-ETag"]==="true","missing category ETag");return response(200,categoryData,categoryTag);
    }
    if(!url.includes("/entry-templates-v1.json?"))return originalFetcher(url,opt);
    assert(url.startsWith("https://demo.asia-southeast1.firebasedatabase.app/users/owner/entry-templates-v1.json?auth="),"wrong template endpoint");
    if(templateDeny)return response(403,{});
    if(opt.method==="PUT"){if(opt.headers["if-match"]!==templateTag)return response(412,templateData,templateTag);templateData=JSON.parse(opt.body);templateTag="t1";templateWrites++;return response(200,templateData,templateTag);}
    assert(opt.headers["X-Firebase-ETag"]==="true","missing template ETag");
    return response(200,templateCorrupt?{format:1,json:"null"}:templateData,templateTag);
  };
  const c=make({base:"https://demo.asia-southeast1.firebasedatabase.app",key:"test",uid:"owner",validate,fetcher:combined,clock:()=>now});
  await rejects(()=>c.read(),"login required");
  wrong=true;await rejects(()=>c.signIn("a","b"),"mismatch");wrong=false;
  await c.signIn("a","b");assert((await c.read()).state===null,"empty read");
  await rejects(()=>c.initialUpload({schema:1,rows:[]}),"Empty");assert(writes===0,"empty wrote");
  race=true;await rejects(()=>c.initialUpload(state),"changed");assert(data===null,"race wrote");race=false;
  assert((await c.initialUpload(state)).status==="uploaded","upload");
  assert((await c.initialUpload(state)).status==="already-present","idempotence");
  const before=writes;
  await rejects(()=>c.initialUpload({schema:1,rows:[{id:"b"}]}),"different");
  assert(writes===before,"existing overwritten");
  now=3600000;await c.read();assert(refreshes===1,"refresh");
  corrupt=true;await rejects(()=>c.read(),"Unknown");corrupt=false;
  offline=true;await rejects(()=>c.read(),"network");offline=false;
  const ledger=JSON.stringify(data),ledgerWrites=writes;
  await rejects(()=>c.readTemplates("other"),"mismatch");
  assert((await c.readTemplates("owner")).rows===null,"empty template read");
  templateDeny=true;await rejects(()=>c.readTemplates("owner"),"403");templateDeny=false;
  templateCorrupt=true;await rejects(()=>c.readTemplates("owner"),"Invalid template Cloud payload");templateCorrupt=false;
  await rejects(()=>c.writeTemplates("owner",[],"stale"),"thay đổi");
  await c.writeTemplates("owner",[{id:"synthetic"}],"t0");assert(templateWrites===1,"template write");
  assert((await c.readTemplates("owner")).rows[0].id==="synthetic","template readback");
  assert(JSON.stringify(data)===ledger&&writes===ledgerWrites,"ledger unchanged by template transport");
  await rejects(()=>c.readCategories("other"),"mismatch");assert((await c.readCategories("owner")).data===null,"empty category read");
  await rejects(()=>c.writeCategories("owner",{},"stale"),"thay đổi");await c.writeCategories("owner",{catalog:[],links:[],customTemplates:[]},"c0");assert(categoryWrites===1,"category write");assert((await c.readCategories("owner")).data.catalog.length===0,"category readback");assert(JSON.stringify(data)===ledger&&writes===ledgerWrites&&templateWrites===1,"legacy paths unchanged");
  c.signOut();await rejects(()=>c.read(),"login required");await rejects(()=>c.readTemplates("owner"),"mismatch");
  return "PASS: login guard, UID mismatch, empty read, empty upload guard, ETag conflict, initial upload/readback, idempotence, existing-data guard, refresh, invalid format, network failure, sign-out";
}
testMoneyCloud(makeMoneyCloud).then(console.log).catch(e=>{console.error(e);process.exitCode=1;});
