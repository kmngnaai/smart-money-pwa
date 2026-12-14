"use strict";
// Experimental VCB dark history template; coordinates in original image pixels.
// Never infer transaction status or amount from color/geometry.
function detectLayout(rgb,width,height){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<250||height<400||width*height>16000000||rgb.length!==width*height*3)throw Error("Invalid image geometry");
 const lo=Math.floor(height*.16),hi=Math.floor(height*.98),scale=width/942;
 const bands=(ys,gap)=>{const out=[];for(const y of ys){const last=out[out.length-1];if(last&&y-last[1]<=gap)last[1]=y;else out.push([y,y]);}return out;};
 const arrows=[],dividers=[];
 for(let y=lo;y<hi;y++){
  let green=0;for(let x=Math.floor(width*.925);x<Math.floor(width*.965);x++){const i=(y*width+x)*3,r=rgb[i],g=rgb[i+1],b=rgb[i+2];if(g>140&&g-b>65&&r-b>45&&g>=r)green++;}
  if(green>=Math.max(1,Math.floor(2*scale)))arrows.push(y);
  let bright=0,count=0;const stride=Math.max(1,Math.floor(width/240));
  for(let x=Math.floor(width*.045);x<Math.floor(width*.955);x+=stride){const i=(y*width+x)*3;let d=0;for(let c=0;c<3;c++)d+=rgb[i+c]-(rgb[i-width*3+c]+rgb[i+width*3+c])/2;if(d>15)bright++;count++;}
  if(bright/count>.65)dividers.push(y);
 }
 const separators=bands(dividers,Math.max(1,Math.round(3*scale))).map(([a,b])=>Math.round((a+b)/2));
 const markers=bands(arrows,Math.max(1,Math.round(3*scale))).filter(([a,b])=>b-a>=4*scale&&b-a<=45*scale);
 const rows=markers.map(([a,b])=>{const center=Math.round((a+b)/2),before=separators.filter(y=>y<center),after=separators.filter(y=>y>center),top=before.at(-1)??lo,bottom=after[0]??hi;
  return {center,top,bottom,edgeTop:before.length===0,edgeBottom:after.length===0,amountBox:[Math.floor(width*.62),Math.max(top,a-Math.round(10*scale)),Math.floor(width*.92),Math.min(bottom,b+Math.round(10*scale))]};});
 // Select the rightmost text cluster. A large horizontal gap separates it from the description.
 for(const r of rows){const [x,y,x2,y2]=r.amountBox;let prev=-1,start=x,found=false;
  for(let u=x;u<x2;u++){let bright=0;for(let v=y;v<y2;v++){const k=(v*width+u)*3;if((rgb[k]+rgb[k+1]+rgb[k+2])/3>165)bright++;}
   if(bright>=Math.max(1,Math.round(2*scale))){if(prev<0||u-prev>22*scale)start=u;prev=u;found=true;}}
  if(found)r.amountBox[0]=Math.max(x,start-Math.round(5*scale));else r.ambiguous=true;
 }
 // Propose first two text bands as date/ID crops. Caller must validate labels and syntax.
 for(const r of rows){const x=Math.floor(width*.03),x2=Math.floor(width*.55),ys=[];
  for(let y=r.top+Math.round(8*scale);y<Math.min(r.bottom,r.top+Math.round(150*scale));y++){let n=0;for(let u=x;u<x2;u++){const k=(y*width+u)*3;if((rgb[k]+rgb[k+1]+rgb[k+2])/3>110)n++;}if(n>10*scale)ys.push(y);}
  const header=bands(ys,Math.max(1,Math.round(4*scale))).filter(([a,b])=>b-a>6*scale);
  const crop=([a,b],end)=>[x,Math.max(r.top,a-Math.round(5*scale)),Math.floor(width*end),Math.min(r.bottom,b+Math.round(5*scale)+1)];
  r.dateBox=header.length?crop(header[0],.48):null;r.idBox=header.length>1?crop(header[1],.41):null;
 }
 const counts=new Map();for(const r of rows){const k=r.top+":"+r.bottom;counts.set(k,(counts.get(k)||0)+1);}for(const r of rows)r.ambiguous=!!r.ambiguous||counts.get(r.top+":"+r.bottom)>1;
 return {rows,separators,requiresReview:true};
}
module.exports={detectLayout};
