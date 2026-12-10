"use strict";
const mount=require("./keypad-side.js");
function testSide(mount){
 const a=(v,m)=>{if(!v)throw Error(m);};const keys=["back","1","2","3","C","4","5","6","K","7","8","9","M","000","0","."];
 const nodes=keys.map(key=>({dataset:{key}}));let order,side,handler,stored=null;
 const select={value:"",addEventListener(n,f){handler=f;}},pad={querySelectorAll:()=>nodes,append(...n){order=n.map(x=>x.dataset.key);}},native={},amount={after(n){a(n===native,"node identity");side="right";},before(n){a(n===native,"node identity");side="left";}};
 const doc={getElementById:id=>({keypadSide:select,keypad:pad,nativeInput:native,amount,keypadHint:{}}[id])};
 const storage={getItem:()=>stored,setItem(k,v){stored=v;}};
 mount(doc,storage);a(side==="left"&&order.join()===keys.join(),"left default");
 select.value="right";handler();a(side==="right"&&order.join()==="1,2,3,back,4,5,6,C,7,8,9,K,.,0,000,M"&&stored==="right","right layout");
 mount(doc,storage);a(side==="right","persisted right");
 select.value="left";handler();a(side==="left"&&stored==="left","switch back");
 stored="invalid";mount(doc,storage);a(side==="left","invalid fallback");
 return "PASS keypad default, right, persistence, switch back, invalid fallback";
}
console.log(testSide(mount));
