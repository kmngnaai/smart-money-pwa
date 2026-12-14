"use strict";
function makeMoneyCloud({base,key,uid,validate,fetcher=fetch,clock=Date.now}) {
  if (!/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:firebasedatabase\.app|firebaseio\.com)$/.test(base) || !key || (uid!==undefined&&(typeof uid!=="string"||!uid)) || typeof validate!=="function") throw Error("Invalid cloud configuration");
  let session=null, generation=0;
  const authBase="https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key="+encodeURIComponent(key);
  const refreshBase="https://securetoken.googleapis.com/v1/token?key="+encodeURIComponent(key);
  const endpoint=()=>base+"/users/"+encodeURIComponent(session.uid)+"/money-v1.json";
  async function request(url,options={}) {
    let response;
    try { response=await fetcher(url,{cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",...options}); }
    catch { throw Error("Cloud network unavailable"); }
    let data;
    try { data=await response.json(); } catch { throw Error("Invalid cloud response"); }
    return {status:response.status,data,etag:response.headers.get("ETag")};
  }
  function accept(data,refresh=false) {
    const user=refresh?data.user_id:data.localId;
    const token=refresh?data.id_token:data.idToken;
    const next=refresh?data.refresh_token:data.refreshToken;
    const seconds=Number(refresh?data.expires_in:data.expiresIn);
    if(typeof user!=="string"||!user||(uid!==undefined&&user!==uid)||(refresh&&user!==session?.uid)||typeof token!=="string"||!token||typeof next!=="string"||!next||!Number.isFinite(seconds)||seconds<=0) throw Error("Cloud account or session mismatch");
    session={uid:user,token,refresh:next,expires:clock()+seconds*1000};
  }
  function signOut(){generation++;session=null;}
  function credential(){return session?{uid:session.uid,refresh:session.refresh}:null;}
  async function resume(saved){
    signOut();if(!saved||typeof saved.uid!=="string"||!saved.uid||typeof saved.refresh!=="string"||!saved.refresh)throw Error("Invalid saved session");
    session={uid:saved.uid,refresh:saved.refresh,token:"",expires:0};try{await token();return {uid:session.uid};}catch(e){signOut();throw e;}
  }
  async function signIn(email,password){
    signOut();const current=generation;
    const r=await request(authBase,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,password,returnSecureToken:true})});
    if(current!==generation)throw Error("Cloud session changed");
    if(r.status!==200)throw Error("Cloud login failed (HTTP "+r.status+")");
    accept(r.data);
    return {uid:session.uid};
  }
  async function token(){
    if(!session)throw Error("Cloud login required");
    if(session.token&&session.expires-clock()>60000)return session.token;
    const current=generation;
    const r=await request(refreshBase,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:"grant_type=refresh_token&refresh_token="+encodeURIComponent(session.refresh)});
    if(current!==generation)throw Error("Cloud session changed");
    if(r.status!==200){if(r.status===400||r.status===401||r.status===403)signOut();throw Error("Cloud session refresh failed");}
    try{accept(r.data,true);}catch(e){signOut();throw e;}return session.token;
  }
  function encode(state){return {format:1,json:JSON.stringify(validate(state))};}
  function decode(data){
    if(data===null)return null;
    if(!data||data.format!==1||typeof data.json!=="string")throw Error("Unknown cloud data format");
    return validate(JSON.parse(data.json));
  }
  async function read(){
    const current=generation;
    const id=await token();
    if(current!==generation)throw Error("Cloud session changed");
    const r=await request(endpoint()+"?auth="+encodeURIComponent(id),{headers:{"X-Firebase-ETag":"true"}});
    if(current!==generation)throw Error("Cloud session changed");
    if(r.status!==200||!r.etag)throw Error("Cloud read failed (HTTP "+r.status+")");
    return {state:decode(r.data),etag:r.etag};
  }
  // Initial migration only. Never merge or overwrite an existing cloud state.
  async function initialUpload(local){
    const state=validate(local);
    if(!state.rows.length)throw Error("Empty local data cannot be uploaded");
    const current=generation;
    const existing=await read();
    if(existing.state!==null){
      if(JSON.stringify(existing.state)===JSON.stringify(state))return {status:"already-present",state:existing.state};
      throw Error("Cloud already has different data; migration stopped");
    }
    const id=await token();
    if(current!==generation)throw Error("Cloud session changed");
    const r=await request(endpoint()+"?auth="+encodeURIComponent(id),{method:"PUT",headers:{"Content-Type":"application/json","if-match":existing.etag},body:JSON.stringify(encode(state))});
    if(current!==generation)throw Error("Cloud session changed; verify cloud before retry");
    if(r.status===412)throw Error("Cloud changed; migration stopped");
    if(r.status!==200)throw Error("Cloud write failed (HTTP "+r.status+")");
    const confirmed=await read();
    if(current!==generation||JSON.stringify(confirmed.state)!==JSON.stringify(state))throw Error("Cloud verification failed; retain local data");
    return {status:"uploaded",state:confirmed.state};
  }
  async function write(state,etag){
    if(typeof etag!=="string"||!etag)throw Error("Missing ETag");
    const payload=encode(state),current=generation,id=await token();
    if(current!==generation)throw Error("Cloud session changed");
    const r=await request(endpoint()+"?auth="+encodeURIComponent(id),{method:"PUT",headers:{"Content-Type":"application/json","if-match":etag},body:JSON.stringify(payload)});
    if(current!==generation)throw Error("Cloud session changed; verify before retry");
    if(r.status===412)throw Error("Cloud changed; retry sync");
    if(r.status!==200||JSON.stringify(decode(r.data))!==JSON.stringify(validate(state)))throw Error("Cloud write not verified");
  }
  // Separate versioned metadata; the old money-v1 path and encoding are untouched.
  async function templateRequest(owner,options,channel="entry-templates-v1"){
    const current=generation;
    if(!session||session.uid!==owner)throw Error("Cloud account mismatch");
    const id=await token();
    if(current!==generation||session?.uid!==owner)throw Error("Cloud session changed");
    const r=await request(base+"/users/"+encodeURIComponent(owner)+"/"+channel+".json?auth="+encodeURIComponent(id),options);
    if(current!==generation||session?.uid!==owner)throw Error("Cloud session changed");
    return r;
  }
  function decodeTemplates(data){
    if(data===null)return null;
    if(!data||data.format!==1||typeof data.json!=="string")throw Error("Unknown template Cloud format");
    const rows=JSON.parse(data.json);
    if(!Array.isArray(rows))throw Error("Invalid template Cloud payload");
    return rows;
  }
  async function readTemplates(owner){
    const r=await templateRequest(owner,{headers:{"X-Firebase-ETag":"true"}});
    if(r.status!==200||!r.etag)throw Error("Không đọc được mẫu Cloud (HTTP "+r.status+")");
    return {rows:decodeTemplates(r.data),etag:r.etag};
  }
  async function writeTemplates(owner,rows,etag){
    if(typeof etag!=="string"||!etag)throw Error("Missing template ETag");
    const r=await templateRequest(owner,{method:"PUT",headers:{"Content-Type":"application/json","if-match":etag},body:JSON.stringify({format:1,json:JSON.stringify(rows)})});
    if(r.status===412)throw Error("Mẫu Cloud đã thay đổi; thử lại.");
    if(r.status!==200||JSON.stringify(decodeTemplates(r.data))!==JSON.stringify(rows))throw Error("Chưa xác minh ghi mẫu Cloud (HTTP "+r.status+")");
  }
  function decodeCategories(data){
    if(data===null)return null;
    if(!data||data.format!==1||typeof data.json!=="string")throw Error("Unknown category Cloud format");
    return JSON.parse(data.json);
  }
  async function readCategories(owner){
    const r=await templateRequest(owner,{headers:{"X-Firebase-ETag":"true"}},"custom-category-data-v1");
    if(r.status!==200||!r.etag)throw Error("Không đọc được danh mục Cloud (HTTP "+r.status+")");
    return {data:decodeCategories(r.data),etag:r.etag};
  }
  async function writeCategories(owner,data,etag){
    if(typeof etag!=="string"||!etag)throw Error("Missing category ETag");
    const r=await templateRequest(owner,{method:"PUT",headers:{"Content-Type":"application/json","if-match":etag},body:JSON.stringify({format:1,json:JSON.stringify(data)})},"custom-category-data-v1");
    if(r.status===412)throw Error("Danh mục Cloud đã thay đổi; thử lại.");
    if(r.status!==200||JSON.stringify(decodeCategories(r.data))!==JSON.stringify(data))throw Error("Chưa xác minh ghi danh mục Cloud (HTTP "+r.status+")");
  }
  return {signIn,signOut,read,initialUpload,write,credential,resume,readTemplates,writeTemplates,readCategories,writeCategories};
}
if(typeof module!=="undefined")module.exports=makeMoneyCloud;
