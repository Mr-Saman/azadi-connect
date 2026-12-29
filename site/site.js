const root=document.documentElement;
const language=document.querySelector('#language');
for(const el of document.querySelectorAll('[data-en]')) el.dataset.fa=el.textContent;
language.onclick=()=>{
  const english=root.lang==='fa';
  root.lang=english?'en':'fa';
  document.querySelector('#phone').src=english?'english-dark.png':'persian-dark.png';
  root.dir=english?'ltr':'rtl';
  language.textContent=english?'فا':'EN';
  document.querySelector('#screen').src=english?'desktop-en.png':'desktop.png';
  for(const el of document.querySelectorAll('[data-en]'))el.textContent=el.dataset[root.lang];
};
const repo='Mr-Saman/azadi-connect';
async function latest(){
  const response=await fetch('https://api.github.com/repos/'+repo+'/releases/latest',{signal:AbortSignal.timeout(6000)});
  if(!response.ok)return;
  const {tag_name:tag,assets,draft,prerelease}=await response.json();
  if(draft||prerelease||!/^v\d+\.\d+\.\d+$/.test(tag))return;
  const prefix='https://github.com/'+repo+'/releases/download/'+tag+'/';
  const valid=name=>assets.some(a=>a.name===name&&a.browser_download_url===prefix+name&&a.size>0);
  if(!valid('SHA256SUMS.txt'))return;
  document.querySelector('.sums').href=prefix+'SHA256SUMS.txt';
  for(const [selector,suffix] of [['.win','Windows-x64-Setup.exe'],['#apk','Android.apk']]){
    const name='Azadi-Connect-'+tag.slice(1)+'-'+suffix;
    if(!valid(name))continue;
    for(const link of document.querySelectorAll(selector))link.href=prefix+name;
    if(selector==='.win')document.querySelector('#version').textContent=tag;
    else {
      const note=document.querySelector('#android p');
      note.dataset.fa='اندروید ۸ به بالا، برای arm64 و x86_64. پیش از نصب، هش فایل را با مقدار رسمی مقایسه کن.';
      note.dataset.en='Android 8+ · arm64 and x86_64. Check the release checksum before installation.';
      note.textContent=note.dataset[root.lang];
      const label=document.querySelector('#apk span');
      label.dataset.fa='دانلود مستقیم '+tag;
      label.dataset.en='Download '+tag;
      label.textContent=label.dataset[root.lang];
    }
  }
}
latest().catch(()=>{}); // Static links still work when the releases API is unavailable.
const desktop=document.querySelector('#windows-preview');
const android=document.querySelector('#android-preview');
for(const button of [desktop,android])button.onclick=()=>{
  desktop.setAttribute('aria-pressed',String(button===desktop));
  android.setAttribute('aria-pressed',String(button===android));
  document.querySelector('#phones').hidden=button!==android;
  document.querySelector('#screen').hidden=button!==desktop;
};
