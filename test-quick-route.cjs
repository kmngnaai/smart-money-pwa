"use strict";
const fs=require("node:fs"),assert=require("node:assert/strict"),C=require("./core.js");
const read=n=>fs.readFileSync(__dirname+"/"+n,"utf8");
const X=new Function("MoneyCore",read("extra.js")+"\nreturn MoneyExtra;")(C);
assert.equal(X.quickRoute("#quick-chi"),"Chi");assert.equal(X.quickRoute("#QUICK-THU"),"Thu");assert.equal(X.quickRoute("#chi"),null);assert.equal(X.route("#chi"),"Chi");assert.equal(X.route("#thu"),"Thu");assert.equal(X.quickRoute("#quick-unknown"),null);
const html=read("index.html"),settings=html.slice(html.indexOf('<section data-page="settings"')),entry=html.slice(html.indexOf('<section data-page="entry"'),html.indexOf('<section data-page="report"'));
assert.ok(!html.includes('id="keypadSide"')&&!entry.includes('id="keypad"'));assert.ok(!entry.includes("quick-amounts"));
const app=read("app.js");assert.ok(app.includes('MoneyCloudCheckQuick?.()')&&app.includes('money-cloud-synced')&&app.includes('!window.MoneyCloudReady')&&app.includes('if(busy||pendingQuick||!categoryConfirmed)return;const amount=')&&app.includes('!!pendingQuick||!n||!validDate||!categoryConfirmed'));assert.ok(entry.includes('id="quickStatus"')&&entry.includes('id="quickHelp"')&&!settings.includes('id="quickStatus"')&&!app.includes('Hãy đăng nhập, liên kết và đồng bộ Cloud trước khi ghi từ widget.'));
console.log("PASS quick route mapping, legacy route preservation, native input, gate wiring");
