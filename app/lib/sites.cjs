'use strict';
const {AppError}=require('./errors.cjs');

// Match dedicated domains and their subdomains. Avoid blanket rules for
// google.com, googleapis.com, Azure, Cloudflare and other shared providers.
const services={
  openai:['openai.com','openai.org','chatgpt.com','chat.com','oaistatic.com','oaistatsig.com',
    'oaiusercontent.com','sora.com','searchgpt.com','chatgpt.livekit.cloud','openai.com.cdn.cloudflare.net',
    'openaiapi-site.azureedge.net','openaiassets.blob.core.windows.net','openaicom.imgix.net',
    'openaicomproductionae4b.blob.core.windows.net','production-openaicom-storage.azureedge.net'],
  claude:['claude.ai','anthropic.com','claude.com','claude.app','claude.dev','claude.site','claude.new',
    'clau.de','anthropic.team','claudeusercontent.com','claudemcpcontent.com','claudemcpclient.com',
    'claudepages.dev','antspace.dev','ant.dev','servd-anthropic-website.b-cdn.net'],
  spotify:['spotify.com','spotifycdn.com','spotifycdn.net','scdn.co','pscdn.co','spoti.fi','spotify.link',
    'spotifycodes.com','byspotify.com','spotify.com.edgesuite.net','spotify.map.fastly.net','spotify.map.fastlylb.net',
    'audio-ak-spotify-com.akamaized.net','audio4-ak-spotify-com.akamaized.net','heads-ak-spotify-com.akamaized.net','heads4-ak-spotify-com.akamaized.net'],
  youtube:['youtube.com','youtu.be','youtube-nocookie.com','googlevideo.com','ytimg.com','yt.be',
    'youtube.googleapis.com','youtubei.googleapis.com','youtubeeducation.com','youtubekids.com',
    'youtubeembeddedplayer.googleapis.com','youtube-ui.l.google.com','yt3.ggpht.com','yt4.ggpht.com','youtube',
    'youtube.co.uk','youtube.de','youtube.fr','youtube.ca','youtube.co.in','youtube.com.tr'],
  telegram:['telegram.org','telegram.me','telegram.dog','telegram.space','t.me','tdesktop.com','telegra.ph',
    'telegram-cdn.org','cdn-telegram.org','telesco.pe','tg.dev','tx.me','graph.org','stel.com'],
  gemini:['gemini.google.com','gemini.google','gemini.gstatic.com','bard.google.com','aistudio.google.com',
    'ai.google.dev','ai.studio','makersuite.google.com','generativelanguage.googleapis.com',
    'geminiweb-pa.clients.google.com','geminiweb-pa.clients6.google.com','robinfrontend-pa.googleapis.com',
    'alkalimakersuite-pa.clients6.google.com','alkalimakersuite-pa.clients.google.com','geller-pa.googleapis.com'],
  radiojavan:['radiojavan.com','rj.app','rjassets.com']
};
const telegramNetworks=['91.105.192.0/23','91.108.4.0/22','91.108.8.0/21','91.108.16.0/21','91.108.56.0/22',
  '95.161.64.0/20','149.154.160.0/20','185.76.151.0/24','2001:67c:4e8::/48','2001:b28:f23c::/47',
  '2001:b28:f23f::/48','2a0a:f280::/32'];

function validateSites(ids){
  if(!Array.isArray(ids)||ids.length>Object.keys(services).length||new Set(ids).size!==ids.length||
      !ids.every(id=>typeof id==='string'&&Object.hasOwn(services,id)))throw new AppError('selectSites');
}
function siteRules(ids){
  validateSites(ids);
  if(!ids.length)throw new AppError('selectSites');
  const domains=ids.flatMap(id=>services[id]);
  const rules=[];
  if(ids.includes('telegram'))rules.push({ip_cidr:[...telegramNetworks],action:'route',outbound:'vpn'});
  rules.push({action:'sniff',sniffer:['http','tls','quic'],timeout:'300ms'},
    {domain_suffix:domains,action:'route',outbound:'vpn'});
  return {domains,rules};
}
module.exports={validateSites,siteRules};
