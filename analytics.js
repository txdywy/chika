/* Load only the public site analytics, without including query strings or hashes. */
(() => {
  'use strict';

  const providers = new Set((document.currentScript?.dataset.providers || '').split(','));
  if (navigator.globalPrivacyControl || navigator.doNotTrack === '1' || window.doNotTrack === '1') return;

  function append(src) {
    const script = document.createElement('script');
    script.async = true;
    script.src = src;
    script.referrerPolicy = 'strict-origin';
    document.head.appendChild(script);
  }

  function start() {
    if (providers.has('google')) {
      const id = 'G-DY71VXW75G';
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag('js', new Date());
      window.gtag('config', id, { page_location: location.origin + location.pathname });
      append('https://www.googletagmanager.com/gtag/js?id=' + id);
    }
    if (providers.has('baidu')) {
      window._hmt = window._hmt || [];
      window._hmt.push(['_setAutoPageview', false]);
      window._hmt.push(['_trackPageview', location.pathname]);
      append('https://hm.baidu.com/hm.js?e4927ea587a9254102d99bda8c375608');
    }
  }

  function afterLoad() {
    if ('requestIdleCallback' in window) window.requestIdleCallback(start, { timeout: 2000 });
    else window.setTimeout(start, 0);
  }
  if (document.readyState === 'complete') afterLoad();
  else window.addEventListener('load', afterLoad, { once: true });
})();
