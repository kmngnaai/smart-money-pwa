"use strict";
const make=require("./cloud-sync.js"),C=require("./core.js");
async function testSync(make,C){
 const S=make(C),assert=(x,m)=>{if(!x)throw Error(m);},eq=(a,b)=>S.same(a,b),reject=async(f,m)=>{try{await f();}catch(e){assert(e.message.includes(m),e.message);return;}throw Error("expected "+m);};
 const row=(id,amount)=>({id,type:"Chi",amount,category:"Ăn uống",payment:"Tiền mặt",note:"",date:"2026-12-10T00:00:00Z"});
 const state=(...rows)=>({...C.initial(),rows}),clone=x=>JSON.parse(JSON.stringify(x));
 let remote=null,etag=0,fail=false,race=false,writes=0,afterWrite=null;
 const cloud={async read(){if(fail)throw Error("offline");return {state:clone(remote),etag:String(etag)};},async write(s,tag){if(race||tag!==String(etag))throw Error("ETag");remote=clone(s);etag++;writes++;if(afterWrite){const f=afterWrite;afterWrite=null;f();}}};
 function device(s){return {state:s,meta:null,firstBackup:null,async backup(snap,uid){assert(eq(snap.state,this.state),"backup CAS");if(!this.firstBackup)this.firstBackup=clone({uid,state:snap.state});},async snapshot(){return clone({state:this.state,meta:this.meta});},async commit(snap,meta,merge){assert(JSON.stringify(this.meta)===JSON.stringify(snap.meta),"meta CAS");const next=merge(snap.state,this.state,meta.base);this.state=next;this.meta=clone(meta);return clone(next);}};}
 const a=device(state(row("a",100))),b=device(state()),uid="owner",run=async(store,attach=false)=>S.sync({store,cloud,uid,attach,plan:attach?await S.prepare({store,cloud,uid}):null});
 await reject(()=>run(a),"Chưa bật");assert(writes===0,"no opt-in write");
 const plan=await S.prepare({store:a,cloud,uid});assert(plan.mode==="upload"&&plan.resultTotals.expense===100&&writes===0,"preview no writes");await reject(()=>S.sync({store:a,cloud,uid,attach:true}),"chưa xác nhận");a.state=state(row("a",101));await reject(()=>S.sync({store:a,cloud,uid,attach:true,plan}),"thay đổi");a.state=state(row("a",100));await run(a,true);assert(eq(remote,a.state)&&a.meta.uid===uid&&eq(a.firstBackup.state,a.state),"initial upload and backup");
 await run(b,true);assert(eq(a.state,b.state)&&b.firstBackup.state.rows.length===0,"second device download and empty backup");
 const n=writes;await run(a);assert(writes===n,"no change no write");
 a.state=state(row("a",100),row("x",200));b.state=state(row("a",100),row("y",300));
 await run(a);await run(b);await run(a);assert(eq(a.state,b.state)&&remote.rows.length===3,"offline independent adds");
 a.state=state(row("a",150),row("x",200),row("y",300));await run(a);await run(b);assert(b.state.rows.find(r=>r.id==="a").amount===150,"edit");
 b.state=state(row("a",150),row("y",300));await run(b);await run(a);assert(!a.state.rows.some(r=>r.id==="x"),"delete no resurrection");
 a.state=state(row("a",160),row("y",300));b.state=state(row("a",170),row("y",300));await run(a);const before=clone(b.state),w=writes;await reject(()=>run(b),"Xung đột");assert(eq(b.state,before)&&writes===w,"conflict safe");
 const c=device(state(row("z",999)));await reject(()=>run(c,true),"khác nhau");assert(c.meta===null,"different initial blocked");
 fail=true;await reject(()=>run(a),"offline");fail=false;
 a.state=state(row("a",160),row("y",300),row("p",5));race=true;await reject(()=>run(a),"ETag");race=false;assert(a.state.rows.some(r=>r.id==="p"),"race retains local");
 afterWrite=()=>{a.state.rows.push(row("q",6));};const res=await run(a);assert(res.pending&&a.state.rows.some(r=>r.id==="q"),"concurrent local change preserved");await run(a);assert(remote.rows.some(r=>r.id==="q"),"pending retry");
 await reject(()=>S.sync({store:a,cloud,uid:"other"}),"khác");
 remote=null;await reject(()=>run(a),"trống bất thường");assert(a.state.rows.length===4,"remote deletion blocked");
 // P4 migration failures must never mark the device linked.
 const d=device(state(row("d",123)));remote=null;const preview=await S.prepare({store:d,cloud,uid});
 const savedBackup=d.backup;d.backup=async()=>{throw Error("backup failure");};const beforeWrites=writes;
 await reject(()=>S.sync({store:d,cloud,uid,attach:true,plan:preview}),"backup failure");assert(writes===beforeWrites&&d.meta===null,"backup failure blocks upload");d.backup=savedBackup;
 afterWrite=()=>{remote=state(row("d",124));etag++;};await reject(()=>S.sync({store:d,cloud,uid,attach:true,plan:preview}),"Chưa xác minh");assert(d.meta===null&&d.state.rows[0].amount===123&&d.firstBackup.state.rows[0].amount===123,"readback mismatch retains original");
 return "PASS P3/P4: opt-in, migration preview, backup guard, readback mismatch, second device, no-op, offline adds, edit, delete, conflict, initial mismatch, network, ETag, concurrent local change, UID, remote missing";
}
testSync(make,C).then(console.log).catch(e=>{console.error(e);process.exitCode=1;});
