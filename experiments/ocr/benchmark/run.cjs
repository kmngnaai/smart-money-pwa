"use strict";
const {chromium,webkit}=require("playwright"),assert=require("node:assert/strict"),http=require("node:http"),fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,"dist"),name=process.env.OCR_VARIANT,engine=process.env.BROWSER;
assert.ok(["chromium","webkit"].includes(engine));assert.ok(["tess-int","tess-fast","tess-best","paddle-tiny"].includes(name));
// Explicit loopback-only synthetic diagnostic. Default and production policies are not relaxed.
const mode=process.env.OCR_CSP_MODE||"strict";
assert.ok(["strict","diagnostic-eval"].includes(mode),"Unknown CSP mode");
assert.ok(mode==="strict"||name==="paddle-tiny","Diagnostic mode is only for Paddle");
const csp="default-src 'none'; script-src 'self' 'wasm-unsafe-eval'"+(mode==="diagnostic-eval"?" 'unsafe-eval'":"")+"; worker-src 'self'; connect-src 'self'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'none'";
console.log("SYNTHETIC_ONLY CSP_MODE="+mode);
const failures=[],seen=new Map();
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,"http://127.0.0.1"),f=path.resolve(root,"."+u.pathname+(u.pathname==="/"?"index.html":""));
 res.setHeader("Content-Security-Policy",csp);res.setHeader("X-Content-Type-Options","nosniff");res.setHeader("Cache-Control","no-store");
 if(req.method!=="GET"||!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){if(u.pathname==="/favicon.ico"&&req.method==="GET"){res.writeHead(204).end();return;}failures.push(req.method+" "+u.pathname);res.writeHead(404).end();return;}
 seen.set(u.pathname,fs.statSync(f).size);res.setHeader("Content-Type",f.endsWith(".wasm")?"application/wasm":/\.(mjs|js)$/.test(f)?"text/javascript; charset=utf-8":f.endsWith(".html")?"text/html; charset=utf-8":"application/octet-stream");fs.createReadStream(f).pipe(res);
});
(async()=>{let browser,timer;try{
 await new Promise((ok,bad)=>{server.once("error",bad);server.listen(0,"127.0.0.1",ok);});
 const origin="http://127.0.0.1:"+server.address().port;browser=await ({chromium,webkit})[engine].launch();
 const context=await browser.newContext(),external=[],errors=[];
 await context.route("**/*",route=>{const q=route.request();if(new URL(q.url()).origin===origin&&q.method()==="GET")return route.continue();external.push(q.method()+" "+q.url());return route.abort();});
 const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")console.error("Browser:",m.text());});
 await page.goto(origin);await page.waitForFunction(()=>typeof window.runBenchmark==="function");
 const result=await Promise.race([page.evaluate(name=>window.runBenchmark(name),name),new Promise((_,bad)=>{timer=setTimeout(()=>bad(Error("benchmark timeout")),240000);})]);
 assert.equal(result.rows.length,24);assert.ok(result.rows.every(r=>typeof r.actual==="string"&&Number.isFinite(r.ms)));
 const groups={};for(const r of result.rows){const g=groups[r.field]??={exact:0,total:0};g.total++;if(r.exact)g.exact++;}
 const ms=result.rows.map(r=>r.ms).sort((a,b)=>a-b),medianMs=(ms[11]+ms[12])/2;
 console.log("SYNTHETIC_BENCHMARK "+JSON.stringify({browser:engine,cspMode:mode,...result,groups,medianMs,requestedBytes:[...seen.values()].reduce((a,b)=>a+b,0),externalRequests:external.length}));
 assert.deepEqual(external,[]);assert.deepEqual(failures,[]);assert.deepEqual(errors,[]);
 console.log("MEASUREMENT COMPLETE; not an accuracy gate or private image acceptance");
 if(mode==="diagnostic-eval")console.log("DIAGNOSTIC ONLY: relaxed script evaluation in isolated synthetic benchmark; production CSP compatibility NOT established");
 }finally{clearTimeout(timer);if(browser)await browser.close();await new Promise(ok=>server.close(ok));}
})().catch(e=>{console.error(e);process.exitCode=1;});
