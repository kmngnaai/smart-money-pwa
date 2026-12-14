"use strict";
const assert=require('node:assert/strict'),{detectLayout}=require('./vcb-layout.cjs');
function fixture(w,h,{extra=false,blank=false}={}){
 const rgb=new Uint8Array(w*h*3).fill(18),s=w/942;
 const rect=(x,y,x2,y2,c)=>{for(let v=Math.round(y*s);v<Math.round(y2*s);v++)for(let u=Math.round(x*s);u<Math.round(x2*s);u++)rgb.set(c,(v*w+u)*3);};
 if(!blank){for(const y of [430,750,1160])rect(42,y,900,y+1,[70,70,70]);
  for(const [top,center] of [[430,590],[750,950]]){
   rect(35,top+35,315,top+55,[155,155,155]);rect(35,top+84,375,top+109,[240,240,240]);
   rect(584,center-10,605,center+10,[240,240,240]);rect(655,center-3,665,center+3,[240,240,240]);rect(676,center-12,790,center+12,[240,240,240]);rect(800,center-12,854,center+12,[240,240,240]);rect(882,center-13,886,center+14,[180,220,35]);
  }
  if(extra)rect(882,650,886,675,[180,220,35]);
 }
 return detectLayout(rgb,w,h);
}
for(const [w,h] of [[942,2048],[471,1024]]){const d=fixture(w,h);assert.equal(d.rows.length,2);assert.equal(d.separators.length,3);for(const r of d.rows){assert.ok(r.amountBox[0]>w*.67);assert.ok(r.amountBox[0]<w*.70);assert.ok(r.dateBox&&r.idBox);assert.equal(r.ambiguous,false);}assert.equal(d.requiresReview,true);}
assert.equal(fixture(942,2048,{blank:true}).rows.length,0);
const a=fixture(942,2048,{extra:true});assert.equal(a.rows.length,3);assert.equal(a.rows.filter(r=>r.ambiguous).length,2);
assert.throws(()=>detectLayout(new Uint8Array(0),942,2048));console.log('PASS VCB layout: geometry, scaled fixtures, contamination, blank, ambiguity, invalid input');
