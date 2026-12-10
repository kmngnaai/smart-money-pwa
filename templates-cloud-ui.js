"use strict";
function mountTemplateCloud({doc,host,cloud,store,sync,confirmAttach}){
 const $=id=>doc.getElementById(id),enable=$("templateCloudEnable"),check=$("templateCloudCheck"),status=$("templateCloudStatus");
 let busy=false,again=false,epoch=0;
 const uid=()=>host.MoneyCloudPhase==="ready"?cloud.credential()?.uid:null;
 function show(text,error=false){status.textContent=text;status.classList.toggle("negative",error);}
 function render(){enable.disabled=check.disabled=busy||!uid();}
 async function run(attach=false){
  const owner=uid();if(!owner){render();return;}
  if(busy){again=true;return;}
  busy=true;render();const current=epoch;
  try{
   const s=await store.snapshot();if(current!==epoch||uid()!==owner)return;
   if(!s.meta&&!attach){show("Mẫu: Chưa bật đồng bộ Cloud.");return;}
   show("Mẫu: Đang đồng bộ…");
   const result=await sync({store,cloud,uid:owner,attach,confirmAttach});
   if(current!==epoch||uid()!==owner)return;
   show(result.enabled?(result.pending?"Mẫu: Chờ đồng bộ thay đổi mới.":"Mẫu: Đã đồng bộ ("+result.count+")."):"Mẫu: Chưa bật đồng bộ Cloud.");
   if(result.pending)again=true;
  }catch(e){if(current===epoch&&uid()===owner)show("Mẫu: "+(e.message||"Chưa đồng bộ."),true);}
  finally{busy=false;render();if(again){again=false;if(uid())host.setTimeout(()=>run(),0);}}
 }
 enable.addEventListener("click",()=>run(true));check.addEventListener("click",()=>run());
 host.addEventListener("money-cloud-synced",()=>run());
 host.addEventListener("money-template-change",()=>run());
 host.addEventListener("money-cloud-state",()=>{if(host.MoneyCloudPhase==="login"||host.MoneyCloudPhase==="unlinked"){epoch++;show("Mẫu: Chưa kết nối Cloud.");}render();});
 render();
}
if(typeof module!=="undefined")module.exports=mountTemplateCloud;
