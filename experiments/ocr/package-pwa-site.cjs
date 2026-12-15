"use strict";
// Builds only a static, allowlisted website. Never reads private fixtures or user data.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),assert=require("node:assert/strict");
const root=path.resolve(__dirname,"../.."),out=path.resolve(process.argv[2]||"");
assert.ok(process.argv[2]&&out!==root&&!fs.existsSync(out),"Provide a new output directory");
const assets=path.join(root,"ocr-assets"),manifest=JSON.parse(fs.readFileSync(path.join(assets,"manifest.json"),"utf8"));
const expected={"tesseract.js":"6.0.1","tesseract.js-core":"6.1.2","@tesseract.js-data/vie":"1.0.0","@tesseract.js-data/eng":"1.0.0"};
assert.deepEqual(manifest.packages,expected);
const sha=file=>crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const safe=f=>typeof f==="string"&&f.length>0&&!f.includes("\\")&&!f.startsWith("/")&&f.split("/").every(x=>x&&x!=="."&&x!=="..");
const names=new Set();
for(const a of manifest.files){
 assert.ok(safe(a.file)&&!names.has(a.file),"Invalid OCR manifest file");names.add(a.file);
 const f=path.join(assets,a.file);assert.ok(fs.lstatSync(f).isFile()&&!fs.lstatSync(f).isSymbolicLink());
 assert.equal(fs.statSync(f).size,a.bytes,a.file);assert.equal(sha(f),a.sha256,a.file);
}
for(const f of ["tesseract.min.js","worker.min.js","lang/vie.traineddata.gz","lang/eng.traineddata.gz","vcb-parser.js","vcb-layout.js","vcb-evidence.js","vcb-pipeline.js","vcb-cash-review.js","review.js"])assert.ok(names.has(f),f);
assert.ok([...names].some(f=>/^core\/.+\.wasm$/.test(f)),"WASM missing");
assert.ok([...names].some(f=>f.startsWith("licenses/")),"License files missing");
const website=[".nojekyll","index.html","manifest.webmanifest","icon-192.png","icon-512.png","style.css","sw.js","app.js","core.js","extra.js","templates.js","categories.js","categories-ui.js","category-backup.js","report-ui.js","bank-reconcile.js","bank-review-ui.js","bank-ocr.html","bank-ocr.css","bank-ocr-ui.js","cloud-p1.js","cloud-sync.js","templates-sync.js","templates-cloud-ui.js","category-sync.js","category-cloud-ui.js","cloud-ui.js"];
fs.mkdirSync(out);
const copy=(src,dest)=>{const f=path.join(out,dest);fs.mkdirSync(path.dirname(f),{recursive:true});fs.copyFileSync(src,f,fs.constants.COPYFILE_EXCL);};
for(const f of website)copy(path.join(root,f),f);
for(const a of manifest.files)copy(path.join(assets,a.file),"ocr-assets/"+a.file);
copy(path.join(assets,"manifest.json"),"ocr-assets/manifest.json");
const allowed=new Set([...website,...manifest.files.map(a=>"ocr-assets/"+a.file),"ocr-assets/manifest.json"]);
for(const file of ["index.html","bank-ocr.html"]){
 const html=fs.readFileSync(path.join(out,file),"utf8");
 for(const [,ref] of html.matchAll(/(?:src|href)="\.\/([^"]+)"/g))assert.ok(allowed.has(ref),file+" missing "+ref);
}
const files=[...allowed].sort().map(file=>({file,bytes:fs.statSync(path.join(out,file)).size,sha256:sha(path.join(out,file))}));
const build={format:"smart-money-static-site-v1",source:process.env.GITHUB_SHA||"local",files};
fs.writeFileSync(path.join(out,"build-manifest.json"),JSON.stringify(build,null,2));
console.log("SITE_PACKAGE_READY",files.length,files.reduce((n,f)=>n+f.bytes,0),build.source);
console.log("OCR_MODEL_HASHES",manifest.files.filter(f=>f.file.startsWith("lang/")));
console.log("OCR_LICENSE_FILES",manifest.files.filter(f=>f.file.startsWith("licenses/")).map(f=>f.file));
