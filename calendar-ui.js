"use strict";
const MoneyCalendarUI=(function(C,X,M){
 const $=id=>document.getElementById(id),fmt=n=>new Intl.NumberFormat("vi-VN").format(n)+" đ";
 const short=n=>{if(n>=1e9)return Number((n/1e9).toPrecision(2)).toLocaleString("vi-VN")+"tỷ";if(n>=1e6)return Number((n/1e6).toPrecision(2)).toLocaleString("vi-VN")+"tr";if(n>=1e3)return Number((n/1e3).toPrecision(2)).toLocaleString("vi-VN")+"k";return String(n);};
 const el=(tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e;};
 const today=()=>X.day(new Date()),dateText=d=>d.split("-").reverse().join("/");
 let active=false,value=null,selected=null,refresh=null;
 function show(on){active=on;if(on&&value===null){selected=today();value=selected.slice(0,7);}refresh();}
 function move(n){const next=M.shift(value,n);if(!next)return;value=next;const t=today();selected=t.startsWith(value+"-")?t:M.month(value).from;refresh();}
 function mount(onRefresh){
  refresh=onRefresh;
  $("historyListMode").onclick=()=>show(false);$("historyCalendarMode").onclick=()=>show(true);
  $("calendarPrev").onclick=()=>move(-1);$("calendarNext").onclick=()=>move(1);
  $("calendarToday").onclick=()=>{selected=today();value=selected.slice(0,7);refresh();};
  $("calendarAll").onclick=()=>{selected=null;refresh();};
 }
 function render(rows){
  for(const [id,on] of [["historyListMode",!active],["historyCalendarMode",active]]){$(id).classList.toggle("selected",on);$(id).setAttribute("aria-pressed",String(on));}
  $("calendarPanel").hidden=!active;if(!active)return null;
  const m=M.project(rows,value),t=today();
  $("calendarMonth").textContent="Tháng "+value.slice(5)+"/"+value.slice(0,4);
  $("calendarPrev").disabled=!M.shift(value,-1);$("calendarNext").disabled=!M.shift(value,1);
  $("calendarIncome").textContent=fmt(m.total.income);$("calendarExpense").textContent=fmt(m.total.expense);$("calendarNet").textContent=fmt(m.total.net);$("calendarCount").textContent=String(m.total.count);
  const grid=$("calendarGrid");grid.replaceChildren();
  for(let i=0;i<m.offset;i++){const blank=el("div","","calendar-blank");blank.setAttribute("aria-hidden","true");grid.append(blank);}
  for(const d of m.days){
   const b=el("button","","calendar-day");b.type="button";b.dataset.calendarDay=d.date;
   b.classList.toggle("calendar-today",d.date===t);b.classList.toggle("selected",selected===d.date);b.setAttribute("aria-pressed",String(selected===d.date));
   if(d.date===t)b.setAttribute("aria-current","date");
   b.setAttribute("aria-label",dateText(d.date)+", thu "+fmt(d.income)+", chi "+fmt(d.expense)+", "+d.count+" giao dịch");
   b.append(el("strong",String(Number(d.date.slice(-2))),"calendar-number"),el("span",d.income?"+"+short(d.income):"","positive calendar-amount"),el("span",d.expense?"−"+short(d.expense):"","negative calendar-amount"));
   b.onclick=()=>{selected=d.date;refresh();grid.querySelector('[data-calendar-day="'+d.date+'"]')?.focus({preventScroll:true});};grid.append(b);
  }
  $("calendarAll").setAttribute("aria-pressed",String(selected===null));
  const d=selected?m.days[Number(selected.slice(-2))-1]:m.total;
  $("calendarSelection").textContent=(selected?dateText(selected):"Cả tháng")+" · "+d.count+" giao dịch";
  $("calendarSelectionIncome").textContent=fmt(d.income);$("calendarSelectionExpense").textContent=fmt(d.expense);
  return M.range(value,selected);
 }
 return {mount,render};
})(MoneyCore,MoneyExtra,MoneyCalendar);
