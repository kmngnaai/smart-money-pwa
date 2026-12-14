"use strict";
// Asset preparation only. No access to any images or truth manifest.
const fs=require("node:fs"),path=require("node:path"),zlib=require("node:zlib"),crypto=require("node:crypto"),assert=require("node:assert/strict");
const root=fs.realpathSync(path.resolve(__dirname,"../.."));
const refs={fast:"87416418657359cb625c412a48b6e1d6d41c29bd",best:"e12c65a915945e4c28e237a9b52bc4a8f39a0cec"};
(async()=>{
 const [variant,dest]=process.argv.slice(2);assert.ok(Object.hasOwn(refs,variant)&&dest,"Usage: prepare-private-models.cjs fast|best EXISTING_OUTSIDE_DIR");
 const dir=fs.realpathSync(dest),rel=path.relative(root,dir);assert.ok(rel===".."||rel.startsWith(".."+path.sep)||path.isAbsolute(rel),"Outside checkout required");
 for(const lang of ["vie","eng"]){
  const url="https://raw.githubusercontent.com/tesseract-ocr/tessdata_"+variant+"/"+refs[variant]+"/"+lang+".traineddata";
  const res=await fetch(url,{signal:AbortSignal.timeout(120000)});assert.ok(res.ok,"Model download failed");
  const bytes=Buffer.from(await res.arrayBuffer());assert.ok(bytes.length>100000&&bytes.length<80000000,"Unexpected model size");
  const gz=zlib.gzipSync(bytes),file=path.join(dir,lang+".traineddata.gz");fs.writeFileSync(file,gz,{flag:"wx"});console.log(lang+" "+crypto.createHash("sha256").update(gz).digest("hex"));
 }
})().catch(e=>{console.error("MODEL_PREPARATION_FAILED: "+e.message);process.exitCode=1;});
