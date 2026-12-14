"use strict";
function mountCategoryCloud({doc,host,cloud,store,sync,confirmAttach}){
 const $=id=>doc.getElementById(id),enable=$("categoryCloudEnable"),check=$("categoryCloudCheck"),status=$("categoryCloudStatus"),header=$("categoryCloudHeader");
 let busy=false,again=false,epoch=0,enabled=false;
 const uid=()=>host.MoneyCloudPhase==="ready"?cloud.credential()?.uid:null;
 function show(text,error=false){status.textContent=header.textContent=text;status.classList.toggle("negative",error);header.classList.toggle("negative",error);}
 function render(){enable.disabled=check.disabled=busy||!uid();enable.hidden=enabled;}
 async function run(attach=false){
  const owner=uid();if(!owner){render();return;}if(busy){again=true;return;}
  busy=true;render();const current=epoch;
  try{
   const s=await store.snapshot();if(current!==epoch||uid()!==owner)return;
   enabled=!!s.meta;
   if(!s.meta&&!attach){show("Danh mục: Chưa bật Cloud.");return;}
   show("Danh mục: Đang đồng bộ…");
   const result=await sync({store,cloud,uid:owner,attach,confirmAttach});
   if(current!==epoch||uid()!==owner)return;
   enabled=result.enabled;show(enabled?(result.pending?"Danh mục: Chờ đồng bộ thay đổi mới.":"Danh mục: Đã đồng bộ ("+result.count+")."):"Danh mục: Chưa bật Cloud.");
   if(result.pending)again=true;
  }catch(e){if(current===epoch&&uid()===owner)show("Danh mục: "+(e.message||"Chưa đồng bộ."),true);}
  finally{busy=false;render();if(again){again=false;if(uid())host.setTimeout(()=>run(),0);}}
 }
 enable.addEventListener("click",()=>run(true));check.addEventListener("click",()=>run());
 host.addEventListener("money-cloud-synced",()=>run());host.addEventListener("money-category-change",()=>run());
 host.addEventListener("money-cloud-state",()=>{if(["login","unlinked","error"].includes(host.MoneyCloudPhase)){epoch++;enabled=false;show("Danh mục: Chưa kết nối Cloud.");}else if(host.MoneyCloudPhase==="checking"&&enabled)show("Danh mục: Chờ kiểm tra Cloud.");render();});
 render();
}
if(typeof module!=="undefined")module.exports=mountCategoryCloud;
