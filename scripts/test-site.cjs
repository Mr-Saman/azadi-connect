const { chromium }=require('@playwright/test');
const {startUiServer}=require('../tests/ui/server.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
 const server=await startUiServer(path.resolve('dist/pages'));
 const browser=await chromium.launch({executablePath:process.env.AZADI_CHROMIUM});
 try{
  for(const [width,height] of [[1440,900],[390,844],[320,760],[820,960]]){
   const page=await browser.newPage({viewport:{width,height}});
   const errors=[];
   page.on('pageerror',err=>errors.push(err.message));
   const tag='v1.4.0', base='https://github.com/Mr-Saman/azadi-connect/releases/download/'+tag+'/';
   const files=['Azadi-Connect-1.4.0-Windows-x64-Setup.exe','SHA256SUMS.txt','Azadi-Connect-1.4.0-Android.apk'];
   await page.route('https://api.github.com/**',r=>width===320?r.abort():r.fulfill({json:{tag_name:tag,assets:files.slice(0,width===390?2:3).map(name=>({name,size:1024,browser_download_url:width===820&&name.endsWith('.apk')?'https://example.org/fake.apk':base+name}))}}));
   await page.goto(server.url);
   await page.waitForSelector('body.ready');
   await page.waitForSelector('.loader',{state:'hidden',timeout:4500});
   await page.evaluate(()=>document.fonts.ready);
   assert.ok(await page.evaluate(()=>dots.length>1000));
   for(const lang of ['fa','en']){
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    await page.screenshot({path:'dist/'+lang+width+'.png'});
    await page.click('#android-preview');
    assert.ok(await page.locator('#phone').isVisible());
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    await page.click('#windows-preview');
    await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
    await page.click('#language');
   }
   assert.equal(await page.locator('.win').first().getAttribute('href'),width===320?'https://github.com/Mr-Saman/azadi-connect/releases/latest':base+files[0]);
   const apkBase=width===1440?base:base.replace('v1.4.0','v1.3.0');
   const expected=apkBase+(width===1440?files[2]:files[2].replace('1.4.0','1.3.0'));
   assert.deepEqual(await page.locator('.apk-download').evaluateAll(links=>links.map(a=>a.href)),[expected,expected]);
   assert.equal(await page.locator('#apk-sums').getAttribute('href'),apkBase+files[1]);
   if(width!==320)assert.equal(await page.locator('#win-sums').getAttribute('href'),base+files[1]);
   assert.deepEqual(errors,[]);
   console.log(width,'passed');
   await page.close();
  }
 }finally{await browser.close();await server.close()}
})();
