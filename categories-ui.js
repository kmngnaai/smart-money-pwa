"use strict";
// Catalog-only candidate. No assignment or ledger writes.
const MoneyCategoryUI=(function(K){
 function store(db,op,expected){return new Promise((resolve,reject)=>{
  const t=db.transaction("app",op?"readwrite":"readonly"),o=t.objectStore("app"),r=o.get(K.key);let next,err;
  t.oncomplete=()=>resolve(next);t.onabort=()=>reject(err||t.error||Error("Không lưu được danh mục."));t.onerror=()=>{};
  r.onsuccess=()=>{try{const current=K.validate(r.result??[]);if(op&&JSON.stringify(current)!==JSON.stringify(expected))throw Error("Danh mục đã thay đổi ở cửa sổ khác. Tải lại trước khi sửa.");next=op?K.apply(current,op):current;if(op)o.put(next,K.key);}catch(e){err=e;t.abort();}};
 });}
 function mount(doc,db,notify,onCatalog=()=>{}){
  const $=id=>doc.getElementById(id),panel=$("categoryPanel"),form=$("categoryForm"),list=$("categoryList"),icons={tag:"🏷️",food:"🍜",coffee:"☕",shopping:"🛍️",car:"🚗",home:"🏠",health:"✚",family:"👪",gift:"🎁",work:"💼",money:"💰",other:"•"};
  let rows=[],editing=null,busy=false;
  const opt=(label,value)=>{const x=doc.createElement("option");x.textContent=label;x.value=value;return x;};
  $("categoryColor").replaceChildren(...K.colors.map((v,i)=>opt(["Xanh dương","Vàng","Tím","Hồng","Xanh ngọc","Xanh lá","Cam","Xám"][i],v)));
  $("categoryIcon").replaceChildren(...K.icons.map(v=>opt(icons[v]+" "+({tag:"Nhãn",food:"Ăn uống",coffee:"Cà phê",shopping:"Mua sắm",car:"Xe",home:"Nhà",health:"Sức khỏe",family:"Gia đình",gift:"Quà",work:"Công việc",money:"Tiền",other:"Khác"}[v]),v)));
  function lock(v){busy=v;for(const el of panel.querySelectorAll("button,input,select"))el.disabled=v; $("categoryType").disabled=v||!!editing;}
  function reset(){editing=null;form.reset();$("categorySave").textContent="Thêm danh mục";$("categoryCancel").hidden=true;$("categoryType").disabled=busy;}
  function btn(label,fn){const b=doc.createElement("button");b.type="button";b.className="small";b.textContent=label;b.addEventListener("click",fn);return b;}
  function render(){list.replaceChildren();for(const r of rows){const item=doc.createElement("div");item.className="category-record";item.dataset.categoryId=r.id;const title=doc.createElement("strong");title.textContent=icons[r.icon]+" "+r.name+" · "+r.type+(r.archived?" · Đã ẩn":"");title.className="category-color-"+K.colors.indexOf(r.color);const actions=doc.createElement("div");actions.className="category-actions";
   const peers=rows.filter(x=>x.type===r.type),i=peers.findIndex(x=>x.id===r.id);
   const move=d=>{const other=peers[i+d];if(!other)return;const ids=rows.map(x=>x.id),a=ids.indexOf(r.id),b=ids.indexOf(other.id);[ids[a],ids[b]]=[ids[b],ids[a]];mutate({kind:"reorder",ids});};
   const up=btn("↑",()=>move(-1)),down=btn("↓",()=>move(1));up.setAttribute("aria-label","Lên "+r.name);down.setAttribute("aria-label","Xuống "+r.name);up.disabled=i===0;down.disabled=i===peers.length-1;
   actions.append(btn("Sửa",()=>{editing=r;$("categoryName").value=r.name;$("categoryType").value=r.type;$("categoryColor").value=r.color;$("categoryIcon").value=r.icon;$("categoryType").disabled=true;$("categorySave").textContent="Lưu thay đổi";$("categoryCancel").hidden=false;}),btn(r.archived?"Hiện lại":"Ẩn",()=>mutate({kind:"update",expected:r,row:{...r,archived:!r.archived}})),up,down);item.append(title,actions);list.append(item);}
   $("categoryEmpty").hidden=rows.length>0;
  }
  async function refresh(preserveDraft=false){if(busy)return;lock(true);try{rows=await store(db);onCatalog(rows);if(!preserveDraft)reset();}catch(e){notify(e.message,true);}finally{lock(false);render();}}
  async function mutate(op){if(busy)return;lock(true);try{rows=await store(db,op,rows);onCatalog(rows,true);reset();notify("Đã lưu danh mục trên thiết bị.");}catch(e){notify(e.message,true);}finally{lock(false);render();}}
  form.addEventListener("submit",e=>{e.preventDefault();if(busy)return;const row={id:editing?.id||"custom:"+crypto.randomUUID(),type:$("categoryType").value,name:$("categoryName").value.trim(),color:$("categoryColor").value,icon:$("categoryIcon").value,archived:editing?.archived??false};mutate(editing?{kind:"update",expected:editing,row}:{kind:"add",row});});
  $("categoryCancel").addEventListener("click",reset);$("categoryRefresh").addEventListener("click",()=>refresh());panel.addEventListener("toggle",()=>{if(panel.open)refresh(true);});
  return {refresh};
 }
 return {store,mount};
})(MoneyCategories);
