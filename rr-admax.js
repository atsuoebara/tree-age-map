/* Runner's Rings: central advertising gate (common loader).
   Loader version: admax-20261208-01 (must match scripts/prepare-admax-pages.mjs
   and scripts/generate-journal.mjs).

   Modes (exactly one; change only via a reviewed change plus a version bump):
     OFF    - no network requests, no DOM changes.
     IFRAME - isolated trial frame served by the Worker; the Worker enforces
              its own Japan-only and expiry gates server-side.
     DIRECT - safety-conditioned direct placement of the AUTO01 switch tag
              (design audit 2026-12-03, conditions C1-C8 / M1-M9).

   DIRECT safety model: the tag loads only while the environment holds no
   sensitive data. Storage keys, cookies, Cache Storage names and IndexedDB
   contents must all match the allowlists below; any unknown entry, any
   error, or any store that cannot be enumerated stops loading (fail
   closed). The check runs before and after injection, and a watcher keeps
   checking while the page stays open; if the environment stops being
   clean, the slot is removed. DIRECT requires a valid DIRECT_START.
   DIRECT_END=0 means there is no scheduled end; set MODE to OFF to stop it.
   Japan-only cannot be enforced client-side in DIRECT mode;
   delivery relies on the provider's own targeting (accepted limitation).

   DIRECT does NOT provide the isolation of the sandboxed IFRAME mode.
   Its protection is scope limitation, not isolation. */
(() => {
  'use strict';
  const MODE = 'DIRECT';
  // Activation began at 2026-12-03 00:00 JST. DIRECT_END=0 means no time-based expiry.
  // To stop DIRECT, change MODE to OFF and publish with a bumped loader URL version.
  const DIRECT_START = 1796223600000;
  const DIRECT_END = 0;
  if (MODE === 'OFF') return;
  if (window.self !== window.top || !document.body) return;
  if (document.querySelector('.rr-admax-slot')) return;
  // Size only: the official switch tag selects the actual advertising slot.
  // iPad desktop-mode and ambiguous UA remain a real-device validation item.
  const ua = window.navigator.userAgent || '';
  const mobile = /iPhone|iPod|Android.*Mobile|Windows Phone/i.test(ua);
  const width = mobile ? 320 : 728;
  const height = mobile ? 50 : 90;
  const makeWrap = () => {
    const wrap = document.createElement('div');
    wrap.className = 'rr-admax-slot';
    wrap.style.cssText = 'box-sizing:border-box;width:' + width + 'px;max-width:100%;height:' + height + 'px;margin:24px auto;overflow:hidden';
    return wrap;
  };
  if (MODE === 'IFRAME') {
    const wrap = makeWrap();
    const frame = document.createElement('iframe');
    frame.width = String(width);
    frame.height = String(height);
    frame.style.cssText = 'display:block;border:0;width:' + width + 'px;height:' + height + 'px';
    frame.loading = 'lazy';
    frame.title = 'Advertisement';
    frame.referrerPolicy = 'origin';
    frame.setAttribute('sandbox', 'allow-scripts allow-popups allow-popups-to-escape-sandbox');
    // Unsupported provider integration: trial only, subject to browser popup restrictions.
    // Never grant allow-same-origin or top-navigation. Activation is separate.
    document.body.appendChild(wrap);
    // Do not load an undersized frame or crop a real ad.
    if (wrap.getBoundingClientRect().width < width) { wrap.remove(); return; }
    frame.src = 'https://ads.runnersrings.com/frame/auto01';
    wrap.appendChild(frame);
    return;
  }
  if (MODE !== 'DIRECT') return;
  // The top page is out of DIRECT scope: it is where visitors sign in and
  // import run data in-page. Its loader tag remains for the other modes.
  if (location.pathname === '/' || location.pathname === '/index.html') return;

  // ---- DIRECT mode ----
  const ADMAX_ID = '23c2aba925e8a3fe755be202461e9b2a';
  // Innocuous storage keys confirmed against the codebase (2026-12-03
  // inventory). Anything not listed here stops DIRECT. Public-data caches
  // (rr-public-*) hold only aggregate data that is already public.
  const ALLOWED_LOCAL_EXACT = new Set([
    'runners-rings-language',
    'runners-rings-supplemental-language',
    'RunnerRingsLayersEnabled',
    'RunnerRingsCommunityPhotosVisible',
    'RunnerRingsLastCountry',
    'RunnerRingsMapViewMode',
    'RunnerRingsImportIntroSeen',
    'RunnerRingsMapPrivacySeen',
    'rr-public-overview-v1'
  ]);
  const ALLOWED_LOCAL_PREFIX = ['rr-public-ranking-v1:', 'rr-public-today-v1:'];
  const ALLOWED_SESSION_EXACT = new Set(['runner-rings-splash-shown', 'rr-language-return-monthly']);
  // Google Analytics (G-CX6V4G2ML5) cookies: analytics identifiers only,
  // never credentials or run data.
  const ALLOWED_COOKIE_EXACT = new Set(['_ga', '_gid']);
  const ALLOWED_COOKIE_PREFIX = ['_ga_'];
  const ALLOWED_CACHE_PREFIX = 'rr-static-';
  const APP_DB = 'RunnersRingsDB';
  const APP_DB_STORES = ['importedGPX', 'cloudRunsCache'];

  const storageClean = (store, exact, prefixes) => {
    try {
      for (let i = 0; i < store.length; i++) {
        const key = store.key(i);
        if (key === null) return false;
        if (exact.has(key)) continue;
        if (prefixes.some(prefix => key.startsWith(prefix))) continue;
        return false;
      }
      return true;
    } catch { return false; }
  };
  const cookiesClean = () => {
    try {
      const raw = document.cookie;
      if (!raw) return true;
      for (const part of raw.split(';')) {
        const name = part.split('=')[0].trim();
        if (!name) continue;
        if (ALLOWED_COOKIE_EXACT.has(name)) continue;
        if (ALLOWED_COOKIE_PREFIX.some(prefix => name.startsWith(prefix))) continue;
        return false;
      }
      return true;
    } catch { return false; }
  };
  const cachesClean = async () => {
    try {
      if (typeof caches === 'undefined' || typeof caches.keys !== 'function') return false;
      const names = await caches.keys();
      return names.every(name => typeof name === 'string' && name.startsWith(ALLOWED_CACHE_PREFIX));
    } catch { return false; }
  };
  const countStore = (db, name) => new Promise(resolve => {
    try {
      const request = db.transaction(name, 'readonly').objectStore(name).count();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(-1);
    } catch { resolve(-1); }
  });
  const idbClean = async () => {
    try {
      if (typeof indexedDB === 'undefined' || typeof indexedDB.databases !== 'function') return false;
      const databases = await indexedDB.databases();
      if (!Array.isArray(databases)) return false;
      for (const info of databases) {
        if (!info || info.name !== APP_DB) return false;
      }
      if (databases.length === 0) return true;
      // The app database exists: allow only while both run-data stores
      // are empty. Opening by name cannot create it here (it exists).
      const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open(APP_DB);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      try {
        for (const store of APP_DB_STORES) {
          if (!db.objectStoreNames.contains(store)) continue;
          if ((await countStore(db, store)) !== 0) return false;
        }
        return true;
      } finally { db.close(); }
    } catch { return false; }
  };
  const environmentClean = async () => {
    if (!storageClean(localStorage, ALLOWED_LOCAL_EXACT, ALLOWED_LOCAL_PREFIX)) return false;
    if (!storageClean(sessionStorage, ALLOWED_SESSION_EXACT, [])) return false;
    if (!cookiesClean()) return false;
    if (!(await cachesClean())) return false;
    if (!(await idbClean())) return false;
    return true;
  };
  const inWindow = () => {
    const now = Date.now();
    return DIRECT_START > 0 && now >= DIRECT_START &&
      (DIRECT_END === 0 || (DIRECT_END > DIRECT_START && now < DIRECT_END));
  };
  const injectTag = wrap => {
    const div = document.createElement('div');
    div.className = 'admax-switch';
    div.setAttribute('data-admax-id', ADMAX_ID);
    div.style.display = 'inline-block';
    const push = document.createElement('script');
    push.type = 'text/javascript';
    push.textContent = '(admaxads = window.admaxads || []).push({admax_id: "' + ADMAX_ID + '",type: "switch"});';
    const lib = document.createElement('script');
    lib.type = 'text/javascript';
    lib.setAttribute('charset', 'utf-8');
    lib.src = 'https://adm.shinobi.jp/st/t.js';
    lib.async = true;
    wrap.appendChild(div);
    wrap.appendChild(push);
    wrap.appendChild(lib);
  };
  (async () => {
    try {
      if (!inWindow()) return;
      if (!(await environmentClean())) return;
      const wrap = makeWrap();
      document.body.appendChild(wrap);
      // Do not load an undersized slot or crop a real ad.
      if (wrap.getBoundingClientRect().width < width) { wrap.remove(); return; }
      injectTag(wrap);
      if (!(await environmentClean())) { wrap.remove(); return; }
      // Watcher: if sensitive data appears while this page stays open
      // (sign-in completes, a run file is imported, ...), remove the slot.
      // A 'storage' event fires in every OTHER open tab the moment another
      // tab writes (e.g. signs in there), so cross-tab changes are caught
      // almost immediately; the 3 s poll covers changes in this tab.
      // Residual risk, accepted explicitly: between another tab's write
      // and this tab's event handling there is a sub-second race, and
      // removing the slot stops the rendered creative but cannot unload
      // provider code that already ran in this page.
      let timer = 0;
      const teardown = () => {
        clearInterval(timer);
        if (typeof window.removeEventListener === 'function') window.removeEventListener('storage', recheck);
        wrap.remove();
      };
      const recheck = async () => {
        let clean = false;
        try { clean = inWindow() && (await environmentClean()); } catch { clean = false; }
        if (!clean) teardown();
      };
      timer = setInterval(recheck, 3000);
      if (typeof window.addEventListener === 'function') window.addEventListener('storage', recheck);
    } catch { /* Fail closed on any gate error. */ }
  })();
})();
