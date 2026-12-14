"use strict";
const assert=require("node:assert/strict"),{score,diagnose,amountPassScores,receiptPassScores,scanIndices,receiptReviewScores}=require("./private-benchmark.cjs");
const a=[{amount:125000,direction:"out",bankId:"90000000001",date:"2026-02-01",time:"09:10:11"},{amount:730000,reference:null}];
const b=[{amount:125000,direction:"out",bankId:"90000000002",when:{date:"2026-02-01",time:"09:10:11"}},{amount:730000}];
const r=score(a,b);assert.equal(r.sameCount,true);assert.deepEqual(r.metrics.amount,{expected:2,compared:2,exact:2});assert.deepEqual(r.metrics.bankId,{expected:1,compared:1,exact:0});assert.deepEqual(r.metrics.reference,{expected:0,compared:0,exact:0});assert.equal(r.metrics.date.exact,1);
const short=score(a,b.slice(0,1));assert.equal(short.sameCount,false);assert.deepEqual(short.metrics.amount,{expected:2,compared:0,exact:0});assert.equal(score([],[]).sameCount,true);
console.log("PASS private benchmark scoring: exact fields, missing truth, count mismatch; no private inputs");

const diag=diagnose(a,[{...b[0],issues:["BANK_ID_CONFLICT","DATE_UNCONFIRMED","BANK_ID_CONFLICT","private-text-must-not-appear"]},{amount:null,issues:["AMOUNT_UNCONFIRMED"]}]);
assert.deepEqual(diag.fieldsStatus.amount,{missing:1,wrong:0,exact:1,uncompared:0});
assert.deepEqual(diag.fieldsStatus.bankId,{missing:0,wrong:1,exact:0,uncompared:0});
assert.deepEqual(diag.issues,{BANK_ID_CONFLICT:1,DATE_UNCONFIRMED:1,OTHER:1,AMOUNT_UNCONFIRMED:1});
assert.ok(!JSON.stringify(diag).includes("private-text"));
assert.equal(diagnose(a,[]).fieldsStatus.amount.uncompared,2);
assert.equal(diagnose(undefined,b).scoredByPosition,false);
console.log("PASS aggregate diagnostics: missing vs wrong, allowlisted issue counts, no raw values");

const pass=amountPassScores([{amount:125000,direction:"out"}],[{}],[[{amount:126000,direction:"out"},{amount:126000,direction:"out"},{amount:125000,direction:"out"}]]);
assert.deepEqual(pass.originalGray,{exact:0,wrong:1,missing:0,uncompared:0});
assert.deepEqual(pass.expandedPaddedLine,{exact:1,wrong:0,missing:0,uncompared:0});
assert.equal(amountPassScores([{amount:125000}],[],[]).originalGray.uncompared,1);
assert.equal(amountPassScores([{amount:125000}],[{}],[[null,null,null]]).originalGray.missing,1);
assert.ok(!JSON.stringify(pass).includes("125000"));
console.log("PASS amount pass score counters, no values");

const rs=receiptPassScores([{amount:125000,bankId:"90000000001",direction:"out"}],[{}],{amountTargeted:[125000,126000],bankIdNumeric:["90000000001",null],directionTargeted:["out",null],statusTargeted:["success",null],private:"private-text"});
assert.deepEqual(rs.amountTargeted,["exact","wrong"]);assert.deepEqual(rs.bankIdNumeric,["exact","missing"]);assert.deepEqual(rs.dateFull,["uncompared","uncompared"]);assert.deepEqual(rs.statusTargeted,["recognized_success","unconfirmed"]);
assert.ok(!JSON.stringify(rs).includes("125000")&&!JSON.stringify(rs).includes("90000000001")&&!JSON.stringify(rs).includes("private-text"));
assert.deepEqual(receiptPassScores([{amount:125000}],[],{}).amountTargeted,["uncompared","uncompared"]);
console.log("PASS receipt per-pass privacy-safe diagnostic status");

const inputs=[{kind:"history"},{kind:"receipt"},{kind:"history"}];
assert.deepEqual(scanIndices(inputs,"all"),[0,1,2]);assert.deepEqual(scanIndices(inputs,"receipt"),[1]);assert.throws(()=>scanIndices(inputs,"wrong"));assert.throws(()=>scanIndices([],"receipt"));
const reviewScore=receiptReviewScores([{amount:125000,bankId:"90000000001"}],[{reviewFields:{amount:125000,bankId:null,bankIdOptions:["90000000001","90000000002"]}}]);
assert.equal(reviewScore.fieldsStatus.amount.exact,1);assert.equal(reviewScore.fieldsStatus.bankId.missing,1);assert.equal(reviewScore.optionCount,2);assert.ok(!JSON.stringify(reviewScore).includes("90000000001")&&!JSON.stringify(reviewScore).includes("125000"));
console.log("PASS receipt-only selection and aggregate review scoring");
