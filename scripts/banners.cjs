'use strict';
// Local rendering keeps the bundled fonts and the user's original logo intact.
const {chromium}=require('@playwright/test');
const {startUiServer}=require('../tests/ui/server.cjs');
const fs=require('node:fs/promises');
const path=require('node:path');
(async()=>{
 const root=path.resolve(__dirname,'..');
 const browser=await chromium.launch({executablePath:process.env.AZADI_CHROMIUM});
 const server=await startUiServer(path.join(root,'ui'));
 const dest=path.join(root,'docs/branding');
 try{
  for(const lang of ['fa','en']){
   const fa=lang==='fa';
   for(const kind of ['metro','support',...(fa?['poster']:[])]){
    const support=kind==='support', poster=kind==='poster';
    const page=await browser.newPage({viewport:poster?{width:1500,height:1000}:support?{width:960,height:170}:{width:1280,height:392}});
    const screen=poster?(await fs.readFile(path.join(root,'docs/screenshots/persian-dark.png'))).toString('base64'):'';
    const name=fa?'آزادی کانکت':'Azadi Connect';
    const title=support?(fa?'با یک ستاره از آزادی کانکت حمایت کن':'Give Azadi Connect a star'):fa?'اتصال تو، <em>انتخاب تو.</em>':'Your apps. <em>Your rules.</em>';
    await page.route('**/banner.html', route=>route.fulfill({contentType:'text/html',body:'<html></html>'}));
    await page.goto(server.url+'/banner.html');
    await page.setContent(`<!doctype html><html dir="${fa?'rtl':'ltr'}"><meta charset=utf-8><base href="${server.url}/assets/">
    <style>
    @font-face{font-family:K;font-weight:100 900;src:url(fonts/Kashi-Variable.woff2)}
    @font-face{font-family:I;font-weight:100 900;src:url(fonts/InterVariable.woff2)}
    body{margin:0;display:grid;align-items:center;color:#fff9ef;font-family:I,K,sans-serif;height:100vh;background:radial-gradient(circle at ${fa?'22%':'78%'} 65%,#00747b,transparent 34%),linear-gradient(120deg,#06134a,#04193d 65%,#00384d);overflow:hidden}
    body:before{content:'';position:absolute;inset:0;background:url(tile.svg) center/104px;mask-image:linear-gradient(to ${fa?'right':'left'},black,transparent 75%)}
    section{padding:0 6%;position:relative}
    header{display:flex;align-items:center;gap:16px;font-weight:750;font-size:30px}
    header img{width:64px}
    h1{font-size:${fa?86:69}px;line-height:1.28;margin:20px 0;font-weight:900;letter-spacing:${fa?0:-3}px}
    em{font-style:normal;color:#29e6d0}
    p{font-size:25px;margin:0;color:#cbdfed}
    .orbit{position:absolute;inset-inline-end:7%;width:350px;height:350px;display:grid;place-items:center;border:1px solid #29e6d080;box-shadow:0 0 0 38px #03153544,0 0 0 39px #29e6d044,0 0 0 80px #03153522,0 0 0 81px #29e6d033;border-radius:100%}
    .orbit img{width:100%;filter:drop-shadow(0 10px 24px #001729)}
    .orbit:after{content:'';position:absolute;top:17%;right:11%;border-radius:50%;background:#cffff9;box-shadow:0 0 24px #2affed;width:12px;height:12px}
    .support header,.support .orbit{display:none}.support h1{font-size:36px;margin:0 0 7px;letter-spacing:0}.support p{font-size:20px}
    .star{position:absolute;inset-inline-end:60px;font-size:34px;color:#29e6d0;display:flex;align-items:center;gap:20px;direction:ltr}
    .poster{align-items:start}.poster section{padding-top:96px}.poster .orbit{inset-inline-end:-40px;top:-44px;width:570px;height:570px}
    .poster h1{font-size:96px}.poster p{font-size:34px}.poster header{font-size:42px}
    .screen{position:absolute;width:990px;left:100px;top:494px;border-radius:22px;border:2px solid #337487;box-shadow:0 0 80px #000b;transform:perspective(1600px) rotateY(12deg) rotateZ(-5deg)}
    </style><body class="${kind}">
    <div class="orbit"><img src="mark.svg"></div>
    <section><header><img src="icon.svg">${name}</header><h1>${title}</h1>
    <p>${support?(fa?'پروژه را در گیت‌هاب به دیگران معرفی کن.':'Help more people discover it on GitHub.'):(fa?'از یک برنامه تا تمام دستگاه، با پروفایل خودت':'From a single app to your whole device. Bring your own VPN.')}</p></section>
    ${support?'<div class="star"><img width="98" src="icon.svg">★</div>':''}
    ${poster?'<img class="screen" src="data:image/png;base64,'+screen+'">':''}
    </body>`);
    await page.evaluate(()=>document.fonts.ready);
    const png=await page.screenshot();
    const file=path.join(dest,kind+'-'+lang);
    if(support)await fs.writeFile(file+'.svg',`<svg xmlns="http://www.w3.org/2000/svg" width="960" height="170" viewBox="0 0 960 170"><title>${title}</title><image width="960" height="170" href="data:image/png;base64,${png.toString('base64')}"/></svg>`);
    else if(poster){
     const webp=await page.evaluate(async data=>{
      const img=new Image();img.src='data:image/png;base64,'+data;await img.decode();
      const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
      c.getContext('2d').drawImage(img,0,0);return c.toDataURL('image/webp',.94).split(',')[1];
     },png.toString('base64'));
     await fs.writeFile(file+'.webp',Buffer.from(webp,'base64'));
    }else await fs.writeFile(file+'.png',png);
    await page.close();
   }
  }
 }finally{await browser.close();await server.close()}
})();
