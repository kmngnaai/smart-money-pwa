"use strict";
(()=>{
 const $=id=>document.getElementById(id),P=MoneyPlan,C=MoneyCore,panel=$("planPanel"),msg=$("planMessage"),itemForm=$("planItemForm");
 const fmt=n=>new Intl.NumberFormat("vi-VN").format(n)+" đ",today=()=>P.day(new Date());
 let plan=null,ledger=null,busy=false,seq=0,editing=null;
 const el=(tag,t)=>{const n=document.createElement(tag);n.textContent=t;return n;};
 const btn=(t,f)=>{const b=el("button",t);b.type="button";b.className="small";b.onclick=f;return b;};
 function amount(id,zero=false){const v=$(id).value.trim();if(zero&&v==="0")return 0;const n=C.money(v);if(n===null)throw Error("Nhập số tiền hợp lệ.");return n;}
 function header(){const p=plan||{name:"Mục tiêu tiết kiệm",start:today(),end:today(),opening:0,target:20000000};for(const [id,v] of Object.entries({planName:p.name,planStart:p.start,planEnd:p.end,planOpening:p.opening,planTarget:p.target}))$(id).value=v;$("planDetail").hidden=!plan;}
 function resetItem(){editing=null;itemForm.reset();$("planItemDate").value=plan?.start||today();$("planItemSave").textContent="Thêm khoản dự trù";}
 function render(){
  const root=$("planItems");root.replaceChildren();if(!plan||!ledger)return;
  const r=P.calculate(plan,ledger,C);
  for(const [id,v] of Object.entries({planActualIn:r.actualIn,planActualOut:r.actualOut,planCurrent:r.current,planForecastIn:r.forecastIn,planForecastOut:r.forecastOut,planProjected:r.projected,planGap:r.gap}))$(id).textContent=fmt(v);
  $("planProgress").value=Math.max(0,Math.min(100,r.projected/plan.target*100));$("planProgressText").textContent="Dự kiến đạt "+(r.projected/plan.target*100).toFixed(1)+"% mục tiêu"+(r.expired?" · Kỳ đã kết thúc":"");
  $("planWarning").textContent=(r.items.some(x=>x.invalidLink)?"Có liên kết không hợp lệ. ":"")+(r.items.some(x=>x.overdue)?"Có khoản quá hạn chưa đối chiếu. ":"")+"Liên kết khoản đã thực hiện để tránh tính trùng. Dự kiến không phải số dư ngân hàng.";
  for(const i of r.items.slice().sort((a,b)=>a.date.localeCompare(b.date))){
   const card=el("article","");card.className="record";card.append(el("strong",(i.type==="Thu"?"+":"−")+fmt(i.amount)+" · "+i.name),el("p",i.date+" · "+(i.settled?"Đã thực hiện: "+fmt(i.actualAmount)+" · Lệch "+fmt(i.variance):i.invalidLink?"Liên kết cần kiểm tra":i.overdue?"Quá hạn · chưa đối chiếu":"Dự kiến")));
   const l=el("label","Liên kết giao dịch thực tế"),s=document.createElement("select"),empty=el("option","Chưa liên kết");empty.value="";s.append(empty);
   const used=new Set(plan.items.filter(x=>x.id!==i.id).map(x=>x.rowId));
   for(const a of r.actual.filter(a=>a.type===i.type&&!used.has(a.id))){const o=el("option",P.day(a.date)+" · "+fmt(a.amount)+" · "+a.category+(a.note?" · "+a.note:""));o.value=a.id;s.append(o);}
   if(i.rowId&&![...s.options].some(o=>o.value===i.rowId)){const o=el("option","Liên kết cũ cần kiểm tra");o.value=i.rowId;s.append(o);}
   s.value=i.rowId||"";s.onchange=()=>{if(s.value&&!window.confirm("Khoản dự trù đã thực hiện đầy đủ? Số thực tế sẽ thay thế số dự kiến.")){s.value=i.rowId||"";return;}save({...plan,items:plan.items.map(x=>x.id===i.id?{...x,rowId:s.value||null}:x)});};l.append(s);card.append(l);
   card.append(btn("Sửa",()=>{editing=i.id;for(const [id,v] of Object.entries({planItemType:i.type,planItemName:i.name,planItemDate:i.date,planItemAmount:i.amount}))$(id).value=v;$("planItemSave").textContent="Cập nhật khoản dự trù";itemForm.scrollIntoView({block:"nearest"});}),btn("Xóa",()=>{if(window.confirm("Xóa dự trù? Không xóa giao dịch thật."))save({...plan,items:plan.items.filter(x=>x.id!==i.id)});}));root.append(card);
  }
 }
 async function load(reset=false){if(busy||!MoneySyncStore.ready())return;const n=++seq;try{const s=await MoneyPlanStore.snapshot();if(n!==seq||busy)return;const changed=JSON.stringify(plan)!==JSON.stringify(s.plan);plan=s.plan;ledger=s.state;if(reset||changed){header();resetItem();}render();}catch(e){msg.textContent=e.message;}}
 async function save(next){if(busy)return;busy=true;++seq;try{const p=P.validate(next);await MoneyPlanStore.save(plan,p);const s=await MoneyPlanStore.snapshot();plan=s.plan;ledger=s.state;header();resetItem();render();msg.textContent="Đã lưu kế hoạch trên thiết bị.";}catch(e){msg.textContent=e.message;}finally{busy=false;}}
 $("planForm").onsubmit=e=>{e.preventDefault();try{save({schema:1,name:$("planName").value,start:$("planStart").value,end:$("planEnd").value,opening:amount("planOpening",true),target:amount("planTarget"),items:plan?.items||[]});}catch(e){msg.textContent=e.message;}};
 itemForm.onsubmit=e=>{e.preventDefault();if(!plan)return;try{const old=plan.items.find(i=>i.id===editing),type=$("planItemType").value,i={id:old?.id||crypto.randomUUID(),type,name:$("planItemName").value,date:$("planItemDate").value,amount:amount("planItemAmount"),rowId:old?.type===type?old.rowId:null};save({...plan,items:old?plan.items.map(x=>x.id===i.id?i:x):[...plan.items,i]});}catch(e){msg.textContent=e.message;}};
 $("planCancelItem").onclick=resetItem;$("planReload").onclick=()=>load(true);panel.addEventListener("toggle",()=>{if(panel.open)load(true);});
 for(const e of ["money-local-ready","money-local-change","money-cloud-synced"])window.addEventListener(e,()=>{if(panel.open)load();});
 header();
})();
