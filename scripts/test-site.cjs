const { chromium }=require('@playwright/test');
const {startUiServer}=require('../tests/ui/server.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
 const server=await startUiServer(path.resolve('dist/pages'));
 const browser=await chromium.launch({executablePath:process.env.AZADI_CHROMIUM});
 try{
  for(const [width,height] of [[1440,900],[390,844],[320,760],[820,960],[768,980]]){
   const page=await browser.newPage({viewport:{width,height}});
   const errors=[];
   page.on('pageerror',err=>errors.push(err.message));
   const fallback=await page.request.get(server.url);
   const html=await fallback.text();
   const original=selector=>html.match(new RegExp(selector+'[^>]*href="([^"]+)"'))[1];
   const nextMajor=Number(original('id="apk"').split('/').at(-2).slice(1).split('.')[0])+1;
   const tag=width===820?'v1.2.0':'v'+nextMajor+'.0.0', base='https://github.com/Mr-Saman/azadi-connect/releases/download/'+tag+'/';
   const files=['Azadi-Connect-'+tag.slice(1)+'-Windows-x64-Setup.exe','SHA256SUMS.txt','Azadi-Connect-'+tag.slice(1)+'-Android.apk'];
   await page.route('https://api.github.com/**',r=>width===320?r.abort():r.fulfill({json:{tag_name:tag,assets:files.slice(0,width===768?2:3).map(name=>({name,size:1024,browser_download_url:width===390&&name.endsWith('.apk')?'https://example.org/fake.apk':base+name}))}}));
   await page.goto(server.url);
   await page.waitForSelector('body.ready');
   await page.waitForSelector('.loader',{state:'hidden',timeout:4500});
   await page.evaluate(()=>document.fonts.ready);
   assert.ok(await page.evaluate(()=>dots.length>1000));
   for(const lang of ['fa','en']){
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    await page.screenshot({path:'dist/'+lang+width+'.png'});
    await page.click('#simulate');
    assert.match(await page.locator('#route-result').textContent(),/Frankfurt/);
    await page.click('#simulate');
    assert.match(await page.locator('#route-result').textContent(),/Amsterdam/);
    if(width===1440||width===390)await page.locator('#features').screenshot({path:'dist/demo-'+lang+width+'.png'});
    await page.click('#android-preview');
    assert.ok(await page.locator('#phone').isVisible());
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    await page.click('#windows-preview');
    await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
    await page.click('#language');
   }
   const updateWindows=width!==320 && (width!==820 || html.includes('id="version"></b>'));
   assert.equal(await page.locator('.win').first().getAttribute('href'),updateWindows?base+files[0]:original('class="cta win"'));
   assert.equal(await page.locator('#win-sums').getAttribute('href'),updateWindows?base+files[1]:original('id="win-sums"'));
   const expected=width===1440?base+files[2]:original('id="apk"');
   assert.deepEqual(await page.locator('.apk-download').evaluateAll(links=>links.map(a=>a.href)),[expected,expected]);
   assert.equal(await page.locator('#apk-sums').getAttribute('href'),width===1440?base+files[1]:original('id="apk-sums"'));
   assert.equal(await page.locator('#apk-version').textContent(),expected.split('/').at(-2));
   assert.deepEqual(errors,[]);
   console.log(width,'passed');
   await page.close();
  }
 }finally{await browser.close();await server.close()}
})();
