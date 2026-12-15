"use strict";
// Synthetic layout drawn in browser, encoded as PNG and decoded by the actual adapter.
window.runVcbPipelineProbe=async function(worker){
 const evidence=[];const P=window.VCBParser,L=window.VCBLayout,E=window.VCBEvidence(P),pipe=window.VCBPipeline(L,E,{receiptProbe:true,onEvidence:(kind,input,result)=>evidence.push({kind,input,result})});
 const make=(w,h)=>{const c=document.createElement("canvas");c.width=w;c.height=h;const x=c.getContext("2d");x.fillStyle="#121212";x.fillRect(0,0,w,h);x.fillStyle="#f5f5f5";x.font="30px sans-serif";return [c,x];};
 const png=c=>new Promise((ok,bad)=>c.toBlob(b=>b?ok(b):bad(Error("PNG encode failed")),"image/png"));
 const [c,x]=make(942,2048);
 for(const y of [430,750,1160]){x.fillStyle="#555";x.fillRect(42,y,858,1);}
 for(const [top,center,number,amount,time,reference] of [[430,590,"90000000001","125,000","09:10:11","1234 - 56789"],[750,950,"90000000002","730,000","09:10:12","1234 - 56790"]]){
  x.fillStyle="#f5f5f5";x.font="30px sans-serif";x.fillText(time+" 2026-02-01",35,top+55);x.fillText("MBVCB."+number+".",35,top+109);
  x.fillText("DEMO TEST",35,top+165);x.fillText("So tham chieu: "+reference,35,(top===430?750:1160)-34);
  x.font="30px sans-serif";x.textAlign="right";x.fillText("- "+amount+" VND",854,center+10);x.textAlign="left";
  x.fillStyle="#b4dc23";x.fillRect(882,center-13,4,27);
 }
 const history=await pipe.scan(await png(c),"history",worker);
 const [r,z]=make(1159,2048);z.fillStyle="#f5f5f5";z.font="52px sans-serif";z.textAlign="center";
 z.fillText("Giao dich thanh cong!",579,470);z.fillText("125,000 VND",579,550);z.font="38px sans-serif";z.fillText("09:19 08/02/2026",579,635);
 z.textAlign="left";z.fillText("Tai khoan nhan DEMO",80,850);z.fillText("Hinh thuc chuyen Chuyen tien trong",80,1450);z.fillText("Ma giao dich",80,1765);z.textAlign="right";z.fillText("90000000003",1080,1765);
 const receipt=await pipe.scan(await png(r),"receipt",worker);
 const cashEvidence=[];let cashCalls=0;
 const counted={setParameters:(...args)=>worker.setParameters(...args),recognize:(...args)=>{cashCalls++;return worker.recognize(...args);}};
 const cashPipe=window.VCBPipeline(L,E,{cashOnly:true,onEvidence:(kind,input,result)=>cashEvidence.push({kind,input,result})});
 const cashHistory=await cashPipe.scan(await png(c),"history",counted),cashReceipt=await cashPipe.scan(await png(r),"receipt",counted);
 return {history,receipt,evidence,cashHistory,cashReceipt,cashEvidence,cashCalls};
};
