'use strict';
// Unit vectors are precomputed once. Rotate longitude, then tilt to the exit latitude.
window.drawNetwork=(()=>{
 const map=document.getElementById('route-map'), g=map.getContext('2d');
 const rad=Math.PI/180, {cos,sin,PI}=Math;
 function vector(lon,lat){return [cos(lat*rad)*sin(lon*rad),sin(lat*rad),cos(lat*rad)*cos(lon*rad)];}
 const land=[];
 for(let i=0;i<atlas.points.length;i+=2)land.push(vector(atlas.points[i],atlas.points[i+1]));
 let code,center,spin=0,tilt=0,drag=null;
 function paint(){
  const size=Math.round(map.clientWidth*Math.min(devicePixelRatio,2));
  if(!size)return;
  if(map.width!==size)map.width=map.height=size;
  g.setTransform(size/600,0,0,size/600,size/2,size/2);
  g.clearRect(-300,-300,600,600);
  const a=((center?.[0]??38)+spin)*rad,b=Math.max(-85,Math.min(85,(center?.[1]??22)+tilt))*rad;
  const ca=cos(a),sa=sin(a),cb=cos(b),sb=sin(b);
  function project([x,y,z]){
   const depth=x*sa+z*ca;
   return [(x*ca-z*sa)*241,(depth*sb-y*cb)*241,depth*cb+y*sb];
  }
  function disk(x,y,r,fill,line,width=1){
   g.beginPath();g.arc(x,y,r,0,2*PI);
   if(fill){g.fillStyle=fill;g.fill();}
   if(line){g.lineWidth=width;g.strokeStyle=line;g.stroke();}
  }
  disk(0,0,285,null,'#a4ffea38');disk(0,0,263,null,'#91ffde58',1.5);
  const ocean=g.createRadialGradient(-100,-125,20,0,0,249);
  for(const [t,c] of [[0,'#178b96'],[.65,'#075064'],[.94,'#052d48'],[1,'#36c1b5']])ocean.addColorStop(t,c);
  disk(0,0,242,ocean,'#92ffec',2);
  g.strokeStyle='#9dfff529';g.lineWidth=1.2;
  for(let n=-180;n<180;n+=30){
   g.beginPath();let visible=false;
   for(let j=-180;j<=180;j+=3){
    const [x,y,z]=project(n<0?vector(n,(j/2)):vector(j,n-75));
    if(z>0){if(visible)g.lineTo(x,y);else g.moveTo(x,y);}
    visible=z>0;
   }
   g.stroke();
  }
  g.fillStyle='#85f8db';g.beginPath();
  for(const point of land){
   const [x,y,z]=project(point);if(z<=0)continue;
   const r=1+1.7*z;g.moveTo(x+r,y);g.arc(x,y,r,0,2*PI);
  }
  g.fill();
  if(center){
   const [x,y,z]=project(vector(...center));
   if(z>0){
    disk(x,y,34,'#ffb74c40','#ffe7a7',2);
    disk(x,y,18,'#092836','#fff',3);disk(x,y,10,'#ffc460');
   }
  }
  disk(-161,-208,5,'#fff');disk(240,150,4,'#ffcc6d');
 }
 function reset(){spin=tilt=0;paint();}
 map.onpointerdown=e=>{drag=[e.clientX,e.clientY,spin,tilt];map.setPointerCapture(e.pointerId);};
 map.onpointermove=e=>{if(drag){spin=drag[2]+(drag[0]-e.clientX)*.55;tilt=drag[3]+(e.clientY-drag[1])*.45;paint();}};
 map.onlostpointercapture=()=>drag=null;
 map.ondblclick=reset;
 map.onkeydown=e=>{
  if(e.key==='Home'||e.key==='Enter')reset();
  else if(e.key.startsWith('Arrow')){
   e.preventDefault();spin+=({ArrowRight:10,ArrowLeft:-10}[e.key]||0);
   tilt+=({ArrowUp:10,ArrowDown:-10}[e.key]||0);paint();
  }
 };
 new ResizeObserver(paint).observe(map);
 function graph(id,rates,format){
  const node=document.getElementById(id+'-chart'),c=node.getContext('2d');
  const values=rates.map(x=>x[id]);
  const maximum=Math.max(...values,1);
  c.clearRect(0,0,400,64);
  const label=document.getElementById(id+'-rate');
  label.textContent=values.length?format(values.at(-1))+'/s':'';
  if(!values.length)return;
  const color=id==='download'?'#14c8aa':'#8996ff';
  c.beginPath();c.moveTo(0,62);
  for(let i=0;i<40;i++)c.lineTo(i*400/39,62-(values[values.length-40+i]||0)/maximum*54);
  c.lineWidth=3;c.strokeStyle=color;c.stroke();
  c.lineTo(400,64);c.lineTo(0,64);
  const gradient=c.createLinearGradient(0,0,0,64);gradient.addColorStop(0,color+'99');gradient.addColorStop(1,color+'18');
  c.fillStyle=gradient;c.fill();
 }
 return (connection,format)=>{
  const active=connection.status==='connected', country=active&&connection.exit?.country;
  if(country!==code){code=country;center=atlas.countries[code];reset();}
  for(const id of ['download','upload'])graph(id,active?connection.rates||[]:[],format);
 };
})();
