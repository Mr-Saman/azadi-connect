'use strict';
const pkg=require('../package.json');
const {files,beforePack,appId,productName,copyright}=pkg.build;
const mac=process.platform==='darwin';
module.exports={
 extends:null,appId,productName,copyright,files,beforePack,asar:true,
 electronLanguages:['en-US','fa'],directories:{buildResources:'build',output:'dist-unix'},
 extraResources:[{from:'resources/unix',to:'core',filter:['sing-box','azadi-guardian','LICENSE','integrity.json']}],
 artifactName:'Azadi-Connect-${version}-'+(mac?'macOS':'Linux')+'-${arch}.${ext}',
 mac:{target:['dmg'],identity:'-',signIgnore:['/Resources/core/'],icon:'ui/assets/icon.png',category:'public.app-category.utilities',hardenedRuntime:false},
 dmg:{sign:false},
 linux:{target:['deb'],executableName:'azadi-connect',icon:'ui/assets/icon.png',category:'Network',maintainer:'Azadi Connect contributors <noreply@github.com>'},
 deb:{depends:['libgtk-3-0','libnotify4','libnss3','libxss1','libxtst6','xdg-utils','libatspi2.0-0','libsecret-1-0','libssl3','pkexec','ca-certificates']}
};
