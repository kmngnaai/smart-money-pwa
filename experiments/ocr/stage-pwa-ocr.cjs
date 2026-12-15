"use strict";
// Stage pinned npm assets and wrappers for candidate browser tests; no image data.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),assert=require("node:assert/strict");
const root=path.resolve(__dirname,"../.."),out=path.join(root,"ocr-assets"),nm=path.join(root,"node_modules");
assert.ok(!fs.existsSync(out),"Remove previous generated ocr-assets before staging");
fs.mkdirSync(out);fs.mkdirSync(path.join(out,"core"));fs.mkdirSync(path.join(out,"lang"));fs.mkdirSync(path.join(out,"licenses"));
const packages={"tesseract.js":"6.0.1","tesseract.js-core":"6.1.2","@tesseract.js-data/vie":"1.0.0","@tesseract.js-data/eng":"1.0.0"};
for(const [name,version] of Object.entries(packages)){
 const dir=path.join(nm,name),pkg=JSON.parse(fs.readFileSync(path.join(dir,"package.json"),"utf8"));assert.equal(pkg.version,version,name);
 for(const f of fs.readdirSync(dir).filter(n=>/^(licen[cs]e|copying|notice)/i.test(n)))if(fs.statSync(path.join(dir,f)).isFile())fs.copyFileSync(path.join(dir,f),path.join(out,"licenses",name.replace(/[^a-zA-Z0-9.-]/g,"_")+"-"+f));
}
for(const f of ["tesseract.min.js","worker.min.js"])fs.copyFileSync(path.join(nm,"tesseract.js","dist",f),path.join(out,f));
for(const f of fs.readdirSync(path.join(nm,"tesseract.js-core")).filter(n=>/^tesseract-core.*\.(wasm|js)$/.test(n)))fs.copyFileSync(path.join(nm,"tesseract.js-core",f),path.join(out,"core",f));
for(const lang of ["vie","eng"])fs.copyFileSync(path.join(nm,"@tesseract.js-data",lang,"4.0.0_best_int",lang+".traineddata.gz"),path.join(out,"lang",lang+".traineddata.gz"));
for(const [name,file] of [["VCBParser","vcb-parser.cjs"],["VCBLayout","vcb-layout.cjs"],["VCBEvidence","vcb-evidence.cjs"],["VCBPipeline","vcb-pipeline.cjs"],["VCBCashReview","vcb-cash-review.cjs"]]){
 fs.writeFileSync(path.join(out,file.replace(".cjs",".js")),"window."+name+"=(function(){const module={exports:{}};\n"+fs.readFileSync(path.join(__dirname,file),"utf8")+"\nreturn module.exports;})();\n");
}
fs.writeFileSync(path.join(out,"review.js"),"window.mountBankOcrReview="+require("./vcb-local-review.cjs").mountReview.toString()+";\n");
const manifest=fs.readdirSync(out,{recursive:true}).filter(f=>fs.statSync(path.join(out,f)).isFile()).sort().map(f=>({file:f.split(path.sep).join("/"),bytes:fs.statSync(path.join(out,f)).size,sha256:crypto.createHash("sha256").update(fs.readFileSync(path.join(out,f))).digest("hex")}));
fs.writeFileSync(path.join(out,"manifest.json"),JSON.stringify({packages,files:manifest},null,2));console.log("OCR_ASSETS_READY",manifest.length,manifest.reduce((sum,f)=>sum+f.bytes,0));
