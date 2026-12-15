"use strict";
// Development-only browser integration. All Firebase requests are mocked.
const assert=require("node:assert/strict"),http=require("node:http"),fs=require("node:fs"),path=require("node:path"),{chromium,webkit}=require("playwright");
const root=process.env.BASELINE_DIR?path.resolve(process.env.BASELINE_DIR):__dirname,types={".html":"text/html",".js":"application/javascript",".css":"text/css",".png":"image/png",".webmanifest":"application/manifest+json"};
const server=http.createServer((req,res)=>{const url=new URL(req.url,"http://localhost"),file=path.resolve(root,"."+ (url.pathname==="/"?"/index.html":url.pathname));if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}res.setHeader("Content-Type",types[path.extname(file)]||"application/octet-stream");res.end(fs.readFileSync(file));});
async function main(){
 await new Promise(r=>server.listen(0,"127.0.0.1",r));const origin="http://127.0.0.1:"+server.address().port;
 const engine=process.env.BROWSER==="webkit"?webkit:chromium,browser=await engine.launch({headless:true});
 let remote=null,version=0,writes=0,templateRemote=null,templateVersion=0,templateWrites=0,templateDenied=false,categoryRemote=null,categoryVersion=0,categoryWrites=0,categoryDenied=false;
 const contexts=[];
 async function device(hash=""){
  const context=await browser.newContext({serviceWorkers:"block",viewport:{width:430,height:932},isMobile:true,hasTouch:true});contexts.push(context);const page=await context.newPage();let offline=false,refreshGate=null;
  await page.route("https://**/*",async route=>{const q=route.request(),url=q.url(),method=q.method();if(offline){await route.abort();return;}
   const headers={"access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,PUT,OPTIONS","access-control-allow-headers":"content-type,x-firebase-etag,if-match","access-control-expose-headers":"etag","etag":'"'+version+'"'};
   const send=(status,data)=>route.fulfill({status,headers,contentType:"application/json",body:JSON.stringify(data)});
   if(method==="OPTIONS"){await route.fulfill({status:204,headers});return;}
   if(url.startsWith("https://identitytoolkit.googleapis.com/")){await send(200,{localId:"owner",idToken:"test-token",refreshToken:"test-refresh",expiresIn:"3600"});return;}
   if(url.startsWith("https://securetoken.googleapis.com/")){if(refreshGate)await refreshGate;await send(200,{user_id:"owner",id_token:"test-token",refresh_token:"test-refresh",expires_in:"3600"});return;}
   if(url.includes("/users/owner/entry-templates-v1.json?auth=")){
    headers.etag='"'+templateVersion+'"';if(templateDenied){await send(403,{});return;}
    if(method==="GET"){await send(200,templateRemote);return;}
    if(method==="PUT"){if(q.headers()["if-match"]!==headers.etag){await send(412,templateRemote);return;}templateRemote=q.postDataJSON();templateVersion++;templateWrites++;headers.etag='"'+templateVersion+'"';await send(200,templateRemote);return;}
   }
   if(url.includes("/users/owner/custom-category-data-v1.json?auth=")){
    headers.etag='"'+categoryVersion+'"';if(categoryDenied){await send(403,{});return;}
    if(method==="GET"){await send(200,categoryRemote);return;}
    if(method==="PUT"){if(q.headers()["if-match"]!==headers.etag){await send(412,categoryRemote);return;}categoryRemote=q.postDataJSON();categoryVersion++;categoryWrites++;headers.etag='"'+categoryVersion+'"';await send(200,categoryRemote);return;}
   }
   if(!url.includes("/users/owner/money-v1.json?auth=")){await send(403,{});return;}
   if(method==="GET"){await send(200,remote);return;}
   if(method==="PUT"){if(q.headers()["if-match"]!=='"'+version+'"'){await send(412,remote);return;}remote=q.postDataJSON();version++;writes++;headers.etag='"'+version+'"';await send(200,remote);return;}
   await send(405,{});
  });
  page.on("dialog",d=>d.accept());await page.goto(origin+"/"+hash);await page.waitForFunction(()=>window.MoneySyncStore?.ready());
  return {page,offline:v=>offline=v,holdRefresh:()=>{let release;refreshGate=new Promise(r=>release=r);return ()=>{release();refreshGate=null;};}};
 }
 const snap=p=>p.evaluate(()=>window.MoneySyncStore.snapshot());
 const waitRows=(p,n)=>p.waitForFunction(async n=>(await window.MoneySyncStore.snapshot()).state.rows.length===n,n);
 const status=p=>p.waitForFunction(()=>document.getElementById("cloudStatus").textContent==="Đã đồng bộ.");
 const tab=(p,t)=>p.locator('[data-tab="'+t+'"]').click();
 async function login(p,remember=false){await tab(p,"settings");await p.locator("#cloudEmail").fill("test@example.test");await p.locator("#cloudPassword").fill("test-password");if(remember)await p.locator("#cloudRemember").check();await p.locator("#cloudConnect").click();await p.locator("#cloudEnable").waitFor({state:"visible"});}
 async function add(p,keys){await tab(p,"entry");if(await p.locator("#keypad").count()){for(const k of keys)await p.locator('[data-key="'+k+'"]').click();}else await p.locator("#amount").fill(keys.join("").toLowerCase());await p.locator("#save").click();}
 async function coldQuick(d,baseline=0){
  const p=d.page;const release=d.holdRefresh();
  try{await p.goto("about:blank");await p.goto(origin+"/#quick-thu");await p.waitForFunction(()=>document.getElementById("cloudStatus").textContent.includes("khôi phục"));
   if(baseline){assert.equal(await p.locator('[data-page="settings"]').isVisible(),true);if(baseline===1)assert.equal(await p.locator("#toast.error").isVisible(),true);else console.log("REPRODUCED V1.2.1: quick route shows Settings during session restore");}
   else{
    assert.equal(await p.locator('[data-page="entry"]').isVisible(),true);assert.equal(await p.locator('[data-type="Thu"]').getAttribute("aria-pressed"),"true");assert.equal(await p.locator("#toast").isVisible(),false);
    await p.locator("#amount").fill("7k");await p.locator("#note").fill("draft during restore");assert.equal(await p.locator("#save").isDisabled(),true);
    const before=await snap(p);await p.evaluate(()=>document.getElementById("entryForm").dispatchEvent(new Event("submit",{cancelable:true})));assert.deepEqual(await snap(p),before);
   }
  }finally{release();}
  await p.locator('[data-page="entry"]').waitFor({state:"visible"});assert.equal(await p.locator('[data-type="Thu"]').getAttribute("aria-pressed"),"true");
  if(baseline===1){assert.equal(await p.locator("#toast.error").isVisible(),true);console.log("REPRODUCED V1.2: false login toast survives successful cold quick route");}
  if(!baseline){await p.waitForFunction(()=>!document.getElementById("save").disabled);assert.equal(await p.locator("#amount").inputValue(),"7k");assert.equal(await p.locator("#note").inputValue(),"draft during restore");assert.equal(await p.locator("#toast").isVisible(),false);assert.equal(await p.locator("#quickStatus").isVisible(),false);await p.locator("#amount").fill("");await p.locator("#note").fill("");console.log("PASS cold quick route direct entry, guarded save, preserved draft, no false toast");}
 }
 async function templateRefreshRace(p,repro=false){
  // Force a delayed toggle after the user has already typed a name.
  await p.evaluate(()=>{const panel=document.getElementById("templatePanel");panel.open=true;document.getElementById("templateName").value="synthetic typed before refresh";panel.dispatchEvent(new Event("toggle"));});
  await p.waitForFunction(()=>!document.getElementById("templateAdd").disabled);
  const actual=await p.locator("#templateName").inputValue();
  if(repro){assert.equal(actual,"");console.log("REPRODUCED P2a: delayed template refresh erased typed name");}
  else{assert.equal(actual,"synthetic typed before refresh");console.log("PASS delayed template refresh preserves typed name");}
  await p.evaluate(()=>{document.getElementById("templatePanel").open=false;document.getElementById("templateName").value="";});
 }
 try{
  if(process.env.TEMPLATE_RACE_REPRO){const d=await device();await templateRefreshRace(d.page,true);return;}
  if(process.env.QUICK_REPRO){const d=await device();await add(d.page,["1","K"]);await waitRows(d.page,1);await login(d.page,true);await d.page.locator("#cloudEnable").click();await status(d.page);await coldQuick(d,Number(process.env.QUICK_REPRO));return;}
  const a=await device(),p=a.page;
  assert.equal(await p.locator("#keypad,#nativeInput,#keypadSide").count(),0);
  assert.equal(await p.locator("#amount").isEditable(),true);
  assert.equal(await p.locator("#amount").getAttribute("inputmode"),"text");
  for(const [raw,want] of [["1k","1.000 đ"],["1m","1.000.000 đ"],["1.5m","1.500.000 đ"],["1,5m","1.500.000 đ"],["25000","25.000 đ"]]){await p.locator("#amount").fill(raw);assert.equal(await p.locator("#preview").textContent(),want);assert.equal(await p.locator("#save").isEnabled(),true);}
  await p.locator("#amount").fill("abc");assert.equal(await p.locator("#save").isDisabled(),true);assert.equal((await snap(p)).state.rows.length,0);await p.locator("#amount").fill("");
  await tab(p,"settings");assert.equal(await p.locator("#keypadSide").count(),0);await tab(p,"entry");console.log("PASS native amount input, no fixed keypad, k/m preview and invalid guard");
  await add(p,["2","5","K"]);await waitRows(p,1);const original=(await snap(p)).state.rows[0];assert.equal(original.amount,25000);await login(p,true);assert.equal(writes,0);await p.locator("#cloudEnable").click();await status(p);assert.equal(JSON.parse(remote.json).rows[0].id,original.id);
  const backup=await p.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.open("smart-money-pwa-v1",1);r.onerror=reject;r.onsuccess=()=>{const db=r.result,q=db.transaction("app").objectStore("app").get("cloud-first-backup");q.onsuccess=()=>{resolve(q.result);db.close();};q.onerror=reject;};}));assert.equal(backup.state.rows[0].id,original.id);
  const b=await device("#quick-thu"),q=b.page;assert.equal(await q.locator('[data-page="entry"]').isVisible(),true);await q.locator("#amount").fill("1");assert.equal(await q.locator("#save").isDisabled(),true);await q.locator("#quickHelp").click();assert.equal(await q.locator('[data-page="settings"]').isVisible(),true);await login(q);await q.locator("#cloudEnable").click();await status(q);await waitRows(q,1);assert.equal((await snap(q)).state.rows[0].id,original.id);
  // Recovery does not steal navigation or erase the draft.
  assert.equal(await q.locator('[data-page="settings"]').isVisible(),true);await tab(q,"entry");await q.waitForFunction(()=>!document.getElementById("save").disabled);assert.equal(await q.locator("#amount").inputValue(),"1");assert.equal(await q.locator('[data-type="Thu"]').getAttribute("aria-pressed"),"true");await q.locator("#amount").fill("");
  a.offline(true);await add(p,["3","0","K"]);await waitRows(p,2);await p.waitForFunction(()=>document.getElementById("cloudStatus").classList.contains("negative"));a.offline(false);await tab(p,"settings");await p.locator("#cloudCheck").click();await status(p);
  await tab(q,"settings");await q.locator("#cloudCheck").click();await status(q);await waitRows(q,2);assert.equal((await snap(q)).state.rows.reduce((s,r)=>s+r.amount,0),55000);
  await tab(q,"history");await q.locator(".record").filter({hasText:"30.000"}).getByRole("button",{name:"Xóa"}).click();await waitRows(q,1);await status(q);await tab(p,"settings");await p.locator("#cloudCheck").click();await status(p);await waitRows(p,1);assert.equal((await snap(p)).state.rows[0].id,original.id);
  await coldQuick(a);assert.equal((await snap(p)).state.rows[0].id,original.id);assert.match(await p.locator("#cloudHeader").textContent(),/Cloud: Đã đồng bộ · /);assert.match(await p.locator("#cloudCount").textContent(),/Giao dịch cục bộ: 1 · Cloud: 1/);assert.match(await p.locator("#cloudLast").textContent(),/Đồng bộ thành công gần nhất:/);
  // Warm quick route must re-check Cloud, not trust the previous ready flag.
  a.offline(true);await p.evaluate(()=>location.hash="#quick-chi");await p.waitForFunction(()=>document.getElementById("cloudStatus").classList.contains("negative"));
  assert.equal(await p.locator('[data-page="entry"]').isVisible(),true);assert.match(await p.locator("#quickStatus").textContent(),/Chưa đồng bộ/);assert.equal(await p.locator("#cloudHeader").textContent(),"Cloud: Chưa đồng bộ");assert.equal(await p.locator("#toast").isVisible(),false);
  await p.locator("#amount").fill("2k");await p.locator("#note").fill("offline quick draft");assert.equal(await p.locator("#save").isDisabled(),true);
  await p.locator("#quickHelp").click();a.offline(false);await p.locator("#cloudCheck").click();await status(p);assert.equal(await p.locator('[data-page="settings"]').isVisible(),true);await tab(p,"entry");await p.waitForFunction(()=>!document.getElementById("save").disabled);assert.equal(await p.locator('[data-type="Chi"]').getAttribute("aria-pressed"),"true");assert.equal(await p.locator("#quickStatus").isVisible(),false);assert.equal(await p.locator("#amount").inputValue(),"2k");assert.equal(await p.locator("#note").inputValue(),"offline quick draft");
  await p.locator("#save").click();await waitRows(p,2);await status(p);assert.equal(JSON.parse(remote.json).rows.filter(r=>r.note==="offline quick draft"&&r.amount===2000).length,1);
  // Navigation during a pending route never steals focus; gate stays until verification.
  a.offline(true);await p.evaluate(()=>location.hash="#quick-thu");await p.waitForFunction(()=>document.getElementById("cloudStatus").classList.contains("negative"));await tab(p,"history");a.offline(false);await p.evaluate(()=>window.dispatchEvent(new Event("online")));await status(p);assert.equal(await p.locator('[data-page="history"]').isVisible(),true);
  console.log("PASS warm quick route, real failure, retry, cancel");
  // New date UI on the linked device; verify persisted and synced exact date.
  await tab(p,"entry");await p.locator('[data-type="Chi"]').click();
  assert.equal(await p.locator("#entryDateMode").inputValue(),"today");
  const expected=await p.evaluate(()=>{const now=new Date(),y=new Date(now);y.setDate(y.getDate()-1);return {today:MoneyExtra.day(now),yesterday:MoneyExtra.day(y)};});
  await p.locator("#entryDateMode").selectOption("yesterday");await p.locator("#amount").fill("8k");await p.locator("#note").fill("synthetic backfill");
  await p.locator('[data-type="Thu"]').click();assert.equal(await p.locator("#entryDateMode").inputValue(),"yesterday");await p.locator('[data-type="Chi"]').click();
  await p.locator("#save").click();await waitRows(p,3);await status(p);
  const saved=(await snap(p)).state.rows.find(r=>r.note==="synthetic backfill");assert.equal(saved.amount,8000);assert.equal(await p.evaluate(d=>MoneyExtra.day(new Date(d)),saved.date),expected.yesterday);assert.equal(JSON.parse(remote.json).rows.find(r=>r.id===saved.id).date,saved.date);
  assert.equal(await p.locator("#entryDateMode").inputValue(),"today");
  await tab(p,"history");await p.locator(".record").filter({hasText:"synthetic backfill"}).getByRole("button",{name:"Sửa"}).click();assert.equal(await p.locator("#entryDate").inputValue(),expected.yesterday);await p.locator("#note").fill("synthetic backfill edited");await p.locator("#save").click();await p.waitForFunction(id=>window.MoneySyncStore.snapshot().then(s=>s.state.rows.find(r=>r.id===id)?.note==="synthetic backfill edited"),saved.id);await status(p);assert.equal((await snap(p)).state.rows.find(r=>r.id===saved.id).date,saved.date);
  await tab(p,"history");await p.locator(".record").filter({hasText:"synthetic backfill edited"}).getByRole("button",{name:"Sửa"}).click();await p.locator("#entryDate").fill("2024-02-29");await p.locator("#save").click();await p.waitForFunction(id=>window.MoneySyncStore.snapshot().then(s=>MoneyExtra.day(new Date(s.state.rows.find(r=>r.id===id).date))==="2024-02-29"),saved.id);await status(p);
  await p.locator("#entryDateMode").selectOption("custom");await p.locator("#entryDate").fill("");await p.locator("#amount").fill("1");assert.equal(await p.locator("#save").isDisabled(),true);const beforeInvalid=await snap(p);await p.evaluate(()=>document.getElementById("entryForm").dispatchEvent(new Event("submit",{cancelable:true})));assert.deepEqual(await snap(p),beforeInvalid);
  await p.locator("#entryDateMode").selectOption("today");await p.locator("#amount").fill("");
  console.log("PASS date backfill, type switch, linked sync, edit preserve timestamp/change date, invalid synthetic submit");
  await templateRefreshRace(p);
  const beforeTemplate=await snap(p),beforeWrites=writes;
  await p.locator("#amount").fill("4k");await p.locator("#note").fill("synthetic template note");
  await p.locator("#templatePanel summary").click();await p.locator("#templateName").fill("Synthetic template");await p.locator("#templateName").press("Enter");assert.deepEqual(await snap(p),beforeTemplate);
  await p.locator("#templateAdd").click();await p.waitForFunction(()=>document.getElementById("templateSelect").value!=="");const optionId=await p.locator("#templateSelect").inputValue();const savedTemplates=await p.evaluate(()=>window.MoneyTemplateStore.snapshot());assert.equal(savedTemplates.rows.length,1);const tid=savedTemplates.rows[0].id;assert.equal(optionId,"legacy:"+tid);assert.deepEqual(await snap(p),beforeTemplate);assert.equal(writes,beforeWrites);
  await p.reload();await p.waitForFunction(()=>window.MoneySyncStore?.ready());await status(p);await p.locator("#templatePanel summary").click();await p.locator("#templateSelect").selectOption(optionId);await p.locator("#entryDateMode").selectOption("yesterday");await p.locator("#templateLoad").click();assert.equal(await p.locator("#amount").inputValue(),"4000");assert.equal(await p.locator("#note").inputValue(),"synthetic template note");assert.equal(await p.locator("#entryDateMode").inputValue(),"yesterday");assert.deepEqual((await snap(p)).state,beforeTemplate.state);
  await p.locator("#templatePanel summary").click();await p.locator("#templateSelect").selectOption(optionId);await p.locator("#templateName").fill("Renamed synthetic");await p.locator("#templateUpdate").click();await p.waitForFunction(()=>document.getElementById("templateSelect").selectedOptions[0]?.textContent.includes("Renamed synthetic"));
  // Capture the actual JSON Blob and download filename without relying on OS download UI.
  await tab(p,"settings");await p.evaluate(()=>{const original=URL.createObjectURL,click=HTMLAnchorElement.prototype.click;window.templateDownload=null;URL.createObjectURL=function(blob){window.templateDownload={blob};return original.call(URL,blob);};HTMLAnchorElement.prototype.click=function(){if(window.templateDownload&&this.download.startsWith("SmartMoney-templates-")){window.templateDownload.name=this.download;return;}return click.call(this);};});
  await p.locator("#templateBackup").click();await p.waitForFunction(()=>!!window.templateDownload?.name);
  const exported=await p.evaluate(async()=>({name:window.templateDownload.name,data:JSON.parse(await window.templateDownload.blob.text())}));
  assert.match(exported.name,/^SmartMoney-templates-.*\.json$/);assert.equal(exported.data.format,"smart-money-entry-templates-v1");assert.equal(exported.data.templates.length,1);assert.equal(exported.data.templates[0].id,tid);assert.equal(exported.data.templates[0].name,"Renamed synthetic");assert.deepEqual((await snap(p)).state,beforeTemplate.state);
  await tab(p,"entry");await p.locator("#templateLoad").click();await p.locator("#save").click();await waitRows(p,4);await status(p);assert.equal(JSON.parse(remote.json).rows.filter(r=>r.note==="synthetic template note"&&r.amount===4000).length,1);
  await p.locator("#templatePanel summary").click();await p.locator("#templateSelect").selectOption(optionId);await p.locator("#templateDelete").click();await p.waitForFunction(()=>document.getElementById("templateSelect").options.length===1);assert.equal((await snap(p)).state.rows.length,4);
  await tab(q,"entry");await q.locator("#templatePanel summary").click();assert.equal(await q.locator("#templateSelect").locator("option").count(),1);
  const c=await device(),z=c.page;await tab(z,"settings");const zBefore=await snap(z),writesBeforeRestore=writes;
  const restore=async(data,message)=>{await z.locator("#templateRestore").setInputFiles({name:"synthetic.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(data))});await z.waitForFunction(message=>document.getElementById("toast").textContent.includes(message)&&!document.getElementById("templateRestore").disabled,message);};
  await restore(exported.data,"Đã nhập gộp mẫu");await restore(exported.data,"Đã nhập gộp mẫu");
  await restore({...exported.data,templates:[{...exported.data.templates[0],amount:123}]},"Trùng ID mẫu");
  await restore({...exported.data,templates:[{...exported.data.templates[0],id:"different-id"}]},"Trùng tên");
  await restore(zBefore.state,"Tệp sao lưu mẫu không hợp lệ");
  assert.deepEqual(await snap(z),zBefore);assert.equal(writes,writesBeforeRestore);
  await tab(z,"entry");await z.locator("#templatePanel summary").click();await z.waitForFunction(()=>document.getElementById("templateSelect").options.length===2);await z.locator("#templateSelect").selectOption(optionId);await z.locator("#templateLoad").click();assert.equal(await z.locator("#amount").inputValue(),"4000");assert.equal(await z.locator("#note").inputValue(),"synthetic template note");assert.deepEqual(await snap(z),zBefore);
  console.log("PASS template JSON export/import, idempotence, conflict rejection, wrong-file rejection, no ledger or Cloud write");
  console.log("PASS template save/load/reload/rename/delete, explicit ledger save, local-only storage, no implicit Cloud write");
  // Existing linked ledger, opt-in only; separate endpoint and independent status.
  assert.equal(templateWrites,0);await tab(p,"settings");await p.locator("#cloudCheck").click();await status(p);
  const ledgerBefore=JSON.stringify(remote),ledgerWrites=writes;
  const templateStatus=(page,message)=>page.waitForFunction(message=>document.getElementById("templateCloudStatus").textContent.includes(message)&&!document.getElementById("templateCloudCheck").disabled,message);
  await p.locator("#templateRestore").setInputFiles({name:"synthetic.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(exported.data))});
  await p.waitForFunction(()=>document.getElementById("toast").textContent.includes("Đã nhập gộp mẫu"));
  templateDenied=true;await p.locator("#templateCloudEnable").click();await templateStatus(p,"HTTP 403");assert.equal(templateWrites,0);assert.equal((await p.evaluate(()=>MoneyTemplateStore.snapshot())).meta,null);
  templateDenied=false;await p.locator("#templateCloudEnable").click();await templateStatus(p,"Đã đồng bộ (1)");assert.equal(templateWrites,1);
  await tab(q,"settings");await q.locator("#cloudCheck").click();await status(q);const ledgerAfterQ=JSON.stringify(remote),writesAfterQ=writes;
  await q.locator("#templateCloudEnable").click();await templateStatus(q,"Đã đồng bộ (1)");assert.equal(templateWrites,1);
  await tab(q,"entry");if(!(await q.locator("#templatePanel").getAttribute("open")!==null))await q.locator("#templatePanel summary").click();
  await q.locator("#templateSelect").selectOption(optionId);await q.locator("#templateLoad").click();assert.equal(await q.locator("#amount").inputValue(),"4000");
  await q.locator("#templatePanel summary").click();await q.locator("#templateSelect").selectOption(optionId);await q.locator("#templateName").fill("Cloud renamed");await q.locator("#templateUpdate").click();await q.waitForFunction(()=>document.getElementById("templateCloudStatus").textContent.includes("Đã đồng bộ (1)")&&!document.getElementById("templateCloudCheck").disabled&&document.getElementById("templateSelect").selectedOptions[0]?.textContent.includes("Cloud renamed"));
  await tab(p,"settings");await p.locator("#templateCloudCheck").click();await templateStatus(p,"Đã đồng bộ (1)");assert.equal((await p.evaluate(()=>MoneyTemplateStore.snapshot())).rows[0].name,"Cloud renamed");
  await tab(q,"entry");await q.locator("#templateDelete").click();await q.waitForFunction(()=>document.getElementById("templateCloudStatus").textContent.includes("Đã đồng bộ (0)"));
  await p.locator("#templateCloudCheck").click();await templateStatus(p,"Đã đồng bộ (0)");assert.deepEqual((await p.evaluate(()=>MoneyTemplateStore.snapshot())).rows,[]);
  assert.equal(JSON.stringify(remote),ledgerAfterQ);assert.equal(writes,writesAfterQ);assert.equal(ledgerBefore,ledgerAfterQ);assert.equal(ledgerWrites,writesAfterQ);
  console.log("PASS template Cloud opt-in, denial isolation, cross-device add/rename/delete, ledger unchanged");
  // Separate category sidecar: opt-in, denial, cross-device catalog/link/template, no ledger rewrite.
  const catStatus=(page,message)=>page.waitForFunction(message=>document.getElementById("categoryCloudStatus").textContent.includes(message)&&!document.getElementById("categoryCloudCheck").disabled,message);
  await tab(p,"settings");await p.evaluate(()=>{const panel=document.getElementById("categoryPanel");panel.open=true;document.getElementById("categoryName").value="Synthetic cloud category";panel.dispatchEvent(new Event("toggle"));});await p.waitForFunction(()=>!document.getElementById("categorySave").disabled);assert.equal(await p.locator("#categoryName").inputValue(),"Synthetic cloud category");await p.locator("#categorySave").click();await p.locator(".category-record").filter({hasText:"Synthetic cloud category"}).waitFor();
  assert.equal(categoryWrites,0);categoryDenied=true;await p.locator("#categoryCloudEnable").click();await catStatus(p,"HTTP 403");assert.equal(categoryWrites,0);assert.equal((await p.evaluate(()=>MoneyCategoryStore.snapshot())).meta,null);
  categoryDenied=false;await p.locator("#categoryCloudEnable").click();await catStatus(p,"Đã đồng bộ (1)");assert.equal(categoryWrites,1);assert.equal(JSON.stringify(remote),ledgerAfterQ);assert.equal(writes,writesAfterQ);
  await tab(p,"entry");await p.locator('[data-type="Chi"]').click();await p.locator("#categories").getByRole("button",{name:"Synthetic cloud category",exact:true}).click();await p.locator("#amount").fill("9k");await p.locator("#note").fill("synthetic category cloud");
  if(await p.locator("#templatePanel").getAttribute("open")===null)await p.locator("#templatePanel summary").click();
  await p.locator("#templateName").fill("Synthetic custom cloud template");await p.locator("#templateAdd").click();await p.waitForFunction(()=>document.getElementById("templateSelect").selectedOptions[0]?.textContent.includes("Synthetic custom cloud template"));
  await p.locator("#save").click();await waitRows(p,5);await status(p);await p.waitForFunction(async()=>{const s=await MoneyCategoryStore.snapshot();return s.meta?.base.links.length===1&&s.meta?.base.customTemplates.length===1;});
  const ledgerAfterCustom=JSON.stringify(remote),writesAfterCustom=writes;
  await tab(q,"settings");await q.locator("#cloudCheck").click();await status(q);await waitRows(q,5);await q.locator("#categoryCloudEnable").click();await catStatus(q,"Đã đồng bộ (1)");
  assert.equal((await q.evaluate(()=>MoneyCategoryStore.snapshot())).data.links.length,1);
  await tab(q,"history");await q.locator(".record").filter({hasText:"synthetic category cloud"}).filter({hasText:"Synthetic cloud category"}).waitFor();
  await tab(q,"entry");if(await q.locator("#templatePanel").getAttribute("open")===null)await q.locator("#templatePanel summary").click();await q.locator("#templateSelect").locator("option").filter({hasText:"Synthetic custom cloud template"}).waitFor({state:"attached"});
  await tab(q,"settings");await q.locator("#categoryPanel summary").click();await q.locator(".category-record").filter({hasText:"Synthetic cloud category"}).getByRole("button",{name:"Sửa",exact:true}).click();await q.locator("#categoryName").fill("Synthetic cloud renamed");await q.locator("#categorySave").click();await q.waitForFunction(async()=> (await MoneyCategoryStore.snapshot()).meta?.base.catalog[0]?.name==="Synthetic cloud renamed");
  await tab(p,"settings");await p.locator("#categoryCloudCheck").click();await catStatus(p,"Đã đồng bộ (1)");await tab(p,"history");await p.locator(".record").filter({hasText:"synthetic category cloud"}).filter({hasText:"Synthetic cloud renamed"}).waitFor();
  assert.equal(JSON.stringify(remote),ledgerAfterCustom);assert.equal(writes,writesAfterCustom);assert.equal(JSON.parse(remote.json).rows.find(r=>r.note==="synthetic category cloud").category,"Khác");
  console.log("PASS category Cloud opt-in, denial, cross-device assignment/template/rename, ledger unchanged by metadata");
  // P6: exercise the actual bank UI and same mock Firebase payload read by R3.
  const bankGroups=[{key:"p6-expense",amount:32123,direction:"out",when:{date:"2026-01-15",time:"12:34:56"}},{key:"p6-income",amount:76543,direction:"in",when:{date:"2026-01-15",time:"12:35:00"}}];
  const bankFile={name:"synthetic-bank.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({format:"smart-money-bank-review-v1",groups:bankGroups}))};
  const importBank=async(page)=>{await tab(page,"history");if(await page.locator("#bankReview").getAttribute("open")===null)await page.locator("#bankReview summary").click();await page.locator("#bankImport").setInputFiles(bankFile);await page.locator('[data-bank-key="p6-income"]').waitFor();};
  const bankStart=await snap(p),remoteStart=JSON.stringify(remote),writesStart=writes;
  assert.equal(bankStart.state.rows.length,5);
  await importBank(p);assert.deepEqual(await snap(p),bankStart);assert.equal(writes,writesStart);
  assert.equal(await p.locator('[data-bank-key="p6-expense"]').getAttribute("data-bank-status"),"NOT_FOUND");
  await p.locator('[data-bank-key="p6-expense"]').getByRole("button",{name:"Thêm",exact:true}).click();
  await p.locator("#bankCategory").selectOption({label:"Synthetic cloud renamed"});await p.locator("#bankPayment").selectOption("Chuyển khoản");await p.locator("#bankNote").fill("P6 synthetic bank expense");
  assert.deepEqual(await snap(p),bankStart);assert.equal(writes,writesStart);
  a.offline(true);await p.getByRole("button",{name:"Lưu giao dịch này",exact:true}).click();await waitRows(p,6);
  await p.locator('[data-bank-key="p6-expense"][data-bank-status="SAVED"]').waitFor();
  await p.waitForFunction(()=>document.getElementById("cloudStatus").classList.contains("negative"));
  const expense=(await snap(p)).state.rows.find(r=>r.note==="P6 synthetic bank expense");
  assert.equal(expense.date,"2026-01-15T05:34:56.000Z");assert.equal(expense.type,"Chi");assert.equal(expense.amount,32123);
  assert.equal(JSON.stringify(remote),remoteStart);assert.equal(writes,writesStart);
  a.offline(false);await tab(p,"settings");await p.locator("#cloudCheck").click();await status(p);
  await p.waitForFunction(async id=>(await MoneyCategoryStore.snapshot()).meta?.base.links.some(l=>l.rowId===id),expense.id);
  assert.deepEqual(JSON.parse(remote.json).rows.find(r=>r.id===expense.id),expense);
  assert.equal(writes,writesStart+1);
  await tab(p,"history");await p.locator('[data-bank-key="p6-income"][data-bank-status="NOT_FOUND"]').waitFor();
  await p.locator('[data-bank-key="p6-income"]').getByRole("button",{name:"Thêm",exact:true}).click();
  await p.locator("#bankCategory").selectOption("builtin:Thu khác");await p.locator("#bankPayment").selectOption("Chuyển khoản");await p.locator("#bankNote").fill("P6 synthetic bank income");
  await p.getByRole("button",{name:"Lưu giao dịch này",exact:true}).click();await waitRows(p,7);await status(p);
  await p.locator('[data-bank-key="p6-income"][data-bank-status="SAVED"]').waitFor();
  const bankEnd=await snap(p),income=bankEnd.state.rows.find(r=>r.note==="P6 synthetic bank income");
  assert.equal(income.date,"2026-01-15T05:35:00.000Z");assert.equal(income.type,"Thu");assert.equal(income.amount,76543);
  assert.equal(writes,writesStart+2);
  for(const old of bankStart.state.rows)assert.deepEqual(bankEnd.state.rows.find(r=>r.id===old.id),old);
  assert.deepEqual(JSON.parse(remote.json).rows.find(r=>r.id===income.id),income);
  await tab(q,"settings");await q.locator("#cloudCheck").click();await status(q);await waitRows(q,7);
  await q.locator("#categoryCloudCheck").click();await q.waitForFunction(async id=>(await MoneyCategoryStore.snapshot()).data.links.some(l=>l.rowId===id),expense.id);
  assert.deepEqual((await snap(q)).state.rows.slice().sort((a,b)=>a.id.localeCompare(b.id)),bankEnd.state.rows.slice().sort((a,b)=>a.id.localeCompare(b.id)));
  await importBank(q);
  for(const key of ["p6-expense","p6-income"])assert.equal(await q.locator('[data-bank-key="'+key+'"]').getAttribute("data-bank-status"),"EXACT_FIELDS_REVIEW");
  assert.equal((await snap(q)).state.rows.length,7);assert.equal(writes,writesStart+2);
  await tab(q,"report");await q.locator("#dateFrom").fill("2026-01-15");await q.locator("#dateTo").fill("2026-01-15");
  assert.equal(await q.locator("#income").textContent(),"76.543 đ");assert.equal(await q.locator("#expense").textContent(),"32.123 đ");assert.equal(await q.locator("#net").textContent(),"44.420 đ");assert.equal(await q.locator("#count").textContent(),"2");
  assert.match(await q.locator("#groups").textContent(),/Synthetic cloud renamed/);
  // Actual Widget R3 reader against exact payload produced by the PWA, not a hand-built ledger.
  const widgetSrc=fs.readFileSync(path.join(__dirname,"widget/SmartMoneyWidgetR3.js"),"utf8");
  const {makeWidgetCloud,modelR3}=new Function(widgetSrc.slice(0,widgetSrc.indexOf("async function requestJSON("))+"\nreturn {makeWidgetCloud,modelR3};")();
  const vaultMap=new Map(),widgetCalls=[],now=new Date(2026,0,15,18);
  const widget=makeWidgetCloud({now:()=>now,vault:{get:k=>vaultMap.get(k)??null,set:(k,v)=>vaultMap.set(k,v),remove:k=>vaultMap.delete(k)},request:async(url,opt)=>{
   widgetCalls.push({url,method:opt.method});
   if(url.includes("signInWithPassword"))return {status:200,data:{localId:"owner",idToken:"test-token",refreshToken:"test-refresh"}};
   if(url.includes("securetoken"))return {status:200,data:{user_id:"owner",id_token:"test-token",refresh_token:"test-refresh"}};
   assert.ok(url.includes("/users/owner/money-v1.json?auth=")&&opt.method==="GET");return {status:200,data:remote};
  }});
  const live=await widget.signIn("fixture@example.test","fixture"),fresh=await widget.refreshSummary();
  assert.equal(live.kind,"live");assert.equal(fresh.kind,"live");assert.equal(fresh.summary.expense,32123);assert.equal(fresh.summary.count,2);
  const expectedMonth=JSON.parse(remote.json).rows.filter(r=>{const d=new Date(r.date);return r.type==="Chi"&&d.getFullYear()===2026&&d.getMonth()===0&&d.getDate()<=15;}).reduce((sum,r)=>sum+r.amount,0);
  assert.equal(fresh.summary.monthExpense,expectedMonth);assert.equal(modelR3("summary",fresh,false,now).amount,"32.123 đ");
  assert.ok(widgetCalls.filter(c=>c.url.includes("firebasedatabase.app")).every(c=>c.method==="GET"));assert.equal(writes,writesStart+2);
  console.log("PASS P6 bank UI -> offline local commit -> Cloud retry -> second device -> custom category report -> actual Widget R3 read; reimport no write");
  console.log("PASS browser IndexedDB, native input, first backup, opt-in migration, cross-context, quick route, offline retry, delete");
 }finally{for(const c of contexts)await c.close();await browser.close();server.close();}
}
main().catch(e=>{console.error(e);server.close();process.exitCode=1;});
