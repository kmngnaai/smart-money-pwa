"use strict";
// Full portable data bundle; no Cloud credentials, metadata, or write side effects.
function makeCategoryBackup(C,K,T){
 const format="smart-money-full-backup-v1",same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 function validate(b){
  if(!b||b.format!==format)throw Error("Tệp sao lưu đầy đủ không hợp lệ.");
  return {format,state:C.validate(b.state),catalog:K.validate(b.catalog),links:K.validateLinks(b.links),prefs:K.validatePrefs(b.prefs),templates:T.validate(b.templates),customTemplates:T.validateCustom(b.customTemplates)};
 }
 function encode(data){return validate({...data,format});}
 function mergeRows(a,b,key,validateRows,label){
  const out=[...a],map=new Map(a.map(r=>[r[key],r]));
  for(const r of b){if(map.has(r[key])){if(!same(map.get(r[key]),r))throw Error("Xung đột "+label+"; chưa nhập dữ liệu.");}else{out.push(r);map.set(r[key],r);}}
  return validateRows(out);
 }
 function merge(local,incoming){
  const a=validate(local),b=validate(incoming);
  const state=C.apply(a.state,{kind:"merge",state:b.state});
  const catalog=mergeRows(a.catalog,b.catalog,"id",K.validate,"danh mục");
  const links=mergeRows(a.links,b.links,"rowId",K.validateLinks,"liên kết danh mục");
  const templates=T.apply(a.templates,{kind:"merge",rows:b.templates});
  const customTemplates=mergeRows(a.customTemplates,b.customTemplates,"id",T.validateCustom,"mẫu tùy chỉnh");
  const prefs=a.state.rows.length===0?K.validatePrefs({...b.prefs,...a.prefs}):a.prefs;
  const localIds=new Set(a.state.rows.map(r=>r.id)),localLinks=new Set(a.links.map(r=>r.rowId));
  const attached=b.links.filter(l=>localIds.has(l.rowId)&&!localLinks.has(l.rowId)).length;
  return {bundle:encode({state,catalog,links,prefs,templates,customTemplates}),attached};
 }
 return {format,validate,encode,merge};
}
if(typeof module!=="undefined")module.exports=makeCategoryBackup;
else window.MoneyCategoryBackup=makeCategoryBackup(MoneyCore,MoneyCategories,MoneyTemplates);
