"use strict";
// Opt-in sidecar only. Never modifies money-v1 or legacy template payloads.
function makeCategorySync(K,T){
 const empty=()=>({catalog:[],links:[],customTemplates:[]}),equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const sorted=(rows,key)=>rows.slice().sort((a,b)=>a[key]<b[key]?-1:a[key]>b[key]?1:0);
 function canonical(v){
  if(!v||typeof v!=="object")throw Error("Kho danh mục không hợp lệ.");
  return {catalog:K.validate(v.catalog),links:sorted(K.validateLinks(v.links),"rowId"),customTemplates:sorted(T.validateCustom(v.customTemplates),"id")};
 }
 const same=(a,b)=>equal(canonical(a),canonical(b));
 function choose(old,here,there,label){
  if(equal(here,there))return here;
  if(equal(here,old))return there;
  if(equal(there,old))return here;
  throw Error("Xung đột "+label+"; giữ nguyên dữ liệu.");
 }
 function mergeRows(base,local,remote,key,label){
  const maps=[base,local,remote].map(rows=>new Map(rows.map(r=>[r[key],r]))),ids=new Set(maps.flatMap(m=>[...m.keys()])),out=[];
  for(const id of ids){const row=choose(...maps.map(m=>m.get(id)),label);if(row)out.push(row);}
  return out;
 }
 function merge(base,local,remote){
  const [b,l,r]=[base,local,remote].map(canonical);
  // Catalog order is meaningful. Concurrent edits to the ordered catalog
  // stop rather than silently choosing a device's order or name.
  let catalog;
  if(!b.catalog.length&&l.catalog.length&&r.catalog.length){
   const map=new Map(l.catalog.map(c=>[c.id,c]));catalog=l.catalog.slice();
   for(const c of r.catalog){if(map.has(c.id)){if(!equal(map.get(c.id),c))throw Error("Xung đột danh mục; giữ nguyên dữ liệu.");}else{map.set(c.id,c);catalog.push(c);}}
   // Only merge initial order when common IDs have the same relative order.
   const shared=new Set(l.catalog.filter(c=>r.catalog.some(x=>x.id===c.id)).map(c=>c.id));
   if(!equal(l.catalog.filter(c=>shared.has(c.id)).map(c=>c.id),r.catalog.filter(c=>shared.has(c.id)).map(c=>c.id)))throw Error("Xung đột thứ tự danh mục.");
  }else catalog=choose(b.catalog,l.catalog,r.catalog,"danh mục hoặc thứ tự");
  return canonical({catalog,links:mergeRows(b.links,l.links,r.links,"rowId","liên kết danh mục"),customTemplates:mergeRows(b.customTemplates,l.customTemplates,r.customTemplates,"id","mẫu tùy chỉnh")});
 }
 function check(s,uid){if(!uid||s.ledgerUid!==uid||s.meta&&s.meta.uid!==uid)throw Error("Danh mục chưa liên kết đúng tài khoản Cloud.");}
 async function sync({store,cloud,uid,attach=false,confirmAttach=()=>false}){
  const snap=await store.snapshot();check(snap,uid);if(!snap.meta&&!attach)return {enabled:false};
  const remote=await cloud.readCategories(uid);let next;
  if(!snap.meta){
   next=merge(empty(),snap.data,remote.data??empty());
   if(!confirmAttach({local:canonical(snap.data),remote:canonical(remote.data??empty()),result:next}))return {enabled:false};
   await store.backup(snap,uid);
  }else{
   if(remote.data===null)throw Error("Kho danh mục Cloud trống bất thường; chưa đồng bộ.");
   next=merge(snap.meta.base,snap.data,remote.data);
  }
  if(remote.data===null||!same(next,remote.data))await cloud.writeCategories(uid,next,remote.etag);
  const verified=await cloud.readCategories(uid);
  if(verified.data===null||!same(next,verified.data))throw Error("Chưa xác minh danh mục Cloud; giữ dữ liệu cục bộ.");
  const result=await store.commit(snap,{uid,base:next},merge);
  return {enabled:true,count:result.catalog.length,pending:!same(result,next)};
 }
 return {empty,canonical,same,merge,sync};
}
if(typeof module!=="undefined")module.exports=makeCategorySync;
else window.MoneyCategorySync=makeCategorySync(MoneyCategories,MoneyTemplates);
