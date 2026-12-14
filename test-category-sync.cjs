"use strict";
const assert=require("node:assert/strict"),C=require("./core.js"),K=require("./categories.js"),T=require("./templates.js"),S=require("./category-sync.js")(K,T);
const a={id:"custom:a",type:"Chi",name:"Travel",color:K.colors[0],icon:"car",archived:false},b={...a,id:"custom:b",name:"Books"};
const row={id:"synthetic",type:"Chi",amount:12345,category:"Khác",payment:C.pays[0],note:"synthetic",date:"2026-01-01T00:00:00.000Z"};
const link=K.bind(row,a),template={id:"template",name:"Example",type:"Chi",amount:12345,category:"Khác",payment:C.pays[0],note:"",customId:a.id};
const empty=S.empty(),base={catalog:[a],links:[link],customTemplates:[template]},rename={...base,catalog:[{...a,name:"Trips"}]},removed={...base,links:[]};
assert.deepEqual(S.merge(base,rename,removed),{...rename,links:[]});
assert.throws(()=>S.merge(base,rename,{...base,catalog:[{...a,name:"Other"}]}));
assert.throws(()=>S.merge(base,removed,{...base,links:[K.bind({...row,amount:2},a)]}));
assert.deepEqual(S.merge(empty,base,{...empty,catalog:[b]}).catalog,[a,b]);
assert.throws(()=>S.merge(empty,base,{...empty,catalog:[{...b,name:a.name}]}));
assert.equal(K.resolve({...row,amount:2},link,base.catalog).status,"review");
assert.equal(K.resolve(row,link,[]).status,"review");
async function main(){
 let data=base,meta=null,remote=null,etag=0,backups=0,writes=0,fail=false,deny=false,owner="u";
 const store={snapshot:async()=>({data,meta,ledgerUid:owner}),backup:async()=>{backups++;},commit:async(s,m,merge)=>{data=merge(s.data,data,m.base);meta=m;return data;}};
 const cloud={readCategories:async()=>{if(deny)throw Error("denied");return {data:remote,etag:String(etag)};},writeCategories:async(uid,v,e)=>{if(fail||e!==String(etag))throw Error("412");remote=v;etag++;writes++;}};
 assert.deepEqual(await S.sync({store,cloud,uid:"u"}),{enabled:false});assert.equal(writes,0);
 assert.deepEqual(await S.sync({store,cloud,uid:"u",attach:true}),{enabled:false});assert.equal(backups,0);
 await assert.rejects(S.sync({store,cloud,uid:"other",attach:true,confirmAttach:()=>true}));assert.equal(writes,0);
 deny=true;await assert.rejects(S.sync({store,cloud,uid:"u",attach:true,confirmAttach:()=>true}));deny=false;assert.equal(writes,0);
 await S.sync({store,cloud,uid:"u",attach:true,confirmAttach:()=>true});assert.equal(backups,1);assert.equal(writes,1);assert.deepEqual(remote,base);
 data=rename;remote=removed;etag++;await S.sync({store,cloud,uid:"u"});assert.deepEqual(data,{...rename,links:[]});assert.deepEqual(remote,data);
 const before=meta;data={...data,catalog:[...data.catalog,b]};fail=true;await assert.rejects(S.sync({store,cloud,uid:"u"}));assert.deepEqual(meta,before);fail=false;
 remote=null;await assert.rejects(S.sync({store,cloud,uid:"u"}));assert.deepEqual(meta,before);
 console.log("PASS category sidecar opt-in, owner, denial, merge, deletion, ETag failure, missing remote");
}
main().catch(e=>{console.error(e);process.exitCode=1;});
