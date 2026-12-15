"use strict";
(()=>{
 const $=id=>document.getElementById(id),P=MoneyPlan,C=MoneyCore,panel=$("planPanel"),msg=$("planMessage"),itemForm=$("planItemForm");
 const fmt=n=>new Intl.NumberFormat("vi-VN").format(n)+" đ",today=()=>P.day(new Date());
 let plan=null,ledger=null,catalog=[],links=[],busy=false,seq=0,editing=null,budgetEdit=null,lastReport=null;
 const el=(tag,t)=>{const n=document.createElement(tag);n.textContent=t;return n;};
 const btn=(t,f)=>{const b=el("button",t);b.type="button";b.className="small";b.onclick=f;return b;};
 function amount(id,zero=false){const v=$(id).value.trim();if(zero&&v==="0")return 0;const n=C.money(v);if(n===null)throw Error("Nhập số tiền hợp lệ.");return n;}
 function header(){const p=plan||{name:"Mục tiêu tiết kiệm",start:today(),end:today(),opening:0,target:20000000};for(const [id,v] of Object.entries({planName:p.name,planStart:p.start,planEnd:p.end,planOpening:p.opening,planTarget:p.target}))$(id).value=v;$("planDetail").hidden=!plan;}
 function resetItem(){editing=null;itemForm.reset();$("planItemDate").value=plan?.start||today();$("planItemSave").textContent="Thêm khoản dự trù";}
 function budgetChoices(){
  const select=$("budgetCategory"),previous=select.value;select.replaceChildren();
  const options=[...C.cats.Chi.map(n=>["builtin:Chi:"+n,n]),...catalog.filter(c=>c.type==="Chi").map(c=>[c.id,c.name+(c.archived?" (đã ẩn)":"")])];
  for(const [key,name] of options){const o=el("option",name);o.value=key;select.append(o);}
  if(options.some(([key])=>key===previous))select.value=previous;
  return new Map(options);
 }
 function resetBudget(){budgetEdit=null;$("budgetForm").reset();$("budgetMonth").value=plan?.start.slice(0,7)||today().slice(0,7);$("budgetSave").textContent="Thêm ngân sách";budgetChoices();}
 function renderScenario(){
  if(!lastReport)return;
  const parse=id=>{const v=$(id).value.trim();if(!v||v==="0")return 0;const n=C.money(v);if(n===null)throw Error("Nhập số tiền mô phỏng hợp lệ.");return n;};
  try{
   const s=P.scenario(lastReport,parse("scenarioIncome"),parse("scenarioReduction"),parse("scenarioExpense"));
   $("scenarioResult").textContent="Dự kiến "+fmt(s.projected)+" · "+(s.gap?"Còn thiếu "+fmt(s.gap):"Đạt mục tiêu; dư "+fmt(s.surplus));
  }catch(e){$("scenarioResult").textContent=e.message;}
 }
 function renderComparison(){
  lastReport=P.report(plan,ledger,C,today(),MoneyCategories.classifier(catalog,links));const r=lastReport;
  for(const [id,v] of Object.entries({planOriginal:r.original,planVariance:r.variance,planPlannedIn:r.plannedIn,planPlannedOut:r.plannedOut,planExpectedIn:r.projectedIncome,planExpectedOut:r.projectedExpense,planUnlinkedIncome:r.unlinkedIncome,planUnallocatedExpense:r.unallocatedExpense}))$(id).textContent=fmt(v);
  $("planCompareWarning").textContent=(r.possibleOverlap?"Có khả năng khoản thực tế chưa liên kết trùng với dự trù; kiểm tra trước khi tin dự báo. ":"")+(r.overdueCount?"Có "+r.overdueCount+" khoản quá hạn vẫn được giữ trong dự báo. ":"")+(r.expired?"Kỳ đã hết; khoản dự trù chưa xác nhận không phải tiền thực tế. ":"")+"Khoản chưa phân bổ không tự coi là chi vượt kế hoạch. Dự báo chỉ dựa trên khoản đã nhập.";
  const root=$("planMonthly");root.replaceChildren();
  for(const m of r.monthly){
   const card=el("article","");card.className="record";card.dataset.month=m.month;
   card.append(el("strong",m.month),el("p","Thu kế hoạch "+fmt(m.plannedIn)+" · Chi kế hoạch "+fmt(m.plannedOut)),el("p","Thu thực tế "+fmt(m.actualIn)+" · Chi thực tế "+fmt(m.actualOut)),el("p","Thu còn dự kiến "+fmt(m.remainingIn)+" · Chi còn dự kiến "+fmt(m.remainingOut)),el("p","Thu − Chi dự báo "+fmt(m.projectedNet)));root.append(card);
  }
  renderScenario();
 }
 for(const id of ["scenarioIncome","scenarioReduction","scenarioExpense"])$(id).addEventListener("input",renderScenario);
 $("scenarioReset").onclick=()=>{for(const id of ["scenarioIncome","scenarioReduction","scenarioExpense"])$(id).value="";renderScenario();};
 function render(){
  const root=$("planItems");root.replaceChildren();if(!plan||!ledger)return;
  const r=P.calculate(plan,ledger,C,today(),MoneyCategories.classifier(catalog,links));
  for(const [id,v] of Object.entries({planActualIn:r.actualIn,planActualOut:r.actualOut,planCurrent:r.current,planForecastIn:r.forecastIn,planForecastOut:r.forecastOut,planProjected:r.projected,planGap:r.gap}))$(id).textContent=fmt(v);
  $("planProgress").value=Math.max(0,Math.min(100,r.projected/plan.target*100));$("planProgressText").textContent="Dự kiến đạt "+(r.projected/plan.target*100).toFixed(1)+"% mục tiêu"+(r.expired?" · Kỳ đã kết thúc":"");
  $("planWarning").textContent=(r.items.some(x=>x.invalidLink)?"Có liên kết không hợp lệ. ":"")+(r.items.some(x=>x.overdue)?"Có khoản quá hạn chưa đối chiếu. ":"")+"Liên kết khoản đã thực hiện để tránh tính trùng. Dự kiến không phải số dư ngân hàng.";
  renderComparison();
  const budgetRoot=$("budgetRows"),names=budgetChoices();budgetRoot.replaceChildren();
  $("budgetWarning").textContent=r.reviewCount?`${r.reviewCount} khoản chi cần kiểm tra danh mục: đã tính vào thực tế, chưa trừ ngân sách.`:"";
  for(const b of r.budgets){const card=el("article","");card.className="record";const title=el("strong",b.month+" · "+(names.get(b.categoryKey)||"Danh mục không còn khả dụng"));card.append(title,el("p","Ngân sách "+fmt(b.amount)+" · Đã chi "+fmt(b.spent)),el("p",(b.over?"Vượt "+fmt(b.over):"Còn "+fmt(b.left))+(b.closed?" · Tháng đã kết thúc; không chuyển dư sang tháng sau":"")));const progress=document.createElement("progress");progress.max=b.amount;progress.value=Math.min(b.spent,b.amount);card.append(progress,btn("Sửa",()=>{budgetEdit=b.month+"|"+b.categoryKey;$("budgetMonth").value=b.month;if(!names.has(b.categoryKey)){const o=el("option","Danh mục không còn khả dụng");o.value=b.categoryKey;$("budgetCategory").append(o);}$("budgetCategory").value=b.categoryKey;$("budgetAmount").value=b.amount;$("budgetSave").textContent="Cập nhật ngân sách";$("budgetForm").scrollIntoView({block:"nearest"});}),btn("Xóa",()=>{if(window.confirm("Xóa ngân sách? Không xóa giao dịch thật."))save({...plan,budgets:plan.budgets.filter(x=>x.month!==b.month||x.categoryKey!==b.categoryKey)});}));budgetRoot.append(card);}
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
 async function load(reset=false){if(busy||!MoneySyncStore.ready())return;const n=++seq;try{const s=await MoneyPlanStore.snapshot();if(n!==seq||busy)return;const changed=JSON.stringify(plan)!==JSON.stringify(s.plan);plan=s.plan;ledger=s.state;catalog=s.catalog;links=s.links;if(reset||changed){header();resetItem();resetBudget();}render();}catch(e){msg.textContent=e.message;}}
 async function save(next){if(busy)return;busy=true;++seq;try{const p=P.validate(next);await MoneyPlanStore.save(plan,p);const s=await MoneyPlanStore.snapshot();plan=s.plan;ledger=s.state;catalog=s.catalog;links=s.links;header();resetItem();resetBudget();render();msg.textContent="Đã lưu kế hoạch trên thiết bị.";}catch(e){msg.textContent=e.message;}finally{busy=false;}}
 $("planForm").onsubmit=e=>{e.preventDefault();try{save({schema:1,name:$("planName").value,start:$("planStart").value,end:$("planEnd").value,opening:amount("planOpening",true),target:amount("planTarget"),items:plan?.items||[],budgets:plan?.budgets||[]});}catch(e){msg.textContent=e.message;}};
 itemForm.onsubmit=e=>{e.preventDefault();if(!plan)return;try{const old=plan.items.find(i=>i.id===editing),type=$("planItemType").value,i={id:old?.id||crypto.randomUUID(),type,name:$("planItemName").value,date:$("planItemDate").value,amount:amount("planItemAmount"),rowId:old?.type===type?old.rowId:null};save({...plan,items:old?plan.items.map(x=>x.id===i.id?i:x):[...plan.items,i]});}catch(e){msg.textContent=e.message;}};
 $("budgetForm").onsubmit=e=>{e.preventDefault();if(!plan||busy)return;try{const b={month:$("budgetMonth").value,categoryKey:$("budgetCategory").value,amount:amount("budgetAmount")};const next=plan.budgets.filter(x=>x.month+"|"+x.categoryKey!==budgetEdit);save({...plan,budgets:[...next,b]});}catch(e){msg.textContent=e.message;}};
 $("budgetCancel").onclick=resetBudget;
 $("planCancelItem").onclick=resetItem;$("planReload").onclick=()=>load(true);panel.addEventListener("toggle",()=>{if(panel.open)load(true);});
 for(const e of ["money-local-ready","money-local-change","money-cloud-synced","money-category-change"])window.addEventListener(e,()=>{if(panel.open)load();});
 header();
})();
