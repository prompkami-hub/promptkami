'use strict';
// Preserve addresses from previous product launches and email receipts.
(() => {
 function legacyLink(){
  const q=new URLSearchParams(location.search), hash=location.hash;
  if(q.has('code') || q.has('email') || /^#(?:top|drop(?:-[\w-]+)?|pack-[\w-]+|premium-\d+|available-drop|pricing|faq|downloads)(?:\?|$)/.test(hash)){
   location.replace('/legacy.html'+location.search+(hash||'#downloads'));
   return true
  }
  return false
 }
 window.promptKamiLegacy=legacyLink();
 window.addEventListener('hashchange',legacyLink);
})();
