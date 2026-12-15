"use strict";
const A=require("node:assert/strict"),{runProbe,model,endpoint,sample}=require("./gemini-probe.cjs");
(async()=>{
 const f=sample();A.equal(f.projected,9000000);A.equal(f.gap,3000000);
 const reply=(v,finishReason="STOP")=>({ok:true,json:async()=>({candidates:[{finishReason,content:{parts:[{thought:true,text:"ignored"},{text:JSON.stringify(v)}]}}]})});
 const answer={gap:f.gap,summary:"Synthetic summary",actions:["Conditional suggestion"]};
 let calls=0;const result=await runProbe({apiKey:"mock-secret",clock:()=>10,fetchImpl:async(url,opt)=>{calls++;A.equal(url,endpoint);A.equal(opt.headers["x-goog-api-key"],"mock-secret");A.equal(opt.redirect,"error");A.equal(opt.method,"POST");const body=JSON.parse(opt.body);A.ok(body.contents[0].parts[0].text.includes(JSON.stringify(f)));A.ok(!opt.body.includes("mock-secret"));return reply(answer);}});
 A.equal(calls,1);A.equal(result.model,model);A.deepEqual(result.result,answer);A.ok(!JSON.stringify(result).includes("mock-secret"));
 await A.rejects(runProbe({apiKey:"",fetchImpl:async()=>{throw Error("must not call");}}),{code:"MISSING_OR_INVALID_KEY"});
 for(const [status,code] of [[403,"ACCESS_DENIED"],[429,"QUOTA_OR_RATE_LIMIT"],[503,"SERVICE_UNAVAILABLE"],[400,"REQUEST_OR_KEY_REJECTED"]])await A.rejects(runProbe({apiKey:"mock-secret",fetchImpl:async()=>({ok:false,status,json:async()=>{throw Error("must not read error body");}})}),{code,status});
 await A.rejects(runProbe({apiKey:"mock-secret",fetchImpl:async()=>reply({...answer,gap:1})}),{code:"INVALID_OR_INCONSISTENT_OUTPUT"});
 await A.rejects(runProbe({apiKey:"mock-secret",fetchImpl:async()=>reply(answer,"MAX_TOKENS")}),{code:"INCOMPLETE_RESPONSE"});
 await A.rejects(runProbe({apiKey:"mock-secret",fetchImpl:async()=>{throw Object.assign(Error("mock-secret"),{name:"TimeoutError"});}}),{code:"TIMEOUT",message:"TIMEOUT"});
 console.log("PASS Gemini synthetic probe: exact report gap, one request, key not logged, structured output and HTTP/error guards; no network");
})().catch(e=>{console.error(e);process.exitCode=1;});
