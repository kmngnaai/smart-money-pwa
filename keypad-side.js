"use strict";
function mountKeypadSide(doc,storage){
 const select=doc.getElementById("keypadSide"),pad=doc.getElementById("keypad"),native=doc.getElementById("nativeInput"),amount=doc.getElementById("amount");
 const left=["back","1","2","3","C","4","5","6","K","7","8","9","M","000","0","."],right=["1","2","3","back","4","5","6","C","7","8","9","K",".","0","000","M"];
 const nodes=new Map(Array.from(pad.querySelectorAll("[data-key]"),b=>[b.dataset.key,b]));
 if(nodes.size!==16||left.some(k=>!nodes.has(k)))throw Error("Invalid keypad");
 function apply(side){side=side==="right"?"right":"left";select.value=side;pad.append(...(side==="right"?right:left).map(k=>nodes.get(k)));if(side==="right")amount.after(native);else amount.before(native);}
 let saved;try{saved=storage.getItem("smart-money-keypad-side");}catch{}
 apply(saved);
 select.addEventListener("change",()=>{apply(select.value);try{storage.setItem("smart-money-keypad-side",select.value);}catch{doc.getElementById("keypadHint").textContent="Đã đổi bàn phím; thiết bị chưa cho lưu lựa chọn.";}}); 
}
if(typeof module!=="undefined")module.exports=mountKeypadSide;
else {try{mountKeypadSide(document,window.localStorage);}catch{}}
