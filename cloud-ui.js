"use strict";
function mountP3({doc,cloud,store,sync,prepare,storage,host,confirmEnable}){
 const $=id=>doc.getElementById(id),form=$("cloudLogin"),email=$("cloudEmail"),password=$("cloudPassword"),remember=$("cloudRemember"),connect=$("cloudConnect"),actions=$("cloudActions"),enable=$("cloudEnable"),check=$("cloudCheck"),logout=$("cloudLogout"),status=$("cloudStatus"),count=$("cloudCount"),header=$("cloudHeader"),last=$("cloudLast");
 const key="smart-money-cloud-session-v1";let uid=null,busy=false,linked=false,keep=false,again=false,started=false,lastSync=null;
 function message(s,error=false,phase="checking"){status.textContent=s;status.classList.toggle("negative",error);host.MoneyCloudPhase=phase;
  const time=lastSync?.toLocaleTimeString("vi-VN",{hour:"2-digit",minute:"2-digit"});
  header.textContent=phase==="ready"?"Cloud: Đã đồng bộ"+(time?" · "+time:""):phase==="checking"?"Cloud: Đang kiểm tra…":phase==="error"?"Cloud: Chưa đồng bộ":phase==="unlinked"?"Cloud: Chưa liên kết":"Cloud: Chưa đăng nhập";
  header.classList.toggle("positive",phase==="ready");header.classList.toggle("negative",phase==="error");
  last.hidden=!lastSync;last.textContent=lastSync?"Đồng bộ thành công gần nhất: "+lastSync.toLocaleString("vi-VN"):"";
  host.dispatchEvent?.(new Event("money-cloud-state"));}
 function render(){form.hidden=!!uid;actions.hidden=!uid;enable.hidden=linked;for(const b of [connect,check,logout,enable,email,password,remember])b.disabled=busy||!store.ready();}
 function forget(){try{storage.removeItem(key);}catch{}}
 function persist(){if(!keep)return;try{const c=cloud.credential();if(c)storage.setItem(key,JSON.stringify(c));}catch{keep=false;message("Đã kết nối nhưng không lưu được phiên đăng nhập.",true,host.MoneyCloudPhase);}}
 async function inspect(){const local=await store.snapshot();if(local.meta&&local.meta.uid!==uid)throw Error("Kho cục bộ đã liên kết tài khoản khác.");linked=!!local.meta;const r=await cloud.read();count.textContent=`Giao dịch cục bộ: ${local.state.rows.length} · Cloud: ${r.state?.rows.length??0}`;message(linked?"Đã liên kết Cloud.":"Đã đăng nhập. Chưa bật đồng bộ.",false,"unlinked");}
 async function synchronize(attach=false,plan=null){host.MoneyCloudReady=false;message("Đang đồng bộ…");const r=await sync({store,cloud,uid,attach,plan});linked=true;count.textContent=`Giao dịch cục bộ: ${r.count} · Cloud: ${r.cloudCount}`;host.MoneyCloudReady=!r.pending;if(!r.pending)lastSync=new Date();message(r.pending?"Có thay đổi mới, chờ đồng bộ.":"Đã đồng bộ.",false,r.pending?"checking":"ready");if(r.pending)again=true;else host.dispatchEvent?.(new Event("money-cloud-synced"));}
 async function run(fn){if(busy)return;busy=true;render();try{await fn();}catch(e){host.MoneyCloudReady=false;count.textContent="";if(uid&&!cloud.credential()){uid=null;linked=false;keep=false;again=false;forget();}message(e?.message||"Chưa đồng bộ; dữ liệu cục bộ vẫn giữ nguyên.",true,"error");}finally{persist();busy=false;render();if(again){again=false;if(uid&&linked)host.setTimeout(()=>tick(),0);}}}
 function tick(){if(!uid||!linked||doc.hidden)return;if(busy){again=true;return;}return run(()=>synchronize());}
 async function connected(result){uid=result.uid;const local=await store.snapshot();if(local.meta&&local.meta.uid!==uid){cloud.signOut();uid=null;linked=false;forget();throw Error("Kho cục bộ đã liên kết tài khoản khác.");}linked=!!local.meta;persist();if(linked)await synchronize();else await inspect();}
 form.addEventListener("submit",e=>{e.preventDefault();if(busy||uid||!store.ready())return;const address=email.value.trim(),secret=password.value;password.value="";keep=remember.checked;if(!keep)forget();return run(async()=>{message("Đang đăng nhập…");await connected(await cloud.signIn(address,secret));email.value="";});});
 enable.addEventListener("click",()=>{if(!uid||linked||busy)return;return run(async()=>{const plan=await prepare({store,cloud,uid});if(confirmEnable(plan))await synchronize(true,plan);});});
 check.addEventListener("click",()=>{if(!uid)return;return run(()=>linked?synchronize():inspect());});
 logout.addEventListener("click",()=>{if(busy)return;cloud.signOut();host.MoneyCloudReady=false;uid=null;linked=false;keep=false;again=false;forget();password.value="";count.textContent="";lastSync=null;message("Đã đăng xuất. Dữ liệu cục bộ vẫn giữ nguyên.",false,"login");render();});
 async function start(){if(started||!store.ready())return;started=true;render();let saved;try{saved=JSON.parse(storage.getItem(key)||"null");}catch{}if(saved){keep=true;remember.checked=true;await run(async()=>{message("Đang khôi phục đăng nhập…");await connected(await cloud.resume(saved));});}else message("Chưa đăng nhập.",false,"login");}
 host.addEventListener("money-local-ready",start);host.addEventListener("money-local-change",tick);host.addEventListener("online",()=>{if(!uid&&started&&!busy){started=false;start();}else tick();});doc.addEventListener("visibilitychange",()=>{if(!doc.hidden)tick();});host.setInterval(tick,60000);
 host.MoneyCloudCheckQuick=()=>{if(!started)return start();if(!busy&&uid&&linked)return tick();};
 render();start();
}
if(typeof module!=="undefined")module.exports=mountP3;
else {try{
 const cloud=makeMoneyCloud({base:"https://smart-money-327bf-default-rtdb.asia-southeast1.firebasedatabase.app",key:"AIzaSyBCVm7NERu-tCw0L6yLDLxH4wSfaQnAzeA",validate:MoneyCore.validate});
 const storage={getItem:k=>window.localStorage.getItem(k),setItem:(k,v)=>window.localStorage.setItem(k,v),removeItem:k=>window.localStorage.removeItem(k)};
 mountTemplateCloud({doc:document,host:window,cloud,store:window.MoneyTemplateStore,sync:window.MoneyTemplateSync.sync,confirmAttach:p=>confirm("Bật đồng bộ mẫu với tài khoản Cloud đang liên kết?\\nThiết bị: "+p.local+" · Cloud: "+p.remote+" · Sau gộp: "+p.result+"\\nKhông thay đổi giao dịch. Ứng dụng lưu bản sao mẫu trước khi liên kết.")});
 mountCategoryCloud({doc:document,host:window,cloud,store:window.MoneyCategoryStore,sync:window.MoneyCategorySync.sync,confirmAttach:p=>confirm("Bật đồng bộ danh mục, liên kết giao dịch và mẫu tùy chỉnh?\nThiết bị: "+p.local.catalog.length+" danh mục / "+p.local.links.length+" liên kết · Cloud: "+p.remote.catalog.length+" / "+p.remote.links.length+" · Sau gộp: "+p.result.catalog.length+" / "+p.result.links.length+".\nCó thể nhận liên kết cho giao dịch hiện có nếu khớp chính xác. Không sửa số tiền. Lưu bản sao trước khi bật.")});
 mountP3({doc:document,cloud,store:window.MoneySyncStore,sync:window.MoneySync.sync,prepare:window.MoneySync.prepare,storage,host:window,confirmEnable:p=>{
 const fmt=t=>t? t.count+" giao dịch | Thu "+t.income.toLocaleString("vi-VN")+" đ | Chi "+t.expense.toLocaleString("vi-VN")+" đ":"Chưa có kho";
 const mode={upload:"Đưa dữ liệu thiết bị lên Cloud",download:"Nhận dữ liệu Cloud vào thiết bị trống",match:"Liên kết hai kho giống nhau"}[p.mode];
 return confirm(mode+"\nThiết bị: "+fmt(p.localTotals)+"\nCloud: "+fmt(p.cloudTotals)+"\nSau liên kết: "+fmt(p.resultTotals)+"\n\nHãy sao lưu JSON ra Tệp trước. Ứng dụng cũng lưu bản sao cục bộ trước khi liên kết. Xác nhận?");
 }});
}catch{document.getElementById("cloudStatus").textContent="Chưa mở được Cloud. Vẫn có thể nhập liệu cục bộ.";document.getElementById("cloudHeader").textContent="Cloud: Chưa đồng bộ";window.MoneyCloudPhase="error";window.dispatchEvent(new Event("money-cloud-state"));}}
