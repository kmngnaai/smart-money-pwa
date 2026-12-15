"use strict";
// Developer-only synthetic capability test. No ledger files, prompts, or user data accepted.
const C=require("./core.js"),P=require("./plan.js");
const model="gemini-3.5-flash-lite";
const endpoint="https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent";
function sample(){
 const plan={schema:1,name:"Synthetic developer fixture",start:"2030-01-01",end:"2030-02-28",opening:1000000,target:12000000,items:[{id:"fixture-income",type:"Thu",name:"Synthetic income",date:"2030-01-15",amount:16000000,rowId:null},{id:"fixture-expense",type:"Chi",name:"Synthetic cost",date:"2030-02-15",amount:8000000,rowId:null}],budgets:[]};
 const r=P.report(plan,C.initial(),C,"2030-01-01");
 return {currency:"VND",target:r.target,opening:r.opening,projectedIncome:r.projectedIncome,projectedExpense:r.projectedExpense,projected:r.projected,gap:r.gap};
}
const error=(code,status=null)=>Object.assign(Error(code),{code,status});
function decode(raw,fixture){
 const c=raw?.candidates?.[0];
 if(c?.finishReason!=="STOP"||!Array.isArray(c.content?.parts))throw error("INCOMPLETE_RESPONSE");
 let v;try{v=JSON.parse(c.content.parts.filter(x=>!x.thought&&typeof x.text==="string").map(x=>x.text).join(""));}catch{throw error("INVALID_JSON");}
 if(!v||Object.keys(v).sort().join(",")!=="actions,gap,summary"||v.gap!==fixture.gap||typeof v.summary!=="string"||!v.summary.trim()||v.summary.length>1200||!Array.isArray(v.actions)||v.actions.length<1||v.actions.length>3||v.actions.some(x=>typeof x!=="string"||!x.trim()||x.length>500))throw error("INVALID_OR_INCONSISTENT_OUTPUT");
 return {gap:v.gap,summary:v.summary,actions:v.actions};
}
async function runProbe({apiKey,fetchImpl=globalThis.fetch,signal,clock=Date.now}={}){
 if(typeof apiKey!=="string"||!apiKey.trim()||apiKey.length>512||/[\r\n]/.test(apiKey))throw error("MISSING_OR_INVALID_KEY");
 const fixture=sample(),start=clock();
 const payload={contents:[{role:"user",parts:[{text:"Developer evaluation with fictitious financial figures only. In Vietnamese, briefly explain the savings shortfall and give 1–3 general, conditional budgeting suggestions. Do not invent actual transactions, guarantee returns, recommend investments or change supplied numbers. The gap must equal the supplied gap exactly. All amounts VND. Synthetic fixture: "+JSON.stringify(fixture)}]}],generationConfig:{responseMimeType:"application/json",responseSchema:{type:"OBJECT",properties:{gap:{type:"INTEGER"},summary:{type:"STRING"},actions:{type:"ARRAY",items:{type:"STRING"}}},required:["gap","summary","actions"]},maxOutputTokens:1024}};
 let response;try{response=await fetchImpl(endpoint,{method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":apiKey},body:JSON.stringify(payload),redirect:"error",signal});}catch(e){throw error(e?.name==="TimeoutError"||e?.name==="AbortError"?"TIMEOUT":"NETWORK_ERROR");}
 if(!response.ok){const status=response.status;throw error(status===403?"ACCESS_DENIED":status===429?"QUOTA_OR_RATE_LIMIT":status===503?"SERVICE_UNAVAILABLE":status===401||status===400?"REQUEST_OR_KEY_REJECTED":"HTTP_ERROR",status);}
 let raw;try{raw=await response.json();}catch{throw error("INVALID_RESPONSE");}
 return {ok:true,model,elapsedMs:Math.max(0,clock()-start),fixture,result:decode(raw,fixture)};
}
module.exports={model,endpoint,sample,runProbe};
if(require.main===module){
 if(process.argv.length!==2){console.error("This probe accepts no arguments or private data.");process.exitCode=1;}
 else runProbe({apiKey:process.env.GEMINI_API_KEY,signal:AbortSignal.timeout(30000)}).then(x=>console.log(JSON.stringify(x,null,2))).catch(e=>{console.error(JSON.stringify({ok:false,code:e.code||"PROBE_FAILED",httpStatus:e.status??null}));process.exitCode=1;});
}
