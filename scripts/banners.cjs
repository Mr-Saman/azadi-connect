'use strict';
// Render local type and artwork into portable README images without remote fonts.
const {chromium}=require('@playwright/test');
const path=require('node:path');
const {startUiServer}=require('../tests/ui/server.cjs');
(async()=>{
 const root=path.join(__dirname,'..');
 const browser=await chromium.launch({executablePath:process.env.AZADI_CHROMIUM||undefined});
 const server=await startUiServer(path.join(root,'ui'));
 try {
  for(const lang of ['en','fa']){
   const fa=lang==='fa';
   const page=await browser.newPage({viewport:{width:1280,height:392}});
   const html=`<!doctype html><html lang="${lang}" dir="${fa?'rtl':'ltr'}"><meta charset="utf-8"><base href="${server.url}/assets/">
    <style>
    @font-face{font-family:Vazir;src:url('fonts/Vazir-Bold.woff2')}
    @font-face{font-family:Inter;src:url('fonts/InterVariable.woff2');font-weight:100 900}
    *{box-sizing:border-box}
    body{margin:0;color:white;background:linear-gradient(${fa?260:100}deg,#091b47,#17469b 52%,#458be8);font:500 20px/1.5 ${fa?'Vazir,Inter':'Inter'};overflow:hidden}
    .art{position:absolute;height:100%;bottom:0;inset-inline-end:0;transform:scaleX(${fa?-1:1});mask-image:linear-gradient(to right,transparent 11%,black 47%);z-index:-1}
    main{padding:42px 64px}
    header,footer{display:flex;align-items:center;gap:14px}
    header{font-size:27px;font-weight:650}
    header img{width:53px}
    h1{font-size:${fa?52:58}px;font-weight:650;letter-spacing:${fa?0:'-.045em'};margin:26px 0 0}
    p{margin:0;color:#d9ebff}
    footer{margin-top:48px;font:600 16px Inter;letter-spacing:.03em}
    span{background:#ffffff19;padding:10px 18px;border-bottom:3px solid #6be7dc}
    span:nth-child(2){border-color:#ffce90}
    </style>
    <img class="art" src="damavand.svg">
    <main>
     <header><img src="icon.svg">${fa?'آزادی کانکت':'Azadi Connect'}</header>
     <h1>${fa?'VPN فقط برای یک برنامه':'VPN for one app.'}</h1>
     <p>${fa?'بقیهٔ برنامه‌ها مستقیم به اینترنت وصل می‌شوند.':'Keep the rest of Windows on your direct connection.'}</p>
     <footer><span dir="ltr">Windows 10 / 11</span><span dir="ltr">x64</span><span>Open source</span></footer>
    </main></html>`;
   await page.route('**/banner.html',route=>route.fulfill({contentType:'text/html',body:html}));
   await page.goto(server.url+'/banner.html');
   await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(img=>img.decode()));});
   await page.screenshot({path:path.join(root,'docs/branding','metro-'+lang+'.png')});
   await page.close();
  }
 } finally {await browser.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
