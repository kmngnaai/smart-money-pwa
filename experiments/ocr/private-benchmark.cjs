"use strict";
// Local-only, read-only OCR measurement. Never invoke this runner in GitHub Actions.
const fs=require("node:fs"),path=require("node:path"),http=require("node:http"),crypto=require("node:crypto"),assert=require("node:assert/strict");
const root=fs.realpathSync(path.resolve(__dirname,"../.."));
const fields=["amount","direction","bankId","reference","date","time"];
function score(expected,actual){
 const metrics=Object.fromEntries(fields.map(k=>[k,{expected:0,compared:0,exact:0}]));
 const sameCount=expected.length===actual.length;
 for(let i=0;i<expected.length;i++)for(const k of fields){
  if(!Object.hasOwn(expected[i],k)||expected[i][k]===null)continue;
  const m=metrics[k];m.expected++;
  if(sameCount){m.compared++;const a=k==="date"||k==="time"?actual[i].when?.[k]:actual[i][k];if(a===expected[i][k])m.exact++;}
 }
 return {sameCount,metrics};
}
// Diagnostics contain counts only; never expose actual/expected values or raw OCR.
const issueCodes=new Set(["BANK_ID","DATE","REFERENCE","AMOUNT","NUMERIC_ID","SUCCESS","DIRECTION"].flatMap(x=>[x+"_CONFLICT",x+"_UNCONFIRMED"]).concat(["EDGE_OR_CROPPED","AMBIGUOUS_LAYOUT","MISSING_EVIDENCE_GROUP"]));
function diagnose(expected,actual){
 const issues={},fieldsStatus=Object.fromEntries(fields.map(k=>[k,{missing:0,wrong:0,exact:0,uncompared:0}]));
 for(const row of actual)for(const code of new Set(row.issues??[])){
  const safe=issueCodes.has(code)?code:"OTHER";
  issues[safe]=(issues[safe]??0)+1;
 }
 const sameCount=Array.isArray(expected)&&expected.length===actual.length;
 if(Array.isArray(expected))for(let i=0;i<expected.length;i++)for(const k of fields){
  if(!Object.hasOwn(expected[i],k)||expected[i][k]===null)continue;
  const m=fieldsStatus[k];
  if(!sameCount){m.uncompared++;continue;}
  const a=k==="date"||k==="time"?actual[i].when?.[k]:actual[i][k];
  if(a===null||a===undefined||a==="")m.missing++;
  else if(a===expected[i][k])m.exact++;
  else m.wrong++;
 }
 return {issues,fieldsStatus,scoredByPosition:sameCount};
}
// Evaluate each amount read against local truth; emit only fixed counters.
function amountPassScores(expected,actual,reads){
 const names=["originalGray","originalThreshold","expandedPaddedLine"],out=Object.fromEntries(names.map(k=>[k,{exact:0,wrong:0,missing:0,uncompared:0}]));
 const same=Array.isArray(expected)&&expected.length===actual.length&&reads.length===actual.length;
 if(!Array.isArray(expected))return out;
 for(let i=0;i<expected.length;i++){
  const x=expected[i];if(x.amount===null||!Object.hasOwn(x,"amount"))continue;
  for(const [j,name] of names.entries()){
   const s=out[name];if(!same){s.uncompared++;continue;}
   const value=reads[i]?.[j];
   if(!value)s.missing++;
   else if(value.amount===x.amount&&(!Object.hasOwn(x,"direction")||x.direction===null||value.direction===x.direction))s.exact++;
   else s.wrong++;
  }
 }
 return out;
}
// Fixed per-pass counters; status reports recognized success only, not inferred truth.
const receiptFields={amountFull:"amount",amountHeadline:"amount",amountTargeted:"amount",bankIdFull:"bankId",bankIdLabelled:"bankId",bankIdNumeric:"bankId",dateFull:"date",dateHeadline:"date",timeFull:"time",timeHeadline:"time",directionFull:"direction",directionTargeted:"direction"};
function receiptPassScores(expected,actual,reads){
 const same=Array.isArray(expected)&&expected.length===1&&actual.length===1,truth=same?expected[0]:null,out={};
 for(const [key,field] of Object.entries(receiptFields)){
  out[key]=Array.from({length:2},(_,i)=>{
   const value=reads?.[key]?.[i];
   return !truth||!Object.hasOwn(truth,field)||truth[field]===null?"uncompared":value===null||value===undefined||value===""?"missing":value===truth[field]?"exact":"wrong";
  });
 }
 for(const key of ["statusFull","statusHeadline","statusTargeted"])out[key]=Array.from({length:2},(_,i)=>reads?.[key]?.[i]==="success"?"recognized_success":"unconfirmed");
 return out;
}
function outside(p){const r=fs.realpathSync(p),rel=path.relative(root,r);assert.ok(rel===".."||rel.startsWith(".."+path.sep)||path.isAbsolute(rel),"Private files must be outside checkout");return r;}
function sha(p){return crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");}
function deadline(p,ms){let timer;return Promise.race([p,new Promise((_,bad)=>{timer=setTimeout(()=>bad(Error("Timeout")),ms);})]).finally(()=>clearTimeout(timer));}
function scanIndices(inputs,scope){
 assert.ok(["all","receipt"].includes(scope),"Invalid benchmark scope");
 const indices=inputs.map((_,i)=>i).filter(i=>scope==="all"||inputs[i].kind==="receipt");
 if(scope==="receipt")assert.equal(indices.length,1,"Expected one receipt");
 return indices;
}
function receiptReviewScores(expected,actual){
 const view=actual.map(row=>row.reviewFields||{});
 const report=diagnose(expected,view);
 return {fieldsStatus:report.fieldsStatus,scoredByPosition:report.scoredByPosition,optionCount:actual.reduce((n,row)=>n+(row.reviewFields?.bankIdOptions?.length||0),0)};
}
async function run(){
 let stage="preflight",server,browser;
 try{
  assert.ok(!process.env.CI&&!process.env.GITHUB_ACTIONS,"Local-only runner");
  const [manifestPath,variant,engine="chromium",modelDir]=process.argv.slice(2);
  assert.ok(manifestPath&&["tess-int","tess-fast","tess-best"].includes(variant)&&["chromium","webkit"].includes(engine),"Usage");
  const mp=outside(manifestPath),manifest=JSON.parse(fs.readFileSync(mp,"utf8"));
  assert.ok(Array.isArray(manifest.images)&&manifest.images.length===4&&manifest.images.filter(x=>x.kind==="history").length===3&&manifest.images.filter(x=>x.kind==="receipt").length===1,"Expected three history and one receipt");
  const inputs=manifest.images.map(x=>{
   const file=outside(path.resolve(path.dirname(mp),x.file)),ext=path.extname(file).toLowerCase(),mime={".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".webp":"image/webp"}[ext];
   assert.ok(mime&&fs.statSync(file).isFile()&&fs.statSync(file).size<=15*1024*1024,"Unsupported image");
   if(x.expected!==undefined)assert.ok(Array.isArray(x.expected)&&x.expected.every(r=>r&&typeof r==="object"&&!Array.isArray(r)),"Invalid reference rows");
   return {file,mime,kind:x.kind,expected:x.expected};
  });
  assert.equal(new Set(inputs.map(x=>x.file)).size,4,"Duplicate input files");
  const mods=path.join(root,"node_modules"),files=new Map(),modelHashes={};
  const add=(url,file)=>{assert.ok(fs.statSync(file).isFile(),"Missing asset");files.set(url,file);};
  add("/tesseract.min.js",path.join(mods,"tesseract.js/dist/tesseract.min.js"));
  add("/worker.min.js",path.join(mods,"tesseract.js/dist/worker.min.js"));
  const core=path.join(mods,"tesseract.js-core");for(const f of fs.readdirSync(core))if(/^tesseract-core.*\.(wasm|js)$/.test(f))add("/core/"+f,path.join(core,f));
  for(const lang of ["vie","eng"]){
   const p=variant==="tess-int"?path.join(mods,"@tesseract.js-data",lang,"4.0.0_best_int",lang+".traineddata.gz"):path.join(outside(modelDir),lang+".traineddata.gz");
   add("/lang/"+lang+".traineddata.gz",p);modelHashes[lang]=sha(p);
  }
  const modules=new Map([["/vcb-parser.js","VCBParser"],["/vcb-layout.js","VCBLayout"],["/vcb-evidence.js","VCBEvidence"],["/vcb-pipeline.js","VCBPipeline"]]);
  const csp="default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'none'";
  let rejected=0,external=0,pageErrors=0;
  server=http.createServer((req,res)=>{
   const p=new URL(req.url,"http://127.0.0.1").pathname;
   res.setHeader("Content-Security-Policy",csp);res.setHeader("Cache-Control","no-store");res.setHeader("X-Content-Type-Options","nosniff");
   if(req.method!=="GET"){rejected++;res.writeHead(405).end();return;}
   if(p==="/"){res.setHeader("Content-Type","text/html; charset=utf-8");res.end('<!doctype html><meta charset="utf-8"><script src="/tesseract.min.js"></script>'+[...modules.keys()].map(x=>'<script src="'+x+'"></script>').join(""));return;}
   if(p==="/favicon.ico"){res.writeHead(204).end();return;}
   if(modules.has(p)){res.setHeader("Content-Type","text/javascript; charset=utf-8");res.end("window."+modules.get(p)+"=(function(){const module={exports:{}};\n"+fs.readFileSync(path.join(__dirname,p.slice(1).replace(/\.js$/,".cjs")),"utf8")+"\nreturn module.exports;})();");return;}
   const file=files.get(p);if(!file){rejected++;res.writeHead(404).end();return;}
   res.setHeader("Content-Type",p.endsWith(".wasm")?"application/wasm":p.endsWith(".js")?"text/javascript; charset=utf-8":"application/octet-stream");fs.createReadStream(file).pipe(res);
  });
  stage="browser-init";
  await new Promise((ok,bad)=>{server.once("error",bad);server.listen(0,"127.0.0.1",ok);});
  const origin="http://127.0.0.1:"+server.address().port,{chromium,webkit}=require("playwright");
  browser=await ({chromium,webkit})[engine].launch();
  const context=await browser.newContext({serviceWorkers:"block"});
  await context.route("**/*",route=>{const req=route.request();if(new URL(req.url()).origin===origin&&req.method()==="GET")return route.continue();external++;return route.abort();});
  const page=await context.newPage();page.on("pageerror",()=>pageErrors++);
  await page.goto(origin);
  const startupMs=await deadline(page.evaluate(async()=>{
   const t=performance.now();window.privateWorker=await Tesseract.createWorker(["vie","eng"],1,{workerPath:location.origin+"/worker.min.js",corePath:location.origin+"/core",langPath:location.origin+"/lang",workerBlobURL:false,cacheMethod:"none",gzip:true});return Math.round(performance.now()-t);
  }),120000);
  const scope=process.env.SM_BENCH_SCOPE||"all",indices=scanIndices(inputs,scope);
  const reviewOut=process.env.SM_REVIEW_OUT||null;
  if(reviewOut){assert.equal(scope,"all","Review requires all images");const parent=outside(path.dirname(path.resolve(reviewOut)));assert.equal(path.extname(reviewOut).toLowerCase(),".html");assert.equal(path.dirname(path.resolve(reviewOut)),parent,"Review path must be direct outside checkout");}
  const cashOnly=process.env.SM_CASH_ONLY==="1";
  if(cashOnly)assert.ok(reviewOut,"Cash-only mode requires local review export");
  const results=[],reviewImages=[];
  for(let round=0;round<(reviewOut?1:2);round++)for(const index of indices){
   stage="scan-"+(index+1);
   const x=inputs[index];
   // Playwright passes bytes directly to the local page; no image HTTP endpoint.
   const r=await deadline(page.evaluate(async({base64,mime,kind,cashOnly})=>{
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0)),blob=new Blob([bytes],{type:mime});
    const reads=[];let receiptReads=null;const evidence=VCBEvidence(VCBParser);const pipeline=VCBPipeline(VCBLayout,evidence,{receiptProbe:true,cashOnly,onEvidence:(type,input)=>{if(type==="history")reads.push([...input.amount,...input.amountCheck].map(s=>VCBParser.amount(s)));else if(type==="receipt")receiptReads=evidence.receiptProbeValues(input);}}),t=performance.now(),result=await pipeline.scan(blob,kind,window.privateWorker);
    return {ms:Math.round(performance.now()-t),rows:result.rows,warnings:result.warnings,reads,receiptReads};
   },{base64:fs.readFileSync(x.file).toString("base64"),mime:x.mime,kind:x.kind,cashOnly}),240000);
   if(reviewOut)reviewImages.push({kind:x.kind,dataUrl:"data:"+x.mime+";base64,"+fs.readFileSync(x.file).toString("base64"),rows:r.rows});
   const expected=cashOnly&&x.expected?x.expected.map(({amount,direction,date,time})=>({amount,direction,date,time})).map(o=>Object.fromEntries(Object.entries(o).filter(([,v])=>v!==undefined))):x.expected;
   const metrics=expected?score(expected,r.rows):null;
   results.push({round,index:index+1,kind:x.kind,ms:r.ms,observations:r.rows.length,hold:r.rows.filter(y=>!y.identitySupported).length,review:r.rows.filter(y=>y.requiresReview).length,scoring:metrics,warnings:r.warnings.length,diagnostics:diagnose(expected,r.rows),...(x.kind==="history"?{amountPassScores:amountPassScores(x.expected,r.rows,r.reads)}:{receiptPassScores:receiptPassScores(expected,r.rows,r.receiptReads),receiptReviewScores:receiptReviewScores(expected,r.rows)})});
  }
  stage="privacy-gate";
  await deadline(page.evaluate(()=>window.privateWorker.terminate()),15000);
  assert.equal(external+rejected+pageErrors,0,"Privacy or runtime gate failure");
  if(reviewOut){stage="local-review-export";const {renderReview}=require("./vcb-local-review.cjs");fs.writeFileSync(reviewOut,renderReview(reviewImages),{flag:"wx",mode:0o600});}
  // Aggregate only: no paths, account details, image hashes, OCR text, amounts, dates or IDs.
  console.log(JSON.stringify({engine,variant,scope,cashOnly,reviewExported:!!reviewOut,modelHashes,startupMs,externalRequests:external,rejectedRequests:rejected,pageErrors,results,acceptance:"MEASUREMENT_ONLY_NO_DEDUP"},null,2));
 }catch(e){console.error("PRIVATE_BENCHMARK_BLOCKED stage="+stage+" (no private exception detail printed)");process.exitCode=1;}
 finally{if(browser)await browser.close();if(server?.listening)await new Promise(ok=>server.close(ok));}
}
module.exports={score,diagnose,amountPassScores,receiptPassScores,scanIndices,receiptReviewScores};
if(require.main===module)run();
