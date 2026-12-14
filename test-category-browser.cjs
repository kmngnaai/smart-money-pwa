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
  const tab=(p,t)=>p.locator('[data-tab="'+t+'"]').click();
  const rowCount=(p,n)=>p.waitForFunction(async n=>(await window.MoneySyncStore.snapshot()).state.rows.length===n,n);
  await tab(q,"entry");await q.locator("#categories").getByRole("button",{name:"Synthetic trips",exact:true}).click();await q.locator("#amount").fill("12k");await q.locator("#save").click();await rowCount(q,1);
  await q.waitForFunction(()=>document.getElementById("amount").value==="");assert.equal(await q.locator("#categories").getByRole("button",{name:"Synthetic trips",exact:true}).getAttribute("aria-pressed"),"true");await q.reload();await q.waitForFunction(()=>window.MoneySyncStore?.ready());assert.equal(await q.locator("#categories").getByRole("button",{name:"Synthetic trips",exact:true}).getAttribute("aria-pressed"),"true");const saved=(await snap(q)).state.rows[0];assert.equal(saved.category,"Khác");assert.equal(saved.amount,12000);assert.equal(Object.keys(saved).length,7);
  await tab(q,"history");await q.locator(".record").filter({hasText:"Synthetic trips"}).waitFor();
  await tab(q,"settings");await q.locator("#categoryPanel summary").click();await record(q,"Synthetic trips").getByRole("button",{name:"Sửa",exact:true}).click();await q.locator("#categoryName").fill("Synthetic renamed");await q.locator("#categorySave").click();await record(q,"Synthetic renamed").waitFor();
  await record(q,"Synthetic renamed").getByRole("button",{name:"Ẩn",exact:true}).click();await record(q,"Đã ẩn").waitFor();
  await tab(q,"history");await q.locator(".record").filter({hasText:"Synthetic renamed"}).waitFor();await q.locator(".record").getByRole("button",{name:"Sửa"}).click();
  assert.equal(await q.locator("#categories").getByRole("button",{name:"Synthetic renamed (đã ẩn)"}).getAttribute("aria-pressed"),"true");
  await q.locator("#amount").fill("13k");await q.locator("#save").click();await q.waitForFunction(async()=> (await window.MoneySyncStore.snapshot()).state.rows[0].amount===13000);
  await tab(q,"history");await q.locator(".record").filter({hasText:"Synthetic renamed"}).waitFor();
  await tab(q,"report");await q.locator("#groups .legend-row").filter({hasText:"Synthetic renamed"}).waitFor();assert.match(await q.locator("#expense").textContent(),/13.000/);
  await tab(q,"settings");await q.evaluate(()=>{const create=URL.createObjectURL;URL.createObjectURL=function(blob){window.__categoryCsv=blob.text();return create.call(URL,blob);};HTMLAnchorElement.prototype.click=function(){};});await q.locator("#csv").click();await q.waitForFunction(()=>!!window.__categoryCsv);assert.match(await q.evaluate(()=>window.__categoryCsv),/"Synthetic renamed"/);
  await tab(q,"history");
  // Simulate an old schema-1 client editing only the ledger, not the sidecar.
  await q.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.open("smart-money-pwa-v1",1);r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,t=db.transaction("app","readwrite"),o=t.objectStore("app"),a=o.get("state");a.onsuccess=()=>{const s=a.result,row={...s.rows[0],amount:14000};o.put(MoneyCore.apply(s,{kind:"save",edit:true,row}),"state");};t.oncomplete=()=>{db.close();resolve();};t.onabort=()=>reject(t.error);};}));
  await q.reload();await q.waitForFunction(()=>window.MoneySyncStore?.ready());await tab(q,"report");await q.locator("#groups .legend-row").filter({hasText:"Cần kiểm tra danh mục"}).waitFor();assert.match(await q.locator("#expense").textContent(),/14.000/);await tab(q,"history");await q.locator(".record").filter({hasText:"Cần kiểm tra danh mục"}).waitFor();await q.locator(".record").getByRole("button",{name:"Sửa"}).click();assert.equal(await q.locator("#save").isDisabled(),true);
  await q.locator("#categories").getByRole("button",{name:"Khác",exact:true}).click();assert.equal(await q.locator("#save").isEnabled(),true);await q.locator("#save").click();await q.waitForFunction(()=>document.getElementById("amount").value==="");await tab(q,"history");assert.equal(await q.locator(".record").filter({hasText:"Cần kiểm tra danh mục"}).count(),0);
  await tab(q,"entry");await q.locator("#categories").getByRole("button",{name:"Synthetic books",exact:true}).click();await q.locator("#amount").fill("5k");
  await q.locator("#templatePanel summary").click();await q.locator("#templateName").fill("Synthetic custom template");await q.locator("#templateAdd").click();await q.waitForFunction(()=>document.getElementById("templateSelect").selectedOptions[0]?.textContent.includes("Synthetic custom template"));assert.equal((await snap(q)).state.rows.length,1);assert.deepEqual((await q.evaluate(()=>window.MoneyTemplateStore.snapshot())).rows,[]);
  await q.reload();await q.waitForFunction(()=>window.MoneySyncStore?.ready());await q.locator("#templatePanel summary").click();await q.locator("#templateSelect").selectOption({label:"Synthetic custom template · Chi · 5.000 đ · Synthetic books (thiết bị)"});await q.locator("#templateLoad").click();assert.equal(await q.locator("#categories").getByRole("button",{name:"Synthetic books",exact:true}).getAttribute("aria-pressed"),"true");assert.equal(await q.locator("#amount").inputValue(),"5000");assert.equal((await snap(q)).state.rows.length,1);await q.locator("#save").click();await rowCount(q,2);await tab(q,"history");
  q.on("dialog",d=>d.accept());await q.locator(".record").filter({hasText:"Synthetic books"}).getByRole("button",{name:"Xóa"}).click();await rowCount(q,1);
  const finalLinks=await q.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.open("smart-money-pwa-v1",1);r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,t=db.transaction("app"),a=t.objectStore("app").get("custom-category-links-v1");t.oncomplete=()=>{db.close();resolve(a.result);};t.onabort=()=>reject(t.error);};}));
  assert.deepEqual(finalLinks,[]);assert.equal((await snap(q)).state.rows[0].id,saved.id);assert.equal((await snap(q)).state.rows[0].amount,14000);assert.equal(external,0);console.log("PASS custom assignment, rename/archive history, old-client edit review, explicit reclassification and atomic deletion");
 }finally{await ct.close();await browser.close();server.close();}
}
main().catch(e=>{console.error(e);server.close();process.exitCode=1;});
