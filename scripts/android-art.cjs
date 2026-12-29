// Export our Windows vectors at high density for Jetpack Compose.
const {chromium}=require('@playwright/test');
const path=require('node:path');
(async()=>{
 const root=path.resolve(__dirname,'..');
 const target=path.join(root,'android/app/src/main/res/drawable-nodpi');
 const browser=await chromium.launch({executablePath:process.env.AZADI_CHROMIUM});
 try{
  const page=await browser.newPage({viewport:{width:1360,height:600}});
  await page.setContent('<style>body{margin:0}svg{display:block;width:100%}</style>'+require('node:fs').readFileSync(path.join(root,'ui/assets/damavand.svg'),'utf8'));
  await page.screenshot({path:target+'/damavand.png',omitBackground:true});
  await page.setViewportSize({width:192,height:192});
  await page.setContent('<style>body{margin:0}svg{display:block;width:100%}</style>'+require('node:fs').readFileSync(path.join(root,'ui/assets/tile.svg'),'utf8'));
  await page.screenshot({path:target+'/tile.png',omitBackground:true});
  await page.goto('about:blank');
  await page.setViewportSize({width:96,height:96});
  await page.addScriptTag({path:path.join(root,'ui/icons.js')});
  for(const name of ['grid','layers','apps','settings','download','arrowUp','arrowDown','pulse','clock','power','globe','route','sun','shield','refresh','star']){
   await page.evaluate(n=>{
    document.body.style.margin=0;
    document.body.innerHTML=window.icon(n);
    document.querySelector('svg').style='width:96px;display:block;stroke:white;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round;fill:none';
   },name);
   await page.screenshot({path:target+'/line_'+name.toLowerCase()+'.png',omitBackground:true});
  }
 }finally{await browser.close()}
})();
