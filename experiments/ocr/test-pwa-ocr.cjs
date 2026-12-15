"use strict";
const assert=require("node:assert/strict"),http=require("node:http"),fs=require("node:fs"),path=require("node:path"),{chromium,webkit}=require("playwright");
const packaged=!!process.env.SM_PACKAGED_SITE,root=packaged?path.resolve(process.env.SM_PACKAGED_SITE):path.resolve(__dirname,"../.."),prefix=packaged?"/smart-money-preview":"",types={".html":"text/html",".js":"application/javascript",".css":"text/css",".png":"image/png",".wasm":"application/wasm",".webmanifest":"application/manifest+json"};
const server=http.createServer((req,res)=>{const u=new URL(req.url,"http://localhost"),relative=u.pathname.slice(prefix.length),f=path.resolve(root,"."+(relative==="/"?"/index.html":relative));if(!u.pathname.startsWith(prefix+"/")||req.method!=="GET"||!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404).end();return;}res.setHeader("Content-Type",types[path.extname(f)]||"application/octet-stream");res.end(fs.readFileSync(f));});
(async()=>{let browser,ctx;
try{
 await new Promise(ok=>server.listen(0,"127.0.0.1",ok));const origin="http://127.0.0.1:"+server.address().port;
 browser=await ({chromium,webkit})[process.env.BROWSER||"chromium"].launch();ctx=await browser.newContext({serviceWorkers:packaged?"allow":"block",timezoneId:"Asia/Ho_Chi_Minh",viewport:{width:430,height:932}});const requests=[],errors=[];
 await ctx.route("**/*",r=>{const q=r.request();if(new URL(q.url()).origin!==origin||q.method()!=="GET"){requests.push(q.url());return r.abort();}return r.continue();});
 const p=await ctx.newPage();p.on("pageerror",e=>errors.push(e.message));await p.goto(origin+prefix+"/");await p.waitForFunction(()=>window.MoneySyncStore?.ready());
 if(packaged)await p.waitForFunction(()=>!!navigator.serviceWorker.controller,{},{timeout:30000});
 const before=await p.evaluate(()=>MoneySyncStore.snapshot());
 const png=await p.evaluate(()=>{const c=document.createElement("canvas");c.width=942;c.height=2048;const x=c.getContext("2d");x.fillStyle="#121212";x.fillRect(0,0,942,2048);for(const y of [430,750,1160]){x.fillStyle="#555";x.fillRect(42,y,858,1);}
 for(const [top,center,number,amount,time,reference] of [[430,590,"90000000001","125,000","09:10:11","1234 - 56789"],[750,950,"90000000002","730,000","09:10:12","1234 - 56790"]]){x.fillStyle="#f5f5f5";x.font="30px sans-serif";x.fillText(time+" 2026-02-01",35,top+55);x.fillText("MBVCB."+number+".",35,top+109);x.fillText("DEMO TEST",35,top+165);x.fillText("So tham chieu: "+reference,35,(top===430?750:1160)-34);x.textAlign="right";x.fillText("- "+amount+" VND",854,center+10);x.textAlign="left";x.fillStyle="#b4dc23";x.fillRect(882,center-13,4,27);}
 return c.toDataURL("image/png").split(",")[1];});
 await p.locator('[data-tab="history"]').click();await p.locator("#bankReview summary").click();await p.locator("#bankOcrOpen").click();
 if(packaged)await p.waitForFunction(()=>document.getElementById("bankOcrFrame").contentWindow?.location.pathname==="/smart-money-preview/bank-ocr.html");
 const f=p.frameLocator("#bankOcrFrame"),started=Date.now();await f.locator("#photos").setInputFiles([1,2].map(i=>({name:"fixture"+i+".png",mimeType:"image/png",buffer:Buffer.from(png,"base64")})));await f.locator("#reviewArea").waitFor({state:"visible",timeout:180000});console.log("PWA_OCR_FIXTURE_MS",Date.now()-started,"PACKAGED",packaged);
 const amounts=f.locator('input[type="number"]');assert.equal(await amounts.count(),2);assert.deepEqual(await amounts.evaluateAll(a=>a.map(x=>Number(x.value))),[125000,730000]);
 assert.match(await f.locator("#summary").textContent(),/1 ảnh giống hệt/);
 assert.deepEqual(await p.evaluate(()=>MoneySyncStore.snapshot()),before);assert.equal((await p.evaluate(()=>MoneyBankStore.snapshot())).queue,null);
 // No confirmation ticks, no type selection, no Scan click. An incomplete row cannot block a complete row.
 await amounts.nth(1).fill("");await f.locator("#export-bank").click();await p.waitForFunction(async()=> (await MoneyBankStore.snapshot()).queue?.groups.length===1);
 await f.locator("#ocrStatus").filter({hasText:"Đã chuyển"}).waitFor();
 assert.match(await f.locator("#summary").textContent(),/1 cần xem/);
 assert.equal(await p.locator("#bankOcrPanel").isVisible(),true);
 await amounts.nth(1).fill("730000");await f.locator("#export-bank").click();await p.waitForFunction(async()=> (await MoneyBankStore.snapshot()).queue?.groups.length===2);
 const q=await p.evaluate(()=>MoneyBankStore.snapshot());assert.equal(q.queue.groups.reduce((s,r)=>s+r.amount,0),855000);assert.equal(q.queue.saved.length,0);
 assert.deepEqual(await p.evaluate(()=>MoneySyncStore.snapshot()),before);
 await p.locator("#bankOcrClose").click();
 await p.reload();await p.waitForFunction(()=>MoneySyncStore.ready());await p.locator('[data-tab="history"]').click();await p.locator("#bankReview summary").click();await p.locator('[data-bank-key]').first().waitFor();
 assert.deepEqual((await p.evaluate(()=>MoneyBankStore.snapshot())).queue,q.queue);assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
 if(packaged)assert.equal(await p.evaluate(()=>!!navigator.serviceWorker.controller),true);
 console.log("PASS PWA multi-image local OCR -> reviewed four fields -> explicit duplicate groups -> persistent queue, no ledger writes or external requests");
}finally{if(ctx)await ctx.close();if(browser)await browser.close();server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
