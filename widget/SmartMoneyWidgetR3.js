// Smart Money Widget R3 — authenticated read-only Cloud, no ledger writes.
// icon-color: blue; icon-glyph: wallet;
"use strict";
const money = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".") + " đ";
function dayKey(d) {
  return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
}
function snapshot(backup, now = new Date()) {
  if (!backup || backup.schema !== 1 || !Array.isArray(backup.rows)) throw Error("Không phải bản sao Smart Money.");
  const ids = new Set(),day=dayKey(now),month=day.slice(0,7); let expense=0,monthExpense=0,count=0,total=0;
  for (const r of backup.rows) {
    if (!r || typeof r.id!=="string" || !r.id || ids.has(r.id) ||
        !["Thu","Chi"].includes(r.type) || !Number.isSafeInteger(r.amount) || r.amount<=0 ||
        typeof r.date!=="string" || !Number.isFinite(Date.parse(r.date))) throw Error("Giao dịch không hợp lệ hoặc trùng ID.");
    ids.add(r.id); total+=r.amount;
    if (!Number.isSafeInteger(total)) throw Error("Tổng tiền vượt giới hạn.");
    const key=dayKey(new Date(r.date));
    if (r.type==="Chi" && key.slice(0,7)===month && key<=day) monthExpense+=r.amount;
    if (key!==day) continue;
    count++; if (r.type==="Chi") expense+=r.amount;
  }
  // Retain count and the R2 cache key for rollback compatibility; never render count.
  return {day,month,expense,monthExpense,count,importedAt:now.toISOString()};
}
function validSnapshot(s,now) {
  return !!s && s.day===dayKey(now) && Number.isSafeInteger(s.expense) && s.expense>=0 &&
    s.month===dayKey(now).slice(0,7) && Number.isSafeInteger(s.monthExpense) && s.monthExpense>=s.expense &&
    Number.isSafeInteger(s.count) && s.count>=0 && typeof s.importedAt==="string" &&
    Number.isFinite(Date.parse(s.importedAt));
}
function makeWidgetCloud({request,vault,now=()=>new Date()}){
 const base="https://smart-money-327bf-default-rtdb.asia-southeast1.firebasedatabase.app",key="AIzaSyBCVm7NERu-tCw0L6yLDLxH4wSfaQnAzeA";
 const auth="https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key="+encodeURIComponent(key),refresh="https://securetoken.googleapis.com/v1/token?key="+encodeURIComponent(key);
 const credKey="smart-money-widget-r2-auth",cacheKey="smart-money-widget-r2-summary",quickKey="smart-money-widget-r2-quick";
 function get(k){const s=vault.get(k);return s===null?null:JSON.parse(s);}
 function put(k,v){vault.set(k,JSON.stringify(v));}
 function clear(){for(const k of [credKey,cacheKey,quickKey])vault.remove(k);}
 function credentials(){const c=get(credKey);return c&&typeof c.uid==="string"&&c.uid&&typeof c.refresh==="string"&&c.refresh?c:null;}
 function accept(data,isRefresh,expected){
  const uid=isRefresh?data?.user_id:data?.localId,token=isRefresh?data?.id_token:data?.idToken,next=isRefresh?data?.refresh_token:data?.refreshToken;
  if(typeof uid!=="string"||!uid||typeof token!=="string"||!token||typeof next!=="string"||!next||(expected&&uid!==expected))throw Error("Phiên đăng nhập không hợp lệ.");
  return {uid,token,refresh:next};
 }
 async function read(session){
  const r=await request(base+"/users/"+encodeURIComponent(session.uid)+"/money-v1.json?auth="+encodeURIComponent(session.token),{method:"GET"});
  if(r.status===401||r.status===403)return {kind:"denied"};
  if(r.status!==200)throw Error("Không đọc được Cloud.");
  if(r.data===null)return {kind:"empty"};
  if(r.data?.format!==1||typeof r.data.json!=="string")throw Error("Dữ liệu Cloud không hợp lệ.");
  return {kind:"live",summary:snapshot(JSON.parse(r.data.json),now())};
 }
 function cached(uid){const c=get(cacheKey);return c?.uid===uid&&validSnapshot(c.summary,now())?c.summary:null;}
 async function signIn(email,password){
  const r=await request(auth,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,password,returnSecureToken:true})});
  if(r.status!==200)throw Error("Đăng nhập Firebase thất bại.");
  const session=accept(r.data,false),result=await read(session);
  if(result.kind==="denied")throw Error("Tài khoản không có quyền đọc Cloud.");
  clear();put(credKey,{uid:session.uid,refresh:session.refresh});
  if(result.kind==="live")put(cacheKey,{uid:session.uid,summary:result.summary});
  return result;
 }
 async function refreshSummary(){
  let c;try{c=credentials();}catch{return {kind:"locked"};}
  if(!c)return {kind:"login"};
  try{
   const r=await request(refresh,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:"grant_type=refresh_token&refresh_token="+encodeURIComponent(c.refresh)});
   if([400,401,403].includes(r.status)){clear();return {kind:"login"};}
   if(r.status!==200)throw Error("Không làm mới được phiên.");
   let session;try{session=accept(r.data,true,c.uid);}catch{clear();return {kind:"login"};}
   put(credKey,{uid:session.uid,refresh:session.refresh});
   const result=await read(session);
   if(result.kind==="denied"){clear();return {kind:"login"};}
   if(result.kind==="empty"){vault.remove(cacheKey);return result;}
   put(cacheKey,{uid:session.uid,summary:result.summary});return result;
  }catch{let s=null;try{s=cached(c.uid);}catch{}return s?{kind:"stale",summary:s}:{kind:"offline"};}
 }
 function quick(){try{return !!credentials()&&get(quickKey)===true;}catch{return false;}}
 function setQuick(value){if(value&&!credentials())throw Error("Hãy đăng nhập trước.");put(quickKey,!!value);}
 return {signIn,refreshSummary,quick,setQuick,clear};
}
function modelR3(mode,result,quick,now=new Date()){
 const s=result?.summary,kind=result?.kind;
 const ready=quick&&kind!=="login"&&kind!=="locked"&&kind!=="empty";
 const base="https://kmngnaai.github.io/smart-money-pwa/";
 const url=ready?base+(mode==="thu"?"#quick-thu":"#quick-chi"):undefined;
 const monthLabel="T"+(now.getMonth()+1)+": ";
 if(mode==="demo")return {title:"Chi hôm nay · MẪU",amount:money(26000),month:monthLabel+money(1157000),detail:"Mẫu · 10:43"};
 if(mode==="chi"||mode==="thu")return {action:mode,label:mode==="chi"?"Ghi chi":"Ghi thu",detail:ready?"Mở nhập liệu":"Chưa bật",url};
 if(!validSnapshot(s,now)||!["live","stale"].includes(kind))return {title:"Chi hôm nay",amount:"—",month:monthLabel+"—",detail:({login:"Cần đăng nhập",locked:"Mở khóa / kiểm tra",empty:"Chưa liên kết Cloud",offline:"Chưa có dữ liệu hôm nay"})[kind]||"Chưa có dữ liệu",url};
 const d=new Date(s.importedAt),time=String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0");
 return {title:"Chi hôm nay"+(kind==="stale"?" · CŨ":""),amount:money(s.expense),month:monthLabel+money(s.monthExpense),detail:"Cập nhật "+time,url};
}
function addText(w,text,size,bold=false) {
  const t=w.addText(text); t.font=bold?Font.boldSystemFont(size):Font.systemFont(size);
  t.lineLimit=1;t.minimumScaleFactor=0.6;return t;
}
function kindLabel(result,mode){return mode==="demo"?" · MẪU":result?.kind==="stale"?" · CŨ":"";}
function buildWidget(mode,family,result,quick=false,now=new Date()) {
  const m=modelR3(mode,result,quick,now), w=new ListWidget();
  const accessory=family.startsWith("accessory");
  w.setPadding(0,0,0,0); w.spacing=family==="accessoryRectangular"?1:2;w.refreshAfterDate=new Date(now.getTime()+15*60000);if(m.url)w.url=m.url;
  if (!accessory) {w.backgroundColor=new Color("#183D79");w.setPadding(12,12,12,12);}
  if (family==="accessoryInline") {addText(w,m.action?m.label+" · "+m.detail:m.amount==="—"?m.amount+" · "+m.detail:m.amount+" · "+m.month+kindLabel(result,mode),12);return w;}
  if (m.action || family==="accessoryCircular") {
    w.addAccessoryWidgetBackground=true;
    w.addSpacer();
    const line=addText(w,m.action?(m.action==="chi"?"−":"+"):"₫",23,true);line.centerAlignText();
    const label=addText(w,m.action?m.label:"Thu chi",10,true);label.centerAlignText();
    const status=addText(w,m.action?m.detail:mode==="demo"?"Mẫu":result?.kind==="stale"?"Cũ":result?.kind==="live"?"Cloud":"—",8);status.centerAlignText();
    w.addSpacer();return w;
  }
  const rectangular=family==="accessoryRectangular";
  addText(w,m.title,rectangular?11:10,true);
  addText(w,m.amount,rectangular?22:20,true);
  addText(w,m.month,rectangular?14:12,true);
  addText(w,m.detail,9);
  return w;
}

async function requestJSON(url,options){
 const r=new Request(url);r.method=options.method;r.headers=options.headers||{};if(options.body!==undefined)r.body=options.body;r.timeoutInterval=8;r.onRedirect=()=>null;
 const data=await r.loadJSON();return {status:r.response.statusCode,data};
}
const vault={get:k=>Keychain.contains(k)?Keychain.get(k):null,set:(k,v)=>Keychain.set(k,v),remove:k=>{if(Keychain.contains(k))Keychain.remove(k);}};
async function notify(title,message){const a=new Alert();a.title=title;a.message=message;a.addAction("OK");await a.presentAlert();}
async function main(){
 const cloud=makeWidgetCloud({request:requestJSON,vault});
 const param=String(args.widgetParameter||"summary").trim().toLowerCase(),mode=["summary","chi","thu","demo"].includes(param)?param:"summary";
 if(config.runsInWidget){const result=mode==="demo"?null:await cloud.refreshSummary();Script.setWidget(buildWidget(mode,config.widgetFamily||"small",result,cloud.quick()));Script.complete();return;}
 const a=new Alert();a.title="Smart Money Widget R3";a.message="Đọc Cloud, không ghi giao dịch. Số tiền trên màn hình khóa có thể được người khác nhìn thấy.";
 a.addAction("Đăng nhập Firebase");a.addAction("Xem số tiền Cloud");a.addAction(cloud.quick()?"Tắt mở nhanh":"Bật mở nhanh (sau khi kiểm tra PWA và Safari)");a.addAction("Xem mẫu");a.addDestructiveAction("Đăng xuất widget");a.addCancelAction("Đóng");
 const choice=await a.presentSheet();
 try{
  if(choice===0){const login=new Alert();login.title="Firebase Smart Money";login.addTextField("Email","");login.addSecureTextField("Mật khẩu","");login.addAction("Đăng nhập");login.addCancelAction("Hủy");if(await login.presentAlert()===0){const result=await cloud.signIn(login.textFieldValue(0).trim(),login.textFieldValue(1));await buildWidget("summary","accessoryRectangular",result,false).presentAccessoryRectangular();}}
  else if(choice===1)await buildWidget("summary","accessoryRectangular",await cloud.refreshSummary(),cloud.quick()).presentAccessoryRectangular();
  else if(choice===2){if(cloud.quick())cloud.setQuick(false);else{const c=new Alert();c.title="Bật mở nhanh";c.message="Chỉ bật sau khi PWA và Safari đều đã liên kết, đối chiếu cùng dữ liệu và thử đồng bộ thành công. Liên kết sẽ mở trang web, không tự lưu giao dịch.";c.addAction("Đã kiểm tra, bật");c.addCancelAction("Hủy");if(await c.presentAlert()===0)cloud.setQuick(true);}}
  else if(choice===3)await buildWidget("demo","accessoryRectangular",null).presentAccessoryRectangular();
  else if(choice===4){cloud.clear();await notify("Đã đăng xuất widget","Không ảnh hưởng dữ liệu PWA hoặc Cloud.");}
 }catch{await notify("Chưa hoàn thành","Kiểm tra đăng nhập, kết nối hoặc quyền đọc Cloud. Không thay đổi giao dịch.");}
 Script.complete();
}
await main();
