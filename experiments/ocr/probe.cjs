"use strict";
// Test-only, isolated origin. No application ledger, Firebase, SW, or real images.
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),http=require("node:http");
const {chromium,webkit}=require("playwright");
const root=path.resolve(__dirname,"../..","node_modules");
const modulePath=(name,...parts)=>path.join(root,name,...parts);
const engine=process.env.BROWSER||"chromium";
assert.ok(["chromium","webkit"].includes(engine),"Unknown browser");
const csp="default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'none'";
const files=new Map([
 ["/tesseract.min.js",modulePath("tesseract.js","dist","tesseract.min.js")],
 ["/worker.min.js",modulePath("tesseract.js","dist","worker.min.js")]
]);
const core=modulePath("tesseract.js-core");
for(const f of fs.readdirSync(core))if(/^tesseract-core.*\.(wasm|js)$/.test(f))files.set("/core/"+f,path.join(core,f));
assert.ok([...files.keys()].some(k=>k.startsWith("/core/")),"Missing core assets");
for(const lang of ["vie","eng"]){
 const dir=modulePath("@tesseract.js-data/"+lang);
 const candidates=fs.readdirSync(dir,{recursive:true}).filter(f=>path.basename(f)===lang+".traineddata.gz");
 const picked=candidates.find(f=>f.includes("4.0.0_best_int"))||candidates.find(f=>f.includes("4.0.0"))||candidates[0];
 assert.ok(picked,"Missing "+lang+" traineddata");
 files.set("/lang/"+lang+".traineddata.gz",path.join(dir,picked));
}
for(const f of files.values())assert.ok(fs.statSync(f).isFile(),"Missing asset");
const browserModules=new Map([["/vcb-parser.js",["VCBParser","vcb-parser.cjs"]],["/vcb-layout.js",["VCBLayout","vcb-layout.cjs"]],["/vcb-evidence.js",["VCBEvidence","vcb-evidence.cjs"]],["/vcb-pipeline.js",["VCBPipeline","vcb-pipeline.cjs"]]]);
const unexpected=[],hits=[];
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,"http://127.0.0.1"),p=url.pathname;
 res.setHeader("Content-Security-Policy",csp);
 res.setHeader("Cache-Control","no-store");
 res.setHeader("X-Content-Type-Options","nosniff");
 if(req.method!=="GET"){unexpected.push(req.method+" "+p);res.writeHead(405).end();return;}
 if(p==="/"){res.setHeader("Content-Type","text/html; charset=utf-8");res.end('<!doctype html><meta charset="utf-8"><title>Private-free OCR probe</title><script src="/tesseract.min.js"></script><script src="/vcb-parser.js"></script><script src="/vcb-layout.js"></script><script src="/vcb-evidence.js"></script><script src="/vcb-pipeline.js"></script><script src="/vcb-fixture.js"></script>');return;}
 if(p==="/favicon.ico"){res.writeHead(204).end();return;}
 if(browserModules.has(p)){const [name,file]=browserModules.get(p);res.setHeader("Content-Type","text/javascript; charset=utf-8");res.end("window."+name+"=(function(){const module={exports:{}};\n"+fs.readFileSync(path.join(__dirname,file),"utf8")+"\nreturn module.exports;})();");return;}
 if(p==="/vcb-fixture.js"){res.setHeader("Content-Type","text/javascript; charset=utf-8");res.end(fs.readFileSync(path.join(__dirname,"vcb-fixture.js"),"utf8"));return;}
 const f=files.get(p);
 if(!f){unexpected.push(p);res.writeHead(404).end();return;}
 hits.push(p);
 res.setHeader("Content-Type",p.endsWith(".wasm")?"application/wasm":p.endsWith(".js")?"text/javascript; charset=utf-8":"application/octet-stream");
 fs.createReadStream(f).pipe(res);
});
(async()=>{
 let browser,timer;
 try{
  await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
  const origin="http://127.0.0.1:"+server.address().port;
  browser=await ({chromium,webkit})[engine].launch();
  const context=await browser.newContext(),external=[],errors=[];
  await context.route("**/*",route=>{
   const u=route.request().url();
   if(new URL(u).origin===origin)return route.continue();
   external.push(u);return route.abort();
  });
  const page=await context.newPage();
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto(origin);
  const result=await Promise.race([page.evaluate(async()=>{
   const start=performance.now();
   const worker=await Tesseract.createWorker(["vie","eng"],1,{
    workerPath:location.origin+"/worker.min.js",
    corePath:location.origin+"/core",
    langPath:location.origin+"/lang",
    workerBlobURL:false,cacheMethod:"none",gzip:true
   });
   const startupMs=Math.round(performance.now()-start);
   try{
    await worker.setParameters({tessedit_pageseg_mode:"6"});
    const results=[];
    for(const value of ["125,000","730,000"]){
     const canvas=document.createElement("canvas");canvas.width=1000;canvas.height=300;
     const ctx=canvas.getContext("2d");ctx.fillStyle="white";ctx.fillRect(0,0,1000,300);
     ctx.fillStyle="black";ctx.font="bold 56px sans-serif";ctx.fillText("DEMO TEST",35,85);
     ctx.fillText(value+" VND",35,180);
     const t=performance.now(),r=await worker.recognize(canvas);
     results.push({text:r.data.text,confidence:r.data.confidence,ms:Math.round(performance.now()-t)});
    }
    const pipeline=await window.runVcbPipelineProbe(worker);
    return {startupMs,results,pipeline};
   }finally{await worker.terminate();}
  }),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("OCR probe timed out")),180000);})]);
  assert.equal(result.results.length,2);
  for(const [i,amount] of ["125,000","730,000"].entries()){
   const output=result.results[i].text.replace(/\s+/g," ");
   assert.ok(output.includes(amount),engine+" synthetic amount mismatch: "+output);
   assert.ok(output.includes("VND"),engine+" synthetic currency mismatch");
   assert.ok(Number.isFinite(result.results[i].confidence));
  }
  const {history,receipt,evidence}=result.pipeline;
  const receiptProbe=evidence.find(x=>x.kind==="receipt")?.input;
  for(const key of ["targetedAmount","targetedStatus","targetedRecipient","targetedTransfer"])assert.ok(Array.isArray(receiptProbe?.[key])&&receiptProbe[key].length===2&&receiptProbe[key].every(s=>typeof s==="string"),"Receipt diagnostic crop "+key);
  // This runner creates synthetic images only; never log evidence from user images.
  console.log("SYNTHETIC_EVIDENCE "+JSON.stringify(evidence));
  assert.equal(history.rows.length,2,"History layout rows");
  assert.deepEqual(history.rows.map(r=>r.amount),[125000,730000],"History exact signed amounts");
  assert.deepEqual(history.rows.map(r=>r.direction),["out","out"]);
  assert.deepEqual(history.rows.map(r=>r.bankId),["90000000001","90000000002"],"History exact corroborated IDs");
  assert.deepEqual(history.rows.map(r=>r.reference),["1234-56789","1234-56790"],"History exact references");
  assert.deepEqual(history.rows.map(r=>r.when?.time),["09:10:11","09:10:12"]);
  assert.ok(history.rows.every(r=>r.identitySupported&&r.requiresReview),"History evidence gate: "+JSON.stringify(history.rows.map(r=>r.issues)));
  assert.equal(receipt.rows.length,1);
  const r=receipt.rows[0];assert.equal(r.amount,125000,"Receipt exact amount");assert.equal(r.bankId,"90000000003","Receipt exact ID");assert.equal(r.when?.date,"2026-02-08");assert.equal(r.direction,"out");assert.ok(r.identitySupported&&r.requiresReview,"Receipt gate: "+JSON.stringify(r.issues));
  assert.ok(r.reviewFields&&r.reviewFields.requiresReview&&r.reviewFields.identitySupported===false,"Review suggestions must not assert identity");
  const {cashHistory,cashReceipt,cashEvidence,cashCalls}=result.pipeline;
  assert.deepEqual(cashHistory.rows.map(r=>r.amount),[125000,730000],"Cash-only exact signed amounts");
  assert.deepEqual(cashHistory.rows.map(r=>r.direction),["out","out"]);
  assert.deepEqual(cashHistory.rows.map(r=>r.when?.time),["09:10:11","09:10:12"]);
  assert.equal(cashReceipt.rows.length,1);
  assert.ok([...cashHistory.rows,...cashReceipt.rows].every(r=>r.bankId===null&&r.reference===null&&!r.identitySupported&&r.requiresReview));
  assert.ok(cashEvidence.every(x=>!Object.hasOwn(x.input,"id")&&!Object.hasOwn(x.input,"numericId")&&!Object.hasOwn(x.input,"reference")));
  assert.equal(cashCalls,26,"Two history rows x 7 calls plus receipt x 12 calls");
  console.log("PASS cash-only four-field pipeline skips identity crops; 26 synthetic OCR calls");
  console.log("PASS synthetic PNG decode -> layout -> local OCR -> parser/evidence (history + receipt, review only)");
  assert.deepEqual(external,[],"External browser requests");
  assert.deepEqual(unexpected,[],"Unexpected local requests");
  assert.deepEqual(errors,[],"Browser page errors");
  assert.ok(hits.includes("/worker.min.js")&&hits.some(p=>p.startsWith("/core/"))&&hits.includes("/lang/vie.traineddata.gz")&&hits.includes("/lang/eng.traineddata.gz"),"Missing local OCR asset requests");
  console.log(JSON.stringify({engine,startupMs:result.startupMs,recognition:result.results.map(({ms,confidence})=>({ms,confidence})),assetRequests:hits.length,externalRequests:external.length}));
  console.log("PASS isolated synthetic browser OCR; not real-bank parsing or iPhone acceptance");
 }finally{clearTimeout(timer);if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1;});
