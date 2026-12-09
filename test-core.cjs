const assert=require("node:assert/strict"),C=require("./core.js");
for(const [s,v] of Object.entries({"25k":25000,"1.5m":1500000,"1,5m":1500000,"25.000":25000,"0":null,"-25k":null,"abc":null,"1.2":null}))assert.equal(C.money(s),v);
const r={id:"a",type:"Chi",amount:25000,category:"Cà phê",payment:"Chuyển khoản",note:"=1+1",date:new Date(2026,11,9,12).toISOString()};
const s=C.apply(C.initial(),{kind:"save",row:r});assert.equal(s.prefs.Chi.category,r.category);assert.equal(s.prefs.Thu.category,"Lương");
assert.throws(()=>C.apply(s,{kind:"save",row:r}));const t=C.apply(s,{kind:"save",edit:true,row:{...r,amount:30000}});assert.equal(t.rows[0].amount,30000);assert.equal(s.rows[0].amount,25000);
assert.equal(C.apply(t,{kind:"delete",id:"a"}).rows.length,0);assert.equal(C.apply(s,{kind:"merge",state:s}).rows.length,1);assert.throws(()=>C.apply(s,{kind:"merge",state:t}));assert.throws(()=>C.validate({...s,rows:[r,r]}));assert.equal(C.totals(s.rows,"2026-12").expense,25000);assert.equal(C.totals(s.rows,"2026-11").expense,0);assert.ok(C.csv(s.rows).includes("'=1+1"));assert.deepEqual(C.validate(JSON.parse(JSON.stringify(s))),s);console.log("PASS core");
