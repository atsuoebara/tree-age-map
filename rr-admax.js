/* Runner's Rings: central advertising gate. No network requests while disabled. */
(()=>{
  'use strict';
  const enabled = true; // approved trial; Worker independently enforces Japan-only and expiry
  if (!enabled || window.self !== window.top || !document.body) return;
  if (document.querySelector('.rr-admax-slot')) return;
  // Size only: the official switch tag selects the actual advertising slot.
  // iPad desktop-mode and ambiguous UA remain a real-device validation item.
  const ua = window.navigator.userAgent || '';
  const mobile = /iPhone|iPod|Android.*Mobile|Windows Phone/i.test(ua);
  const width = mobile ? 320 : 728;
  const height = mobile ? 50 : 90;
  const wrap = document.createElement('div');
  wrap.className = 'rr-admax-slot';
  wrap.style.cssText = 'box-sizing:border-box;width:'+width+'px;max-width:100%;height:'+height+'px;margin:24px auto;overflow:hidden';
  const frame = document.createElement('iframe');
  frame.width = String(width);
  frame.height = String(height);
  frame.style.cssText = 'display:block;border:0;width:'+width+'px;height:'+height+'px';
  frame.loading = 'lazy';
  frame.title = 'Advertisement';
  frame.referrerPolicy = 'origin';
  frame.setAttribute('sandbox','allow-scripts allow-popups allow-popups-to-escape-sandbox');
  // Unsupported provider integration: trial only, subject to browser popup restrictions.
  // Never grant allow-same-origin or top-navigation. Activation is separate.
  document.body.appendChild(wrap);
  // Do not load an undersized frame or crop a real ad.
  if (wrap.getBoundingClientRect().width < width) { wrap.remove(); return; }
  frame.src = 'https://ads.runnersrings.com/frame/auto01';
  wrap.appendChild(frame);
})();
