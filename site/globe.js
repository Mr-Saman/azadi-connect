// Orthographic projection of Natural Earth's public-domain 1:110m land polygons.
// Sample at equal surface spacing once, then rotate points and elevated routes in 3D.
const canvas = document.querySelector('#earth');
const ctx = canvas.getContext('2d');
const rad = Math.PI / 180;
const {sin, cos, PI} = Math;
const dots = [];
function point(lon,lat) {
  return [sin(lon*rad)*cos(lat*rad),sin(lat*rad),cos(lon*rad)*cos(lat*rad)];
}
function sample(map) {
  const mask = document.createElement('canvas');
  mask.width=1440; mask.height=720;
  const g=mask.getContext('2d');
  const {scale,translate}=map.transform;
  for(const polygon of map.objects.land.geometries[0].arcs) {
    g.beginPath();
    for(const ring of polygon) {
      let start=true;
      for(const i of ring) {
        let x=0,y=0;
        const arc=map.arcs[i<0?~i:i].map(([dx,dy])=>[
          (180+translate[0]+(x+=dx)*scale[0])*4,(90-translate[1]-(y+=dy)*scale[1])*4
        ]);
        if(i<0)arc.reverse();
        for(const [a,b] of arc){if(start)g.moveTo(a,b);else g.lineTo(a,b);start=false;}
      }
      g.closePath();
    }
    g.fill('evenodd');
  }
  const pixels=g.getImageData(0,0,1440,720).data;
  for(let lat=-89;lat<90;lat+=1.35)for(let lon=-180;lon<180;lon+=1.35/cos(lat*rad)){
    if(pixels[4*(Math.floor((90-lat)*4)*1440+Math.floor((lon+180)*4))+3]>90)dots.push(point(lon,lat));
  }
}
const origin=point(51.4,35.7);
const paths=[[-74,40],[2,48],[18,-34],[103,1],[139,36],[77,28],[-46,-23],[13,52]].map(([x,y])=>{
  const end=point(x,y);
  return Array.from({length:91},(_,i)=>{
    const t=i/90, q=origin.map((v,k)=>v*(1-t)+end[k]*t);
    const height=1+.22*sin(t*PI);
    return q.map(v=>v*height/Math.hypot(...q));
  });
});
function gradient(x,y,r,stops) {
  const g=ctx.createRadialGradient(x,y,0,x,y,r);
  stops.forEach(([p,c])=>g.addColorStop(p,c));return g;
}
function circle(x,y,r,fill) {
  ctx.fillStyle=fill;ctx.beginPath();ctx.arc(x,y,r,0,2*PI);ctx.fill();
}
let offset=0,previousX=null,angle=.48, last=0;
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
canvas.onpointerdown=e=>{previousX=e.clientX;canvas.setPointerCapture(e.pointerId)};
canvas.onpointermove=e=>{if(previousX!==null){offset+=(previousX-e.clientX)/100;previousX=e.clientX;draw(last)}};
canvas.onlostpointercapture=()=>previousX=null;
function draw(time) {
  const side=Math.round(canvas.clientWidth*Math.min(devicePixelRatio,2));
  if(!side)return;
  if(side!==canvas.width)canvas.width=canvas.height=side;
  ctx.setTransform(side/720,0,0,side/720,side/2,side/2);
  ctx.clearRect(-360,-360,720,720);
  const a=angle+offset, s=sin(a), c=cos(a), p=.4;
  function project([x,y,z]){
    const depth=x*s+z*c;
    return [(x*c-z*s)*255,(-y*cos(p)+depth*sin(p))*255,y*sin(p)+depth*cos(p)];
  }
  circle(0,0,360,gradient(0,0,360,[[0,'#2eeee2'],[.7,'#00cbde60'],[.76,'#00bfdf1a'],[1,'#0ddcdd00']]));
  circle(0,0,255,gradient(0,0,256,[[0,'#092547'],[.76,'#052340'],[.94,'#063d59'],[.99,'#13758a'],[1,'#59f9ed']]));
  ctx.save();ctx.clip();
  circle(-148,-173,500,gradient(-148,-173,500,[[0,'#0aefd94f'],[1,'#00031e99']]));
  ctx.strokeStyle='#5be9e832';ctx.lineWidth=.85;
  for(let i=0;i<23;i++){
    ctx.beginPath();
    for(let j=0;j<=180;j++){
      const [x,y,z]=project(i<12?point(i*30,j-90):point(j*2,(i-17)*15));
      if(z<0||!j)ctx.moveTo(x,y);else ctx.lineTo(x,y);
    }
    ctx.stroke();
  }
  for(const dot of dots){
    const [x,y,z]=project(dot);
    if(z>0)circle(x,y,.5+z*1.14,y+x>145?'#168f9b':y+x>-75?'#26b8b8':'#50e5d3');
  }
  ctx.restore();
  paths.forEach((path,k)=>{
    ctx.beginPath();
    let visible=false;
    for(const q of path){
      const [x,y,z]=project(q);
      if(z<0&&Math.hypot(x,y)<255){visible=false;continue;}
      if(visible)ctx.lineTo(x,y);else ctx.moveTo(x,y);visible=true;
    }
    ctx.strokeStyle='#a1fffacc';ctx.lineWidth=1.25;ctx.stroke();
    for(const i of [90,1+Math.floor((time/42+k*19)%89),...(k===0?[0]:[])]){
      const [x,y,z]=project(path[i]);
      if(z<0&&Math.hypot(x,y)<255)continue;
      const col=i===0?'#ff4054':'#6dffed';
      circle(x,y,i?16:24,gradient(x,y,i?16:24,[[0,col],[1,col+'00']]));
      circle(x,y,i===0?6:i===90?3.5:2.5,i===0?'#ff3449':'#fff');
    }
  });
}
function frame(t) {
  if(!reduce.matches && canvas.getBoundingClientRect().bottom>0 && t-last>=32){
    if(previousX===null) angle+=Math.min(t-last,70)*.000085;
    last=t;draw(t);
  }
  requestAnimationFrame(frame);
}
new ResizeObserver(()=>draw(last)).observe(canvas);
draw(0);
fetch('land.json').then(r=>r.json()).then(sample).catch(()=>{}).finally(()=>{
  draw(0);document.body.classList.add('ready');requestAnimationFrame(frame);
});
