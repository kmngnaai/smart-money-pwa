"use strict";
function mountMoneyCloud({doc,cloud}){
 const $=id=>doc.getElementById(id);
 const form=$("cloudLogin"),email=$("cloudEmail"),password=$("cloudPassword"),connect=$("cloudConnect"),actions=$("cloudActions"),check=$("cloudCheck"),logout=$("cloudLogout"),status=$("cloudStatus"),count=$("cloudCount");
 let signed=false,busy=false;
 function render(){form.hidden=signed;actions.hidden=!signed;connect.disabled=busy;check.disabled=busy;logout.disabled=busy;email.disabled=busy;password.disabled=busy;}
 function message(s,error=false){status.textContent=s;status.classList.toggle("negative",error);}
 async function inspect(){const result=await cloud.read();const rows=result.state?.rows;count.textContent=rows?`Cloud: ${rows.length} giao dịch. Chưa đồng bộ với thiết bị.`:"Cloud chưa có dữ liệu thu chi.";message("Kết nối Cloud thành công (chỉ đọc).");}
 async function run(fn){if(busy)return;busy=true;render();try{await fn();}finally{busy=false;render();}}
 form.addEventListener("submit",e=>{e.preventDefault();if(busy||signed)return;const address=email.value.trim(),secret=password.value;password.value="";return run(async()=>{message("Đang kiểm tra tài khoản…");try{await cloud.signIn(address,secret);await inspect();signed=true;email.value="";}catch{cloud.signOut();signed=false;count.textContent="";message("Không kết nối được. Kiểm tra tài khoản Firebase, quyền truy cập hoặc mạng.",true);}});});
 check.addEventListener("click",()=>{if(!signed)return;return run(async()=>{message("Đang kiểm tra Cloud…");count.textContent="";try{await inspect();}catch{message("Không đọc được Cloud. Thử lại hoặc đăng xuất rồi đăng nhập.",true);}});});
 logout.addEventListener("click",()=>{if(busy)return;cloud.signOut();signed=false;password.value="";email.value="";count.textContent="";message("Đã đăng xuất. Dữ liệu trên thiết bị không thay đổi.");render();});
 render();
}
if(typeof module!=="undefined")module.exports=mountMoneyCloud;
else {
 try {
  const cloud=makeMoneyCloud({
   base:"https://smart-money-327bf-default-rtdb.asia-southeast1.firebasedatabase.app",
   key:"AIzaSyBCVm7NERu-tCw0L6yLDLxH4wSfaQnAzeA",
   validate:MoneyCore.validate
  });
  mountMoneyCloud({doc:document,cloud});
 } catch {
  document.getElementById("cloudStatus").textContent="Chưa mở được module Cloud. Nhập liệu cục bộ vẫn sử dụng được.";
 }
}
