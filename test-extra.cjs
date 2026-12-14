const assert=require("node:assert/strict"),fs=require("node:fs");const C=require("./core.js");const X=new Function("MoneyCore",fs.readFileSync(__dirname+"/extra.js","utf8")+"\nreturn MoneyExtra;")(C);
const sequence=keys=>keys.reduce((s,k)=>X.keypad(s,k),"");
for(const [keys,want] of [[["2","5","K"],"25000"],[["1",".","5","M"],"1500000"],[["2","5","0","000"],"250000"],[["1","2","back"],"1"],[["1","C"],""],[["preset:50k"],"50000"],[["0","0","5"],"5"],[["K"],""],[["1",".","."],"1."]])assert.equal(sequence(keys),want);
const now=new Date(2026,11,9,12);assert.deepEqual(X.preset("week",now),{from:"2026-12-07",to:"2026-12-13"});assert.deepEqual(X.preset("month",new Date(2024,1,8)),{from:"2024-02-01",to:"2024-02-29"});assert.deepEqual(X.preset("year",now),{from:"2026-01-01",to:"2026-12-31"});assert.equal(X.parseDay("2026-02-29"),null);
const row=(d,t,a,c="Ăn uống")=>({date:d.toISOString(),type:t,amount:a,category:c});const rows=[row(new Date(2026,11,6,23,59),"Chi",900),row(new Date(2026,11,7,0,0),"Thu",100000,"Lương"),row(new Date(2026,11,9),"Chi",25000),row(new Date(2026,11,13,23,59,59),"Chi",5000,"Cà phê"),row(new Date(2026,11,14,0,0),"Chi",900)];
const t=X.summarize(rows,"2026-12-07","2026-12-13",now);assert.equal(t.income,100000);assert.equal(t.expense,30000);assert.equal(t.net,70000);assert.equal(t.count,3);assert.equal(t.groups["Cà phê"],5000);assert.equal(t.buckets.reduce((s,x)=>s+x.expense,0),t.expense);assert.equal(X.summarize(rows,"2026-12-09","2026-12-09",now).expense,25000);assert.equal(X.summarize(rows,"2025-01-01","2025-12-31").count,0);assert.throws(()=>X.summarize(rows,"2026-12-13","2026-12-07"));assert.throws(()=>X.summarize(rows,"2026-02-30","2026-03-01"));assert.equal(X.route("#chi"),"Chi");assert.equal(X.route("#thu"),"Thu");assert.equal(X.route("#report"),"report");assert.equal(X.route("#unknown"),null);console.log("PASS extra");

// Date-only backfill uses local calendar days, including year/leap boundaries.
const dnow=new Date(2027,0,1,0,15,23,456),old=new Date(2026,11,31,9,19,37,123).toISOString();
assert.equal(X.entryDate("today","",null,dnow),dnow.toISOString());
assert.equal(X.day(new Date(X.entryDate("yesterday","",null,dnow))),"2026-12-31");
assert.equal(new Date(X.entryDate("yesterday","",null,dnow)).getHours(),12);
assert.equal(X.entryDate("custom","2026-12-31",old,dnow),old);
assert.equal(X.entryDate("yesterday","",old,dnow),old);
assert.equal(X.day(new Date(X.entryDate("custom","2024-02-29",old,dnow))),"2024-02-29");
assert.throws(()=>X.entryDate("custom","2026-02-29",null,dnow));
assert.throws(()=>X.entryDate("custom","2027-01-02",null,dnow));
assert.throws(()=>X.entryDate("custom","",null,dnow));
assert.throws(()=>X.entryDate("unknown","2026-12-31",null,dnow));
const backfill={date:X.entryDate("yesterday","",null,dnow),type:"Chi",amount:2000,category:"Ăn uống"};
assert.equal(X.summarize([backfill],"2026-12-01","2026-12-31",dnow).expense,2000);
assert.equal(X.summarize([backfill],"2027-01-01","2027-01-31",dnow).expense,0);
console.log("PASS entry date local today/yesterday, leap/year, original timestamp, invalid/future, report allocation");

const projected=X.summarize(rows,"2026-12-07","2026-12-13",now,r=>({key:r.category==="Cà phê"?"custom:synthetic":"builtin:food",name:"Same label",color:"#2563eb"}));
assert.equal(projected.expense,t.expense);assert.equal(projected.income,t.income);assert.equal(projected.net,t.net);assert.equal(projected.count,t.count);assert.deepEqual(projected.buckets,t.buckets);
assert.equal(projected.groupDetails.length,2);assert.equal(projected.groupDetails.reduce((s,g)=>s+g.amount,0),t.expense);
assert.deepEqual(projected.groupDetails.map(g=>g.key),["builtin:food","custom:synthetic"]);
console.log("PASS report stable grouping and exact totals");
