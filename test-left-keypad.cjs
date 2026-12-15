"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs");
const read=name=>fs.readFileSync(__dirname+"/"+name,"utf8"),html=read("index.html"),app=read("app.js"),C=require("./core.js");
assert.ok(!/id="(?:keypad|keypadSide|nativeInput)"|data-key=|keypad-side\.js/.test(html));
const amount=html.match(/<input id="amount"[^>]*>/)[0];
assert.ok(amount.includes('type="text"')&&amount.includes('inputmode="text"')&&!amount.includes("readonly"));
assert.ok(!/nativeInput|data-key/.test(app));
for(const [input,want] of [["1k",1000],["25k",25000],["1m",1000000],["1.5m",1500000],["1,5m",1500000],["1K",1000],["25000",25000],["25.000",25000],["0",null],["abc",null],["-1k",null]])assert.equal(C.money(input),want);
assert.ok(app.includes('indexedDB.open("smart-money-pwa-v1",1)'));
assert.ok(app.includes("Lưu trên thiết bị · V1.5.0-p6fast")&&read("sw.js").includes('CACHE="smart-money-pwa-static-1.5.0-p6fast"'));
for(const asset of ["bank-reconcile.js","bank-review-ui.js"]){
 assert.ok(html.includes('src="./'+asset+'"')&&read("sw.js").includes('"./'+asset+'"'),"Bank module must be included in HTML and offline cache");
}
console.log("PASS native amount input, k/m parsing, invalid input, DB identity, cache version");
