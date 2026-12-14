"use strict";
const MoneyReport = (function reportFactory(X){
 const $=id=>document.getElementById(id),fmt=n=>new Intl.NumberFormat("vi-VN").format(n)+" đ";
 const palette=["#2563eb","#f59e0b","#8b5cf6","#e85d75","#0891b2","#22a06b","#ea7835","#64748b","#6366f1"];
 function svg(tag,attrs={}){const e=document.createElementNS("http://www.w3.org/2000/svg",tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));return e;}
 function el(tag,value,cls){const e=document.createElement(tag);if(value!==undefined)e.textContent=value;if(cls)e.className=cls;return e;}
 let active="month";
 function setPeriod(mode,now=new Date()){active=mode;if(mode!=="custom"){const p=X.preset(mode,now);$("dateFrom").value=p.from;$("dateTo").value=p.to;}for(const b of document.querySelectorAll("[data-period]")){const yes=b.dataset.period===mode;b.classList.toggle("selected",yes);b.setAttribute("aria-pressed",String(yes));}syncDates();}
 const dateText=s=>s.split("-").reverse().join("/");
 function syncDates(){for(const id of ["dateFrom","dateTo"]){const v=$(id).value;$(id+"Text").textContent=v?dateText(v):"dd/mm/yyyy";}}
 function progress(n,max,cls,label){const p=el("progress",undefined,cls);p.max=max;p.value=Math.abs(n);p.setAttribute("aria-label",label+" "+fmt(n));return p;}
 function render(rows,classify=null){
  try{
   if(active!=="custom"){const p=X.preset(active);$("dateFrom").value=p.from;$("dateTo").value=p.to;}
   syncDates();
   const from=$("dateFrom").value,to=$("dateTo").value,t=X.summarize(rows,from,to,new Date(),classify);
   $("reportError").hidden=true;$("reportContent").hidden=false;$("periodLabel").textContent=dateText(from)+" – "+dateText(to);
   for(const k of ["income","expense","net","today"])$(k).textContent=fmt(t[k]);$("net").classList.toggle("negative",t.net<0);$("count").textContent=String(t.count);
   const root=$("comparison");root.replaceChildren();const max=Math.max(t.income,t.expense,Math.abs(t.net),1);
   for(const [title,n,cl] of [["Thu",t.income,"income-bar"],["Chi",t.expense,"expense-bar"],["Chênh lệch",t.net,t.net<0?"expense-bar":"net-bar"]]){
    const line=el("div",undefined,"chart-line"),label=el("div",undefined,"between");label.append(el("span",title),el("strong",fmt(n)));line.append(label,progress(n,max,cl,title));root.append(line);
   }
   const donut=$("donut"),groups=$("groups");donut.replaceChildren();groups.replaceChildren();const parts=(t.groupDetails||Object.entries(t.groups).map(([name,amount])=>({name,amount}))).sort((a,b)=>b.amount-a.amount);
   if(!parts.length)donut.append(el("p","Chưa có khoản chi trong kỳ.","muted"));
   else{
    const chart=svg("svg",{viewBox:"0 0 160 160",role:"img","aria-label":"Biểu đồ chi theo danh mục"}),r=58,c=2*Math.PI*r;let offset=0;
    chart.append(svg("circle",{cx:80,cy:80,r,fill:"none",stroke:"#dbe4f0","stroke-width":24}));
    parts.forEach(({name,amount:n,color:customColor},i)=>{const color=customColor||palette[i%palette.length],length=n/t.expense*c;
     chart.append(svg("circle",{cx:80,cy:80,r,fill:"none",stroke:color,"stroke-width":24,"stroke-dasharray":length+" "+Math.max(0,c-length),"stroke-dashoffset":-offset,transform:"rotate(-90 80 80)"}));offset+=length;
     const line=el("div",undefined,"legend-row"),dot=svg("svg",{viewBox:"0 0 12 12",width:12,height:12,"aria-hidden":"true"});dot.append(svg("circle",{cx:6,cy:6,r:5,fill:color}));
     line.append(dot,el("span",name+" · "+new Intl.NumberFormat("vi-VN",{maximumFractionDigits:1}).format(n/t.expense*100)+"%"),el("strong",fmt(n)));groups.append(line);
    });
    const center=svg("text",{x:80,y:84,"text-anchor":"middle",class:"donut-text"});center.textContent="Chi tiêu";chart.append(center);donut.append(chart);
   }
   const trend=$("trend");trend.replaceChildren();$("trendLabel").textContent="Theo "+({day:"ngày",week:"tuần (thứ 2)",month:"tháng",year:"năm"})[t.grain]+" · chỉ kỳ có giao dịch";
   if(!t.buckets.length)trend.append(el("p","Chưa có giao dịch trong kỳ.","muted"));
   const maxTrend=t.buckets.reduce((m,b)=>Math.max(m,b.income,b.expense),1);
   for(const b of t.buckets){const group=el("div",undefined,"trend-row");group.append(el("strong",t.grain==="day"||t.grain==="week"?dateText(b.key):t.grain==="month"?b.key.split("-").reverse().join("/"):b.key));
    for(const [n,cl,txt] of [[b.income,"income-bar","Thu"],[b.expense,"expense-bar","Chi"]]){const line=el("div",undefined,"trend-line");line.append(el("span",txt),progress(n,maxTrend,cl,txt),el("span",fmt(n)));group.append(line);}trend.append(group);
   }
  }catch(e){$("reportContent").hidden=true;$("reportError").hidden=false;$("reportError").textContent=e.message;}
 }
 return {setPeriod,render};
})(MoneyExtra);
