"use strict";
const assert=require("node:assert/strict"),http=require("node:http"),fs=require("node:fs"),path=require("node:path"),{chromium,webkit}=require("playwright");
const types={".html":"text/html",".js":"application/javascript",".css":"text/css",".png":"image/png",".webmanifest":"application/manifest+json"};
const server=http.createServer((req,res)=>{const u=new URL(req.url,"http://localhost"),f=path.resolve(__dirname,"."+(u.pathname==="/"?"/index.html":u.pathname));if(!f.startsWith(__dirname+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404).end();return;}res.setHeader("Content-Type",types[path.extname(f)]||"application/octet-stream");res.end(fs.readFileSync(f));});
async function main(){
 await new Promise(r=>server.listen(0,"127.0.0.1",r));const origin="http://127.0.0.1:"+server.address().port,engine=process.env.BROWSER==="webkit"?webkit:chromium,browser=await engine.launch({headless:true}),ct=await browser.newContext({serviceWorkers:"block",viewport:{width:430,height:932},isMobile:true,hasTouch:true});
 let external=0;await ct.route("https://**/*",r=>{external++;return r.abort();});
 const open=async()=>{const p=await ct.newPage();await p.goto(origin);await p.waitForFunction(()=>window.MoneySyncStore?.ready());await p.locator('[data-tab="settings"]').click();await p.locator("#categoryPanel summary").click();return p;};
 const record=(p,name)=>p.locator(".category-record").filter({hasText:name});
 const snap=p=>p.evaluate(()=>window.MoneySyncStore.snapshot());
 const add=async(p,name)=>{await p.locator("#categoryName").fill(name);await p.locator("#categorySave").click();await record(p,name).waitFor();};
 try{
  const p=await open(),before=await snap(p);
  await add(p,"Synthetic travel");const id=await record(p,"Synthetic travel").getAttribute("data-category-id");
  await p.locator("#categoryColor").selectOption("#f59e0b");await p.locator("#categoryIcon").selectOption("coffee");await add(p,"Synthetic books");
  assert.match(await record(p,"Synthetic books").textContent(),/☕/);assert.equal(await record(p,"Synthetic books").locator("strong").getAttribute("class"),"category-color-1");
  await p.getByRole("button",{name:"Lên Synthetic books"}).click();await p.waitForFunction(()=>document.querySelector(".category-record").textContent.includes("Synthetic books"));
  await record(p,"Synthetic travel").getByRole("button",{name:"Sửa",exact:true}).click();await p.locator("#categoryName").fill("Synthetic trips");await p.locator("#categorySave").click();await record(p,"Synthetic trips").waitFor();assert.equal(await record(p,"Synthetic trips").getAttribute("data-category-id"),id);
  await record(p,"Synthetic trips").getByRole("button",{name:"Ẩn",exact:true}).click();await record(p,"Đã ẩn").waitFor();
  await p.close();const q=await open();await record(q,"Đã ẩn").waitFor();assert.match(await q.locator(".category-record").first().textContent(),/Synthetic books/);
  const stale=await open();await record(stale,"Đã ẩn").waitFor();
  await record(q,"Synthetic trips").getByRole("button",{name:"Hiện lại"}).click();await record(q,"Synthetic trips").getByRole("button",{name:"Ẩn",exact:true}).waitFor();
  await stale.locator("#categoryName").fill("Stale category");await stale.locator("#categorySave").click();await stale.locator("#toast.error").waitFor();assert.match(await stale.locator("#toast").textContent(),/cửa sổ khác/);
  await stale.locator("#categoryRefresh").click();await record(stale,"Synthetic trips").getByRole("button",{name:"Ẩn",exact:true}).waitFor();assert.equal(await stale.locator(".category-record").count(),2);
  await stale.locator("#categoryName").fill("synthetic books");await stale.locator("#categorySave").click();await stale.waitForFunction(()=>document.getElementById("toast").textContent.includes("Trùng"));assert.equal(await stale.locator(".category-record").count(),2);
  assert.deepEqual(await snap(q),before);assert.equal(external,0);console.log("PASS catalog add, color/icon, reorder, rename stable ID, archive, reload, stale-tab and duplicate rejection, ledger unchanged");
 }finally{await ct.close();await browser.close();server.close();}
}
main().catch(e=>{console.error(e);server.close();process.exitCode=1;});
