"use strict";
// Real service worker + IndexedDB upgrade from the exact production baseline. No Firebase writes.
const assert=require("node:assert/strict"),http=require("node:http"),fs=require("node:fs"),path=require("node:path"),{chromium,webkit}=require("playwright");
const old=path.resolve(process.env.BASELINE_DIR||""),current=__dirname;
if(!process.env.BASELINE_DIR||old===current)throw Error("BASELINE_DIR must be the extracted V1.1.1 tree");
let root=old;const baseline=process.env.BASELINE_VERSION||"1.1.1",oldCache="smart-money-pwa-static-"+(baseline==="1.2"?"1.2.0":baseline);
const types={".html":"text/html",".js":"application/javascript",".css":"text/css",".png":"image/png",".webmanifest":"application/manifest+json"};
const server=http.createServer((req,res)=>{const u=new URL(req.url,"http://localhost");if(u.pathname==="/observer"){res.setHeader("Content-Type","text/html");res.setHeader("Cache-Control","no-store");res.end("<!doctype html><title>Upgrade observer</title>");return;}if(!u.pathname.startsWith("/app/")){res.writeHead(404).end();return;}const relative=u.pathname.slice(4),f=path.resolve(root,"."+ (relative==="/"?"/index.html":relative));if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404).end();return;}res.setHeader("Content-Type",types[path.extname(f)]||"application/octet-stream");res.setHeader("Cache-Control","no-store");res.end(fs.readFileSync(f));});
async function main(){
 await new Promise(r=>server.listen(0,"127.0.0.1",r));const host="http://127.0.0.1:"+server.address().port,origin=host+"/app";
 const engine=process.env.BROWSER==="webkit"?webkit:chromium,browser=await engine.launch({headless:true});
 const context=await browser.newContext({viewport:{width:430,height:932},isMobile:true,hasTouch:true,serviceWorkers:"allow"});
 let external=0;await context.route("https://**/*",async r=>{external++;await r.abort();});
 const snapshot=p=>p.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.open("smart-money-pwa-v1",1);r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,t=db.transaction("app"),q=t.objectStore("app").get("state");t.oncomplete=()=>{db.close();resolve(q.result);};t.onabort=()=>{db.close();reject(t.error);};};}));
 const controlled=p=>p.waitForFunction(()=>!!navigator.serviceWorker.controller);
 const tab=(p,t)=>p.locator('[data-tab="'+t+'"]').click();
 async function add(p,type,keys,note){await tab(p,"entry");await p.locator('[data-type="'+type+'"]').click();await p.locator("#note").fill(note);if(await p.locator("#keypad").count()){for(const k of keys)await p.locator('[data-key="'+k+'"]').click();}else await p.locator("#amount").fill(keys.join("").toLowerCase());await p.locator("#save").click();await p.waitForFunction(()=>document.getElementById("amount").value==="");}
 try{
  let p=await context.newPage();await p.goto(origin+"/");await p.waitForFunction(v=>document.getElementById("status").textContent==="Lưu trên thiết bị · V"+v,baseline);await controlled(p);
  await add(p,"Chi",["2","5","K"],"synthetic expense");await add(p,"Thu",["1","M"],"synthetic income");
  const before=await snapshot(p);assert.equal(before.rows.length,2);assert.equal(before.rows.reduce((s,r)=>s+r.amount,0),1025000);
  if((baseline==="1.3.0-p2"||baseline==="1.3.0-p2b1"||baseline==="1.3.0-p2b2"||baseline==="1.4.0-p0-ui"||baseline==="1.4.0")){
   await p.locator('[data-type="Chi"]').click();if(await p.locator("#keypad").count()){await p.locator('[data-key="3"]').click();await p.locator('[data-key="K"]').click();}else await p.locator("#amount").fill("3k");await p.locator("#templatePanel summary").click();await p.locator("#templateName").fill("existing template");await p.locator("#templateAdd").click();await p.waitForFunction(()=>document.getElementById("templateSelect").value!=="");
   assert.deepEqual(await snapshot(p),before);
  }
  assert.ok((await p.evaluate(()=>caches.keys())).includes(oldCache));
  const observer=await context.newPage();await observer.goto(host+"/observer");assert.equal(await observer.evaluate(()=>navigator.serviceWorker.controller),null);
  await observer.evaluate(async scope=>{const r=await navigator.serviceWorker.getRegistration(scope);window.oldWorker=r.active;},origin+"/");
  root=current;await p.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update();});
  await p.waitForFunction(async()=>{const r=await navigator.serviceWorker.getRegistration();return !!r.waiting;},{},{timeout:30000});
  // The old client remains on its old cache until closed; no skipWaiting.
  await p.reload();await p.waitForFunction(v=>document.getElementById("status").textContent==="Lưu trên thiết bị · V"+v,baseline);
  await p.close();
  // Observe from outside the app scope. Opening an app document during
  // activation can start another old client and re-register its worker.
  await observer.waitForFunction(async ({scope,oldCache})=>{
   const r=await navigator.serviceWorker.getRegistration(scope);
   return window.oldWorker?.state==="redundant"&&r?.active?.state==="activated"&&!r.waiting&&!r.installing&&(await caches.keys()).includes("smart-money-pwa-static-1.5.0-p6fast")&&!(await caches.keys()).includes(oldCache);
  },{scope:origin+"/",oldCache},{timeout:30000});
  p=await context.newPage();await p.goto(origin+"/?after-activation=1");await controlled(p);await p.waitForFunction(()=>window.MoneySyncStore?.ready());
  const actual=await p.locator("#status").textContent();
  if(actual!=="Lưu trên thiết bị · V1.5.0-p6fast"){
   console.error("Upgrade diagnostics",await p.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration(),keys=await caches.keys(),cache=await caches.open("smart-money-pwa-static-1.5.0-p6fast"),cached=await cache.match("./app.js"),served=await fetch("./app.js");const version=s=>s.match(/Lưu trên thiết bị · V[^"]+/)?.[0];return {keys,active:r.active?.state,controller:navigator.serviceWorker.controller?.state,cached:cached?version(await cached.text()):null,served:version(await served.text())};}));
  }
  assert.equal(actual,"Lưu trên thiết bị · V1.5.0-p6fast");assert.ok(!(await p.evaluate(()=>caches.keys())).includes(oldCache));await observer.close();assert.deepEqual(await snapshot(p),before);
  if((baseline==="1.3.0-p2"||baseline==="1.3.0-p2b1"||baseline==="1.3.0-p2b2"||baseline==="1.4.0-p0-ui"||baseline==="1.4.0")){await p.locator("#templatePanel summary").click();await p.locator("#templateSelect").selectOption({label:"existing template · Chi · 3.000 đ"});await p.locator("#templateLoad").click();assert.equal(await p.locator("#amount").inputValue(),"3000");assert.deepEqual(await snapshot(p),before);await p.locator("#amount").fill("");}
  await tab(p,"settings");assert.equal(await p.locator("#cloudStatus").textContent(),"Chưa đăng nhập.");assert.equal(await p.locator("#keypadSide").count(),0);
  console.log("PASS exact V"+baseline+" state after worker activation");
  // Stop the origin itself. WebKit's Playwright offline emulation returned an internal
  // navigation error; this tests the actual worker cache without relying on that emulation.
  await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
  if(process.env.BROWSER!=="webkit")await context.setOffline(true);
  await p.goto(origin+"/?offline=1");await p.waitForFunction(()=>window.MoneySyncStore?.ready());await controlled(p);assert.deepEqual(await snapshot(p),before);
  await tab(p,"history");await p.locator("#bankReview summary").click();
  const groups=[{key:"offline-fixture",amount:987654,direction:"out",when:{date:"2026-01-01",time:"09:10:11"}}];
  await p.locator("#bankImport").setInputFiles({name:"review.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({format:"smart-money-bank-review-v1",groups}))});
  await p.locator('[data-bank-key="offline-fixture"]').waitFor();
  assert.equal(await p.locator('[data-bank-key="offline-fixture"]').getAttribute("data-bank-status"),"NOT_FOUND");
  await p.reload();await p.waitForFunction(()=>window.MoneySyncStore?.ready());await tab(p,"history");await p.locator("#bankReview summary").click();await p.locator('[data-bank-key="offline-fixture"][data-bank-status="NOT_FOUND"]').waitFor();
  assert.deepEqual(await snapshot(p),before);
  await tab(p,"entry");await p.locator('[data-type="Chi"]').click();await p.locator("#amount").fill("5k");await p.locator("#templatePanel summary").click();await p.locator("#templateName").fill("offline template");await p.locator("#templateAdd").click();await p.waitForFunction(()=>document.getElementById("templateSelect").value!=="");assert.deepEqual(await snapshot(p),before);
  await p.goto(origin+"/?offline=template");await p.waitForFunction(()=>window.MoneySyncStore?.ready());await p.locator("#templatePanel summary").click();await p.locator("#templateSelect").selectOption({label:"offline template · Chi · 5.000 đ"});await p.locator("#templateLoad").click();assert.equal(await p.locator("#amount").inputValue(),"5000");assert.deepEqual(await snapshot(p),before);await p.locator("#amount").fill("");
  await add(p,"Chi",["5","K"],"synthetic offline");const after=await snapshot(p);assert.equal(after.rows.length,3);for(const row of before.rows)assert.deepEqual(after.rows.find(r=>r.id===row.id),row);
  await p.goto(origin+"/?offline=2");await p.waitForFunction(()=>window.MoneySyncStore?.ready());assert.deepEqual(await snapshot(p),after);
  if(process.env.BROWSER!=="webkit")await context.setOffline(false);assert.equal(external,0);
  console.log("PASS V"+baseline+" -> V1.5.0-p6fast: waiting worker, old cache retirement, exact state/IDs/prefs, offline reload/save, no Cloud request before opt-in");
 }finally{await context.close();await browser.close();server.close();}
}
main().catch(e=>{console.error(e);server.close();process.exitCode=1;});
