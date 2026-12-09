// Smart Money Widget R1 — read-only pilot; no network, no ledger writes.
// icon-color: blue; icon-glyph: wallet;
"use strict";
const SNAPSHOT_KEY = "smart-money-widget-r1-summary";
const money = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".") + " đ";
function dayKey(d) {
  return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
}
function snapshot(backup, now = new Date()) {
  if (!backup || backup.schema !== 1 || !Array.isArray(backup.rows)) throw Error("Không phải bản sao Smart Money.");
  const ids = new Set(); let expense=0,count=0,total=0;
  for (const r of backup.rows) {
    if (!r || typeof r.id!=="string" || !r.id || ids.has(r.id) ||
        !["Thu","Chi"].includes(r.type) || !Number.isSafeInteger(r.amount) || r.amount<=0 ||
        typeof r.date!=="string" || !Number.isFinite(Date.parse(r.date))) throw Error("Giao dịch không hợp lệ hoặc trùng ID.");
    ids.add(r.id); total+=r.amount;
    if (!Number.isSafeInteger(total)) throw Error("Tổng tiền vượt giới hạn.");
    if (dayKey(new Date(r.date))!==dayKey(now)) continue;
    count++; if (r.type==="Chi") expense+=r.amount;
  }
  return {day:dayKey(now),expense,count,importedAt:now.toISOString()};
}
function validSnapshot(s,now) {
  return !!s && s.day===dayKey(now) && Number.isSafeInteger(s.expense) && s.expense>=0 &&
    Number.isSafeInteger(s.count) && s.count>=0 && typeof s.importedAt==="string" &&
    Number.isFinite(Date.parse(s.importedAt));
}
function viewModel(mode, s, now = new Date()) {
  if (mode==="demo") return {title:"Chi hôm nay · MẪU",amount:money(1100000),detail:"8 giao dịch · Mẫu"};
  if (mode==="chi" || mode==="thu") return {action:mode,label:mode==="chi"?"Ghi chi":"Ghi thu",detail:"Chờ sync"};
  if (!validSnapshot(s,now)) return {title:"Chi hôm nay",amount:"—",detail:"Chưa có bản chụp hôm nay"};
  return {title:"Chi hôm nay · Bản chụp",amount:money(s.expense),detail:s.count+" giao dịch · Chụp "+s.day.split("-").reverse().slice(0,2).join("/")};
}
function addText(w,text,size,bold=false) {
  const t=w.addText(text); t.font=bold?Font.boldSystemFont(size):Font.systemFont(size);
  t.lineLimit=1;t.minimumScaleFactor=0.6;return t;
}
function buildWidget(mode,family,s,now=new Date()) {
  const m=viewModel(mode,s,now), w=new ListWidget();
  const accessory=family.startsWith("accessory");
  w.setPadding(0,0,0,0); w.spacing=2;
  if (!accessory) {w.backgroundColor=new Color("#183D79");w.setPadding(12,12,12,12);}
  if (family==="accessoryInline") {addText(w,m.action?m.label+" · Chờ sync":m.amount+" · "+(mode==="demo"?"Mẫu":m.amount==="—"?"Chưa có dữ liệu":"Bản chụp"),12);return w;}
  if (m.action || family==="accessoryCircular") {
    w.addAccessoryWidgetBackground=true;
    w.addSpacer();
    const line=addText(w,m.action?(m.action==="chi"?"−":"+"):"₫",23,true);line.centerAlignText();
    const label=addText(w,m.action?m.label:"Thu chi",10,true);label.centerAlignText();
    const status=addText(w,m.action?"Chờ sync":mode==="demo"?"Mẫu":"Bản chụp",8);status.centerAlignText();
    w.addSpacer();return w;
  }
  addText(w,m.title,11,true);
  addText(w,m.amount,23,true);
  addText(w,m.detail,10);
  // No URL during R1: tapping must not silently open the separate Safari ledger.
  return w;
}
function loadSnapshot() {
  try {return Keychain.contains(SNAPSHOT_KEY)?JSON.parse(Keychain.get(SNAPSHOT_KEY)):null;}
  catch (_) {return null;}
}
async function notify(title,message) {
  const a=new Alert();a.title=title;a.message=message;a.addAction("OK");await a.presentAlert();
}
async function main() {
  const mode=String(args.widgetParameter||"summary").trim().toLowerCase();
  if (config.runsInWidget) {
    Script.setWidget(buildWidget(mode,config.widgetFamily||"small",loadSnapshot()));
    Script.complete();return;
  }
  const a=new Alert();a.title="Smart Money Widget R1";a.message="Bản thử widget. Chưa có Cloud Sync; không ghi giao dịch từ đây.";
  a.addAction("Xem mẫu 1.100.000 đ");a.addAction("Đọc bản sao JSON");a.addAction("Xem bản chụp");a.addDestructiveAction("Xóa bản chụp widget");a.addCancelAction("Đóng");
  const choice=await a.presentSheet();
  try {
    if (choice===0) await buildWidget("demo","accessoryRectangular",null).presentAccessoryRectangular();
    else if (choice===1) {
      const paths=await DocumentPicker.open(["public.json"]);
      if (paths && paths.length===1) {
        const raw=FileManager.local().readString(paths[0]);
        if (typeof raw!=="string" || raw.length>20000000) throw Error("Không đọc được hoặc tệp quá lớn.");
        const s=snapshot(JSON.parse(raw));Keychain.set(SNAPSHOT_KEY,JSON.stringify(s));
        await buildWidget("summary","accessoryRectangular",s).presentAccessoryRectangular();
      }
    } else if (choice===2) await buildWidget("summary","accessoryRectangular",loadSnapshot()).presentAccessoryRectangular();
    else if (choice===3) {if(Keychain.contains(SNAPSHOT_KEY))Keychain.remove(SNAPSHOT_KEY);await notify("Đã xóa bản chụp","Không ảnh hưởng dữ liệu trong Smart Money.");}
  } catch(e) {await notify("Chưa hoàn thành",String(e.message||e));}
  Script.complete();
}
await main();
