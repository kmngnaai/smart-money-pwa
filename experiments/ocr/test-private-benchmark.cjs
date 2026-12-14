"use strict";
const assert=require("node:assert/strict"),{score}=require("./private-benchmark.cjs");
const a=[{amount:125000,direction:"out",bankId:"90000000001",date:"2026-02-01",time:"09:10:11"},{amount:730000,reference:null}];
const b=[{amount:125000,direction:"out",bankId:"90000000002",when:{date:"2026-02-01",time:"09:10:11"}},{amount:730000}];
const r=score(a,b);assert.equal(r.sameCount,true);assert.deepEqual(r.metrics.amount,{expected:2,compared:2,exact:2});assert.deepEqual(r.metrics.bankId,{expected:1,compared:1,exact:0});assert.deepEqual(r.metrics.reference,{expected:0,compared:0,exact:0});assert.equal(r.metrics.date.exact,1);
const short=score(a,b.slice(0,1));assert.equal(short.sameCount,false);assert.deepEqual(short.metrics.amount,{expected:2,compared:0,exact:0});assert.equal(score([],[]).sameCount,true);
console.log("PASS private benchmark scoring: exact fields, missing truth, count mismatch; no private inputs");
