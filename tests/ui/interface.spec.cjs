const {test,expect}=require('@playwright/test');
const path=require('node:path');
const fs=require('node:fs');
const testIcon='data:image/png;base64,'+fs.readFileSync(path.resolve(__dirname,'../../ui/assets/tray.png')).toString('base64');
const {startUiServer}=require('./server.cjs');
const root=path.resolve(__dirname,'../..');
const screenshots=process.env.AZADI_SCREENSHOT_DIR||path.join(root,'docs/screenshots');
let server;
test.beforeAll(async()=>{server=await startUiServer(path.join(root,'ui'));});
test.afterAll(async()=>{await server?.close();});
test.beforeEach(async({page})=>{
 await page.addInitScript(icon=>{
  let state={version:'1.2.0',profiles:[],apps:[],language:'fa',theme:'dark',mode:'apps',connection:{status:'disconnected',upload:0,download:0},encryption:true};
  if(sessionStorage.getItem('startup')){
   Object.assign(state,{startupCheck:true,update:{status:'checking'}},JSON.parse(sessionStorage.getItem('startup')));
  }
  const response=()=>Promise.resolve({ok:true,data:structuredClone(state)});
  window.azadi={state:response,onState:fn=>{window.pushState=patch=>fn(structuredClone(Object.assign(state,patch)));},preferences:changes=>{Object.assign(state,changes);return response();},importText:raw=>{state.profiles.push({id:'example',name:raw,protocol:'vless',server:'example.invalid'});state.selectedId='example';return response();},selectProfile:id=>{state.selectedId=id;return response();},deleteProfile:()=>{state.profiles=[];return response();},connect:()=>Promise.resolve({ok:false,error:'selectApps'}),disconnect:response,window:response,openProject:response,appIcons:()=>Promise.resolve({ok:true,data:state.apps.map(path=>({path,icon}))}),runningApps:()=>Promise.resolve({ok:true,data:[{path:'C:\\Example\\example.exe',name:'example.exe',icon},{path:'C:\\Tools\\Reader.exe',name:'Reader.exe',icon:null},{path:'C:\\Browser\\firefox.exe',name:'firefox.exe',icon}]}),chooseApp:p=>{if(state.mode==='single')state.singleApp=p;else state.apps.push(p);return response();},
    focusApp:p=>{state.mode='single';state.singleApp=p;return response();}};
 },testIcon);
 await page.goto(server.url);
 await page.evaluate(()=>document.fonts.ready);
});
test('Persian uses local Kashi, RTL and visible dual-language Iran footer',async({page})=>{
 await expect(page.locator('html')).toHaveAttribute('dir','rtl');
 await expect(page.locator('h1')).toHaveText('نمای کلی');
 expect(await page.evaluate(()=>document.fonts.check('12px Kashi')&&getComputedStyle(document.body).fontFamily.startsWith('Kashi'))).toBeTruthy();
 await expect(page.locator('.for-iran')).toContainText('برای ایران');await expect(page.locator('.for-iran')).toContainText('For Iran');
 const b=await page.locator('footer').boundingBox();expect(b.y+b.height).toBeLessThanOrEqual(850);
 await page.locator('#mode-single').click();
 await page.screenshot({animations:'disabled',path:path.join(screenshots,'persian-dark.png')});
});
test('English changes direction, text and font; light theme works',async({page})=>{
 await page.locator('#language').click();await expect(page.locator('html')).toHaveAttribute('dir','ltr');await expect(page.locator('h1')).toHaveText('Overview');
 expect(await page.evaluate(()=>getComputedStyle(document.body).fontFamily)).toMatch(/^Inter/);
 await page.screenshot({animations:'disabled',path:path.join(screenshots,'english-dark.png')});
 await page.locator('#theme').click();await expect(page.locator('html')).toHaveAttribute('data-theme','light');await page.screenshot({animations:'disabled',path:path.join(screenshots,'english-light.png')});
});
test('imported profile names render as text and cannot inject HTML',async({page})=>{
 await page.locator('.import-trigger').first().click();await page.locator('#profile-text').fill('<img src=x onerror="window.injected=true">');await page.locator('#paste-import').click();
 await page.locator('[data-page=profiles]').click();await expect(page.locator('#profiles-list')).toContainText('<img src=x');expect(await page.locator('#profiles-list img').count()).toBe(0);expect(await page.evaluate(()=>window.injected)).toBeUndefined();
});
test('application picker, mode switching and errors are functional',async({page})=>{
 await page.locator('#mode-system').click();await expect(page.locator('#mode-system')).toHaveClass(/selected/);
 await page.locator('[data-page=apps]').click();await page.locator('#running-apps').click();await page.locator('#running-list button').first().click();await expect(page.locator('#apps-list')).toContainText('example.exe');
 await page.locator('[data-page=dashboard]').click();await page.locator('#connect').click();await expect(page.locator('#toast')).toHaveClass(/error/);
});
test('all language keys match and every page remains within the desktop width',async({page})=>{
 expect(await page.evaluate(()=>JSON.stringify(Object.keys(messages.fa).sort())===JSON.stringify(Object.keys(messages.en).sort()))).toBeTruthy();
 await page.setViewportSize({width:980,height:740});
 for(const name of ['dashboard','profiles','apps','usage','settings','updates']){await page.locator(`[data-page=${name}]`).click();expect(await page.evaluate(()=>document.body.scrollWidth<=innerWidth)).toBeTruthy();}
});
test('Kill Switch is optional and changing the preference alone does not claim an armed lock',async({page})=>{
 await page.locator('[data-page=settings]').click();
 await expect(page.locator('#kill-switch')).not.toBeChecked();
 await page.locator('#kill-switch').check();
 await expect(page.locator('#kill-switch')).toBeChecked();
 await expect(page.locator('#network-lock-banner')).toBeHidden();
 const iran=require('../../app/data/iran.json');
 await page.evaluate(data=>window.pushState(data),{iranDate:iran.date,iranCount:iran.ipv4.length+iran.ipv6.length});
 await page.locator('#kill-switch').evaluate(el=>el.scrollIntoView({block:'center'}));
 await page.screenshot({animations:'disabled',path:path.join(screenshots,'kill-switch.png')});
});
test('engine details stay visible as text and persistent protection has explicit recovery',async({page})=>{
 await page.evaluate(()=>{
  const failed={version:'0.2.0',language:'en',theme:'dark',mode:'system',apps:[],profiles:[],encryption:true,killSwitch:true,networkLock:{active:true,complete:true,mode:'system'},connection:{status:'error',error:'coreFailed',detail:'stage=startup\nexit=23\nFATAL TUN unavailable <img src=x>'}};
  window.azadi.connect=async()=>({ok:true,data:structuredClone(failed)});
  window.azadi.copyDiagnostics=async()=>{window.copied=true;return {ok:true,data:true};};
  window.azadi.restoreNetwork=async()=>({ok:true,data:{...failed,killSwitch:false,networkLock:{active:false},connection:{status:'disconnected'}}});
 });
 await page.locator('#connect').click();
 await expect(page.locator('#connection-error.k-alert--error .k-alert__icon')).toBeVisible();
 await expect(page.locator('#connection-error')).toBeVisible();await expect(page.locator('#error-detail')).toContainText('exit=23');
 await expect(page.locator('#error-detail')).toContainText('<img src=x>');expect(await page.locator('#error-detail img').count()).toBe(0);
 await expect(page.locator('#error-message')).not.toContainText('kill switch');
 await expect(page.locator('#network-lock-banner')).toBeVisible();await expect(page.locator('#mode-apps')).toBeDisabled();
 await page.locator('#copy-diagnostics').click();expect(await page.evaluate(()=>window.copied)).toBeTruthy();
 await page.screenshot({animations:'disabled',path:path.join(screenshots,'diagnostics.png')});
 await page.locator('#restore-network').click();await expect(page.locator('#network-lock-banner')).toBeHidden();
 await expect(page.locator('#footer-status')).toHaveText('Direct internet');await expect(page.locator('#mode-apps')).toBeEnabled();
});

test('overview fits the minimum window and long lists scroll without moving the header or footer',async({page})=>{
 for(const size of [{width:1240,height:850},{width:980,height:740}]){
  await page.setViewportSize(size);
  expect(await page.locator('#workspace-content').evaluate(e=>e.scrollHeight<=e.clientHeight+1)).toBeTruthy();
  await expect(page.getByText('Made with ChatGPT')).toHaveCount(0);
 }
 await page.evaluate(()=>{window.azadi.runningApps=async()=>({ok:true,data:Array.from({length:60},(_,i)=>({path:'C:\\Apps\\Program'+i+'.exe',icon:null}))});});
 await page.locator('[data-page=apps]').click();await page.locator('#running-apps').click();
 const header=await page.locator('.topline').boundingBox(),footer=await page.locator('footer').boundingBox();
 await page.locator('#workspace-content').evaluate(e=>e.scrollTop=e.scrollHeight);
 expect((await page.locator('.topline').boundingBox()).y).toBe(header.y);
 expect((await page.locator('footer').boundingBox()).y).toBe(footer.y);
 expect(await page.evaluate(()=>document.documentElement.scrollTop===0&&document.body.scrollHeight===innerHeight)).toBeTruthy();
});
test('application search filters running and selected apps, with native icons and safe fallback',async({page})=>{
 await page.locator('[data-page=apps]').click();await page.locator('#running-apps').click();
 await expect(page.locator('#running-list .item-row')).toHaveCount(3);
 await expect(page.locator('#running-list .app-avatar img')).toHaveCount(2);
 await page.locator('#app-search').fill('FIREFOX');await expect(page.locator('#running-list .item-row')).toHaveCount(1);
 await page.locator('#running-list button').click();await expect(page.locator('#apps-list')).toContainText('firefox.exe');
 await expect(page.locator('#apps-list .app-avatar img')).toHaveCount(1);
 await page.locator('#app-search').fill('reader');await expect(page.locator('#running-list .item-row')).toHaveCount(1);
 await expect(page.locator('#running-list .app-avatar img')).toHaveCount(0);
 await expect(page.locator('#apps-list .item-row')).toHaveCount(0);
 await page.locator('#app-search').fill('no-such-application');await expect(page.locator('#running-list .item-row')).toHaveCount(0);
 await page.locator('#app-search').fill('');await expect(page.locator('#running-list .item-row')).toHaveCount(3);
 await page.locator('#language').click();await expect(page.locator('#app-search')).toHaveAttribute('placeholder','Search by app name or file path…');
 await page.screenshot({animations:'disabled',path:path.join(screenshots,'applications.png')});
});
test('GitHub support is localized and opens only through the project action',async({page})=>{
 await page.evaluate(()=>{window.azadi.openProject=async()=>{window.projectOpened=true;return{ok:true,data:true};};});
 await expect(page.locator('#star-project')).toContainText('با استار');await page.locator('#star-project').click();
 expect(await page.evaluate(()=>window.projectOpened)).toBeTruthy();
 await page.locator('#language').click();await expect(page.locator('#star-project')).toContainText('Star on GitHub');
 await page.locator('[data-page=settings]').click();await expect(page.locator('main')).not.toContainText('ChatGPT');
});

test('localized pin action reveals the installed shortcut and explains the Windows choice',async({page})=>{
 await page.evaluate(()=>{window.azadi.openShortcuts=async()=>{window.shortcutOpened=true;return {ok:true,data:true};};});
 await page.locator('[data-page=settings]').click();
 await expect(page.locator('#open-shortcuts')).toHaveText('نمایش میانبر برای پین');await page.locator('#open-shortcuts').click();
 expect(await page.evaluate(()=>window.shortcutOpened)).toBeTruthy();await expect(page.locator('#toast')).toContainText('Pin to Start');
 await page.locator('#language').click();await expect(page.locator('#open-shortcuts')).toHaveText('Show shortcut to pin');
 await page.locator('#open-shortcuts').click();await expect(page.locator('#toast')).toContainText('Pin to taskbar');
});

test('session timer is disabled until connected and update center exposes download state',async({page})=>{
 await page.locator('[data-page=settings]').click();
 await expect(page.locator('#session-timer')).toBeDisabled();
 await page.evaluate(async()=>{
  window.azadi.state=async()=>({ok:true,data:{version:'1.2.0',profiles:[],apps:[],language:'en',theme:'dark',mode:'apps',connection:{status:'connected',startedAt:Date.now()},update:{status:'available',version:'0.5.0'}}});
  await call('state');
 });
 await expect(page.locator('#session-timer')).toBeEnabled();
 await page.locator('[data-page=updates]').click();
 await expect(page.locator('#update-action')).toBeVisible();
 await expect(page.locator('#update-action')).toHaveText('Download update');
 await expect(page.locator('#update-status')).toContainText('0.5.0');
 await page.evaluate(()=>{window.azadi.update=async action=>{window.requestedUpdate=action;return {ok:true};};});
 await page.locator('#update-action').click();
 expect(await page.evaluate(()=>window.requestedUpdate)).toBe('download');
});
test('floating errors are dismissible and cannot inject markup',async({page})=>{
 await page.evaluate(()=>toast('<img src=x onerror=alert(1)>',true));
 await expect(page.locator('#toast')).toHaveAttribute('role','alert');
 await expect(page.locator('#toast img')).toHaveCount(0);
 await expect(page.locator('#toast.k-alert--error .k-alert__icon svg')).toBeVisible();
 await expect(page.locator('#toast .k-alert__close')).toHaveAccessibleName(/.+/);
 await page.locator('#toast button').click();
 await expect(page.locator('#toast')).not.toHaveClass(/visible/);
});

test('one app replaces the previous target and preserves the multi-app selection',async({page})=>{
 await page.locator('#mode-single').click();
 await page.locator('#connect').click();
 await expect(page.locator('#view-apps')).toBeVisible();
 await page.locator('#running-apps').click();
 await page.locator('#running-list button').first().click();
 await page.locator('#running-list button').nth(1).click();
 await expect(page.locator('#apps-list .item-row')).toHaveCount(1);
 await expect(page.locator('#apps-list')).toContainText('Reader.exe');
 await page.locator('#apps-mode').selectOption('apps');
 await expect(page.locator('#apps-list .item-row')).toHaveCount(0);
 await page.locator('#running-list button').last().click();
 await page.locator('#running-list button').first().click();
 await page.locator('#apps-list .button').first().click();
 await expect(page.locator('#apps-mode')).toHaveValue('single');
 await page.locator('[data-page=dashboard]').click();
 await expect(page.locator('#quick-app-list')).toContainText('firefox.exe');
 await page.locator('#mode-apps').click();
 await expect(page.locator('#quick-app-list')).toContainText('+1');
});

test('data usage has daily history, local periods and an accessible storage warning',async({page})=>{
 await page.evaluate(async()=>{
  const recent=Array.from({length:31},(_,i)=>({date:new Date(Date.UTC(2026,6,8-i)).toISOString().slice(0,10),download:(1+((i*5)%9))*2**28,upload:(1+((i*3)%7))*2**26}));
  const sum=n=>recent.slice(0,n).reduce((a,d)=>({download:a.download+d.download,upload:a.upload+d.upload}),{download:0,upload:0});
  window.azadi.usageReport=async(period,anchor)=>{
   window.lastRequest={period,anchor};
   return {ok:true,data:{start:anchor,end:anchor,rows:[
    {name:'firefox.exe',download:164*2**20,upload:32*2**20},
    {name:'telegram.exe',download:80*2**20,upload:24*2**20},
    {name:null,download:12*2**20,upload:8*2**20}
   ]}};
  };
  state.usage={recent,day:sum(1),week:sum(5),month:sum(8)};
  render();
 });
 await page.locator('[data-page=usage]').click();
 await expect(page.locator('#history tr')).toHaveCount(31);
 await expect(page.locator('#app-usage')).toContainText('firefox.exe');
 await expect(page.locator('#app-usage')).toContainText('نامشخص');
 await expect(page.locator('.day>bdi')).toHaveText('320.0 MB');
 await expect(page.locator('#history tr').first()).toContainText('256.0 MB');
 await page.screenshot({animations:'disabled',path:path.join(screenshots,'usage-fa.png')});
 await page.setViewportSize({width:980,height:740});
 await page.evaluate(()=>{state.language='en';state.usage.error=true;render();});
 await expect(page.locator('#usage-error')).toContainText('Unable to read or save');
 await expect(page.locator('#periods')).toContainText('This week');
 await page.locator('#app-date').fill('2026-07-01');
 for(const period of ['week','month','day']){
  await page.locator('#app-period').selectOption(period);
  expect(await page.evaluate(()=>window.lastRequest)).toEqual({period,anchor:'2026-07-01'});
 }
 expect(await page.locator('#workspace-content').evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
});

test('reduced motion, unknown lock protection and error feedback inside a modal',async({page})=>{
 expect(await page.locator('.traveller').evaluate(e=>getComputedStyle(e).animationName)).toBe('none');
 await page.emulateMedia({reducedMotion:'no-preference'});
 await expect(page.locator('.traveller')).toHaveCSS('animation-name','journey');
 await page.evaluate(()=>{window.azadi.importText=async()=>({ok:false,error:'invalidProfile',detail:'<bad>'});});
 await page.locator('.import-trigger').first().click();
 await page.locator('#paste-import').click();
 await expect(page.locator('#import-error')).toContainText('<bad>');
 await page.locator('#close-import').click();
 await page.evaluate(()=>{state.networkLock={unknown:true};render();});
 for(const selector of ['#mode-single','#connect','#apps-mode','#add-app'])await expect(page.locator(selector)).toBeDisabled();
 await expect(page.locator('#restore-network')).toBeEnabled();
});

test('single-app verification distinguishes engine connectivity from live app traffic',async({page})=>{
 await page.evaluate(()=>{
  state.mode='single';state.singleApp='C:\\Reader.exe';state.language='en';
  state.connection={status:'connected',vpnFlows:0};render();
 });
 await expect(page.locator('#status-caption')).toContainText('No active connection');
 await page.evaluate(()=>{state.connection.vpnFlows=2;render();});
 await expect(page.locator('#status-caption')).toContainText('VPN · 2');
 await expect(page.locator('#mode-system')).toBeDisabled();
 await expect(page.locator('#connect')).toBeEnabled();
});

async function startup(page,initial={}){
 await page.evaluate(initial=>sessionStorage.setItem('startup',JSON.stringify(initial)),initial);
 await page.reload();
 await page.evaluate(()=>document.fonts.ready);
}
test('automatic update splash animates once and opens the update center only on request',async({page})=>{
 await page.emulateMedia({reducedMotion:'no-preference'});
 await startup(page);
 await expect(page.locator('#launch-status')).toContainText('بررسی');
 await expect(page.locator('.launch-mark image')).toHaveAttribute('href','assets/mark.svg');
 await expect(page.locator('.launch-mark .sweep').first()).toHaveCSS('animation-name','spin');
 await expect(page.locator('.shell')).toHaveAttribute('inert','');
 await page.screenshot({animations:'disabled',path:path.join(screenshots,'startup-fa.png')});
 await page.evaluate(()=>window.pushState({update:{status:'available',version:'1.2.0'}}));
 await expect(page.locator('#launch-status')).toContainText('1.2.0');
 await page.locator('#review-update').click();
 await expect(page.locator('#splash')).toBeHidden();
 await expect(page.locator('#update-action')).toBeFocused();
 await expect(page.locator('#update-action')).toBeEnabled();
});
test('slow update check can be skipped and cannot reopen or navigate after app entry',async({page})=>{
 await startup(page,{language:'en'});
 await expect(page.locator('#launch-status')).toHaveText('Checking for updates…');
 await expect(page.locator('.sweep').first()).toHaveCSS('animation-name','none');
 await page.locator('#skip-launch').click();
 await page.locator('[data-page=apps]').click();
 await page.evaluate(()=>window.pushState({update:{status:'available',version:'1.2.0'}}));
 await expect(page.locator('#splash')).toBeHidden();
 await expect(page.locator('#view-apps')).toBeVisible();
 await expect(page.locator('#update-badge')).toBeVisible();
});
test('splash exits after success, offline failure or timeout and never masks recovery',async({page})=>{
 await page.clock.install();
 for(const status of ['current','error','checking']){
  await startup(page,{language:'en',update:{status}});
  await expect(page.locator('#launch-status')).toHaveText({current:'You are up to date',error:'Update check failed. Retry in Update center.',checking:'Checking for updates…'}[status]);
  await page.clock.fastForward(5200);
  await expect(page.locator('#splash')).toBeHidden();
  await expect(page.locator('.shell')).not.toHaveAttribute('inert','');
 }
 await startup(page,{networkLock:{active:true,complete:true,mode:'apps'}});
 await expect(page.locator('#splash')).toBeHidden();
 await expect(page.locator('#restore-network')).toBeEnabled();
});

test('retry stays transient, keeps controls locked and only shows final diagnostics on failure',async({page})=>{
 await page.evaluate(()=>window.pushState({connection:{status:'connecting',retrying:true}}));
 await expect(page.locator('#retry-message')).toBeVisible();
 await expect(page.locator('#connection-error')).toBeHidden();
 await expect(page.locator('#connect')).toBeDisabled();
 await expect(page.locator('#add-subscription')).toBeDisabled();
 await page.evaluate(()=>window.pushState({connection:{status:'connected',latency:24}}));
 await expect(page.locator('#retry-message')).toBeHidden();
 await expect(page.locator('#connection-error')).toBeHidden();
 await page.evaluate(()=>window.pushState({connection:{status:'error',error:'coreFailed',detail:'stage=startup\nexit=2'}}));
 await expect(page.locator('#error-detail')).toContainText('exit=2');
});
test('subscription group cards, refresh, local profiles, search, bilingual layout and removal',async({page})=>{
 await page.evaluate(()=>{
  const profiles=[
   {name:'Frankfurt • 01',protocol:'vless',server:'de.example'},
   {name:'Amsterdam • 02',protocol:'trojan',server:'nl.example'},
   {name:'Stockholm • 03',protocol:'vmess',server:'se.example'},
   {name:'Oslo • 04',protocol:'shadowsocks',server:'no.example'}
  ].map((p,i)=>({...p,id:String(i),groupId:'g'}));
  const local={id:'local-id',protocol:'wireguard',name:'Home',server:'home.example'};
  const g={id:'g',name:'اروپا',updatedAt:Date.UTC(2026,1,1)};
  const deliver=patch=>{window.pushState(patch);return {ok:true,data:true};};
  window.azadi.addSubscription=async(name,url)=>{
   if(name!==g.name||!url.endsWith('fixture-secret'))throw Error();
   const data={...state,subscriptions:[g],profiles:[local,...profiles],selectedId:'0'};
   window.pushState(data);return {ok:true,data};
  };
  window.azadi.refreshSubscription=async()=>deliver({subscriptions:[{...g,skipped:2}],profiles:[local,...profiles.slice(0,2)]});
  window.azadi.removeSubscription=async()=>deliver({subscriptions:[],profiles:[local],selectedId:null});
 });
 await page.locator('[data-page=profiles]').click();
 await page.locator('#add-subscription').click();
 await page.locator('#group-name').fill('اروپا');
 await page.locator('#group-url').fill('https://provider.example/sub/fixture-secret');
 await page.locator('#submit-subscription').click();
 await expect(page.locator('#subscription-dialog')).toBeHidden();
 await expect(page.locator('#group-url')).toHaveValue('');
 await expect(page.locator('body')).not.toContainText('fixture-secret');
 await expect(page.locator('#profile-select optgroup')).toHaveCount(2);
 await expect(page.locator('.server-card')).toHaveCount(4);
 await expect(page.locator('.chosen')).toContainText('Frankfurt');
 await page.locator('#toast button').click();
 await page.screenshot({path:path.join(screenshots,'profiles-fa.png'),animations:'disabled'});
 await page.locator('#profile-search').fill('TROJAN');
 await expect(page.locator('.server-card')).toHaveCount(1);
 await page.locator('.server-select').click();
 await expect(page.locator('#profile-headline')).toContainText('Amsterdam');
 await page.locator('#profile-search').clear();
 await page.locator('#language').click();
 await page.setViewportSize({width:980,height:740});
 await page.locator('#theme').click();
 await page.locator('#group-filter').selectOption('');
 await expect(page.locator('.server-card')).toHaveCount(5);
 expect(await page.locator('#workspace-content').evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
 await page.locator('.sync-group').click();
 await expect(page.locator('.group-warn')).toContainText('2 unsupported');
 await expect(page.locator('.server-card')).toHaveCount(3);
 page.once('dialog',dialog=>dialog.accept());
 await page.locator('.group-heading .remove').click();
 await expect(page.locator('.server-card')).toHaveCount(1);
 await expect(page.locator('.server-card')).toContainText('Home');
});
test('subscription URLs in ordinary import require explicit confirmation and show safe inline failures',async({page})=>{
 await page.evaluate(()=>{
  window.azadi.addSubscription=async()=>{window.subCalls=(window.subCalls||0)+1;return {ok:false,error:'subscriptionFailed'};};
 });
 await page.locator('.import-trigger').first().click();
 await page.locator('#profile-text').fill('https://provider.example/sub/test');
 await page.locator('#paste-import').click();
 await expect(page.locator('#subscription-dialog')).toBeVisible();
 expect(await page.evaluate(()=>window.subCalls)).toBeUndefined();
 await expect(page.locator('#group-url')).toHaveAttribute('type','password');
 await page.locator('#submit-subscription').click();
 await expect(page.locator('#subscription-error')).toContainText('دریافت اشتراک');
 await page.keyboard.press('Escape');
 await expect(page.locator('#group-url')).toHaveValue('');
});

test('Iran switch, independent site selection, lock scope and saved choices',async({page})=>{
 await page.evaluate(()=>window.pushState({iranDate:'2026-12-28',iranCount:2798}));
 await page.locator('[data-page=settings]').click();
 await expect(page.locator('#iran-direct')).not.toBeChecked();
 await expect(page.locator('#iran-source')).toContainText('2,798');
 await page.locator('#iran-direct').check();
 await page.locator('#choose-sites').click();
 await expect(page.locator('#apps-mode')).toHaveValue('sites');
 await expect(page.locator('#site-grid input')).toHaveCount(7);
 await expect(page.locator('#app-search')).toBeHidden();
 await page.locator('[data-page=profiles]').click();
 await expect(page.locator('#profile-search')).toBeVisible();
 await page.locator('[data-page=apps]').click();
 await expect(page.locator('#add-app')).toBeHidden();
 await page.locator('#site-openai').check();
 await page.locator('#site-youtube').check();
 await page.locator('#site-radiojavan').check();
 await page.locator('#site-youtube').uncheck();
 await expect(page.locator('#site-grid input:checked')).toHaveCount(2);
 await page.screenshot({path:path.join(screenshots,'services-fa.png'),animations:'disabled'});
 await page.locator('#apps-mode').selectOption('apps');
 await expect(page.locator('#site-panel')).toBeHidden();
 await expect(page.locator('#add-app')).toBeVisible();
 await page.locator('[data-page=dashboard]').click();
 await page.locator('#mode-sites').click();
 await expect(page.locator('#site-radiojavan')).toBeChecked();
 await page.locator('[data-page=dashboard]').click();
 await expect(page.locator('#quick-app-list')).toHaveText('OpenAI · Radio Javan');
 await page.locator('#language').click();
 await page.locator('[data-page=settings]').click();
 await expect(page.locator('#iran-direct')).toBeChecked();
 await page.locator('#kill-switch').check();
 await page.locator('[data-page=apps]').click();
 await expect(page.locator('#site-warning')).toContainText('system-wide');
 await page.evaluate(()=>window.pushState({networkLock:{active:true,mode:'system',complete:true,filters:28,repaired:true}}));
 await expect(page.locator('#site-openai')).toBeDisabled();
 await expect(page.locator('#iran-direct')).toBeDisabled();
 await expect(page.locator('#lock-state')).toContainText('28 WFP');
 await expect(page.locator('#lock-state')).toContainText('Filters repaired');
});
test('empty services mode never starts a whole-system connection',async({page})=>{
 await page.setViewportSize({width:980,height:740});
 await page.locator('#mode-sites').click();
 await page.locator('[data-page=dashboard]').click();
 await page.locator('#connect').click();
 await expect(page.locator('#site-panel')).toBeVisible();
 await expect(page.locator('#toast')).toContainText('سرویس');
 await expect(page.locator('#site-grid input:checked')).toHaveCount(0);
 expect(await page.evaluate(()=>document.querySelector('#workspace-content').scrollWidth<=document.querySelector('#workspace-content').clientWidth)).toBeTruthy();
});
test('dashboard direct guide and live exit use local assets and clear on disconnect',async({page})=>{
 await page.locator('#direct-help').click();await expect(page.locator('#direct-guide')).toContainText('سنجش');
 await expect(page.locator('#direct-guide .k-alert--warning .k-alert__description')).toBeVisible();
 await page.keyboard.press('Escape');await page.locator('#quick-direct').check();await expect(page.locator('#iran-direct')).toBeChecked();
 await page.evaluate(()=>window.pushState({version:'1.4.0',mode:'sites',sites:['openai','radiojavan'],profiles:[{id:'p',name:'اروپا ۰۱',protocol:'vless',server:'example.invalid'}],selectedId:'p',
  connection:{status:'connected',latency:42,rates:Array.from({length:40},(_,i)=>({download:Math.round((1+Math.sin(i*.7)*.4+Math.cos(i*1.6)*.4)*3200000),upload:Math.round((1+Math.sin(i*.42)*.7)*240000)})),download:1984360000,upload:330418000,startedAt:Date.now()-5049000,exit:{country:'NL',ip:'203.0.113.8'}}}));
 await expect(page.locator('#download-rate')).toContainText('/s');
 await expect(page.locator('#route-map')).toBeVisible();
 await expect(page.locator('#exit-country')).toHaveText('هلند');await expect(page.locator('#exit-ip')).toHaveText('203.0.113.8');
 await expect.poll(()=>page.locator('#exit-flag').evaluate(e=>e.naturalWidth)).toBeGreaterThan(0);
 await expect(page.locator('#quick-direct')).toBeDisabled();
 await page.screenshot({animations:'disabled',path:path.join(screenshots,'connected-fa.png')});
 await page.locator('#theme').click();
 await page.screenshot({animations:'disabled',path:path.join(screenshots,'connected-light-fa.png')});
 await page.evaluate(()=>window.pushState({connection:{status:'disconnected'}}));
 await expect(page.locator('#exit-row')).toBeHidden();await expect(page.locator('#exit-ip')).toHaveText('');
});
test('mandatory policy allows disconnect and update access',async({page})=>{
 await page.evaluate(()=>window.pushState({language:'en',update:{status:'available',required:true,minimum:'1.3.0',version:'1.3.1'},connection:{status:'connected'}}));
 await expect(page.locator('#connect')).toBeEnabled();
 await page.evaluate(()=>window.pushState({connection:{status:'disconnected'}}));await expect(page.locator('#connect')).toBeDisabled();
 await page.locator('#review-required').click();await expect(page.locator('#update-action')).toBeEnabled();
});

test('update center displays live transfer details and clears stale estimates',async({page})=>{
 await page.locator('[data-page=updates]').click();
 await page.evaluate(()=>window.pushState({update:{status:'downloading',progress:25,total:4096,received:1024,rate:1024,eta:3}}));
 await expect(page.locator('#transfer-bar')).toHaveJSProperty('value',25);
 await expect(page.locator('#transfer-rate')).toHaveText('1.0 KB/s');
 await expect(page.locator('#transfer-time')).toHaveText('0:03');
 await page.screenshot({animations:"disabled",path:path.join(screenshots,"update-center.png")});
 await expect(page.locator('#update-action')).toBeDisabled();
 await page.evaluate(()=>window.pushState({update:{status:'ready'}}));
 await expect(page.locator('#transfer-time')).toHaveText('—');
 await expect(page.locator('#update-action')).toBeEnabled();
});
test('Unix preview shows key store, case-sensitive executables and no Windows-only controls',async({page})=>{
 for(const [platform,backend] of [['darwin','Keychain'],['linux','Keyring']]){
  await page.evaluate(platform=>window.pushState({platform,mode:'single',singleApp:'/Applications/Example.app/Contents/MacOS/Example'}),platform);
  await page.locator('[data-page=dashboard]').click();
  await expect(page.locator('#quick-app-list bdi')).toHaveText('Example');
  await page.locator('[data-page=settings]').click();
  await expect(page.locator('#vault-state')).toHaveText(backend);
  await expect(page.locator('#unix-note')).toBeVisible();
  for(const id of ['kill-switch','open-shortcuts','update-action'])await expect(page.locator('#'+id)).toBeHidden();
  await page.locator('[data-page=apps]').click();
  await expect(page.locator('#running-apps')).toBeHidden();
 }
});
test('smart preferences, selected path and specific advice',async({page})=>{
 await page.locator('#language').click();
 await page.locator('[data-page=settings]').click();
 await page.locator('#smart').check();await page.locator('#failover').check();
 await page.evaluate(()=>window.pushState({poolSize:2,profiles:[{id:'p',name:'Route B',protocol:'vless'}],connection:{status:'connected',profileId:'p',switches:1}}));
 await expect(page.locator('#smart')).toBeDisabled();
 await page.locator('[data-page=dashboard]').click();
 await expect(page.locator('#profile-info')).toContainText('Route B');
 await page.evaluate(()=>window.pushState({connection:{status:'error',error:'healthFailed',detail:'stage=probe'}}));
 await expect(page.locator('#doctor-advice')).toContainText('system clock');
});
