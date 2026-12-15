"use strict";
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict"),{renderReview,extractReviewImages}=require("./vcb-local-review.cjs");
try{
 assert.ok(!process.env.CI&&!process.env.GITHUB_ACTIONS,"Local only");
 const root=fs.realpathSync(path.resolve(__dirname,"../.."));
 const outside=p=>{const real=fs.realpathSync(p),rel=path.relative(root,real);assert.ok(rel===".."||rel.startsWith(".."+path.sep)||path.isAbsolute(rel));return real;};
 const [input,output]=process.argv.slice(2);assert.ok(input&&output);
 const source=outside(input),target=path.resolve(output);assert.equal(path.dirname(target),outside(path.dirname(target)));assert.equal(path.extname(target).toLowerCase(),".html");
 const images=extractReviewImages(fs.readFileSync(source,"utf8"));
 fs.writeFileSync(target,renderReview(images),{flag:"wx",mode:0o600});
 console.log("CASH_REVIEW_READY");
}catch(e){console.error("CASH_REVIEW_BLOCKED (private details omitted)");process.exitCode=1;}
