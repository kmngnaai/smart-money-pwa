// Identical synthetic field images; never accepts private inputs.
const cases=[["amount","- 125,000 VND"],["amount","- 730,000 VND"],["amount","+ 2,345,678 VND"],["bankId","90000000001"],["bankId","90000000003"],["bankId","90000000005"],["date","09:10:11 2026-02-01"],["date","23:59:59 2026-12-31"],["reference","1234 - 56789"],["reference","9876 - 54321"],["note","Cà phê buổi sáng"],["note","Thanh toán tiền điện"]];
function fixture(text,i){const c=document.createElement("canvas");c.width=950;c.height=150;const x=c.getContext("2d"),dark=i%2===0;x.fillStyle=dark?"#102233":"#ffffff";x.fillRect(0,0,c.width,c.height);x.fillStyle=dark?"#f4f5f7":"#111111";x.font="42px sans-serif";x.textBaseline="middle";x.fillText(text,35,75);return c;}
function canon(s,field){s=String(s).normalize("NFC").trim();return field==="note"?s.replace(/\s+/g," "):s.replace(/[ \t\r\n]/g,"");}
async function create(name){
 if(name.startsWith("tess-")){
  const {createWorker}=await import("tesseract.js"),w=await createWorker(["vie","eng"],1,{workerPath:location.origin+"/assets/worker.min.js",corePath:location.origin+"/assets/core",langPath:location.origin+"/assets/lang",workerBlobURL:false,cacheMethod:"none",gzip:true});
  await w.setParameters({tessedit_pageseg_mode:"7"});return {read:async c=>(await w.recognize(c)).data.text,close:()=>w.terminate()};
 }
 if(name==="paddle-tiny"){
  const {PaddleOCR}=await import("@paddleocr/paddleocr-js");
  const o=await PaddleOCR.create({textDetectionModelName:"PP-OCRv6_tiny_det",textDetectionModelAsset:{url:location.origin+"/assets/models/det.tar"},textRecognitionModelName:"PP-OCRv6_tiny_rec",textRecognitionModelAsset:{url:location.origin+"/assets/models/rec.tar"},worker:false,textDetectionBatchSize:1,textRecognitionBatchSize:1,ortOptions:{backend:"wasm",numThreads:1,proxy:false,wasmPaths:location.origin+"/assets/ort/"}});
  return {read:async c=>{const [r]=await o.predict(c);if(!r||!Array.isArray(r.items))throw Error("Missing OCR result");return r.items.slice().sort((a,b)=>Math.min(...a.poly.map(p=>p[0]))-Math.min(...b.poly.map(p=>p[0]))).map(i=>i.text).join(" ");},close:()=>o.dispose()};
 }
 throw Error("Unknown engine");
}
window.runBenchmark=async name=>{
 const start=performance.now(),engine=await create(name),startupMs=Math.round(performance.now()-start),rows=[];
 try{const c0=fixture("DEMO 123",0),t0=performance.now();await engine.read(c0);const coldMs=Math.round(performance.now()-t0);c0.width=c0.height=1;
  for(let round=0;round<2;round++)for(const [i,[field,expected]] of cases.entries()){const c=fixture(expected,i),t=performance.now(),actual=String(await engine.read(c)),ms=Math.round(performance.now()-t);c.width=c.height=1;rows.push({round,field,expected,actual,exact:canon(actual,field)===canon(expected,field),ms});}
  return {engine:name,startupMs,coldMs,rows};
 }finally{await engine.close();}
};
