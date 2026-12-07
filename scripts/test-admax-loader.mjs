import assert from 'node:assert/strict';
import vm from 'node:vm';

// Tests for the common loader (rr-admax.js): OFF / IFRAME / DIRECT modes.
// DIRECT gate tests use stubbed storage/cookie/cache/IndexedDB fixtures;
// every non-allowlisted or unenumerable environment must fail closed.
export async function testLoader(loader) {
  const modeRe = /\bconst MODE = '(OFF|IFRAME|DIRECT)';/g;
  const startRe = /\bconst DIRECT_START = \d+;/g;
  const endRe = /\bconst DIRECT_END = \d+;/g;
  assert.equal([...loader.matchAll(modeRe)].length, 1, 'one mode constant');
  assert.equal([...loader.matchAll(startRe)].length, 1, 'one DIRECT_START');
  assert.equal([...loader.matchAll(endRe)].length, 1, 'one DIRECT_END');
  const configuredMode = loader.match(/\bconst MODE = '(OFF|IFRAME|DIRECT)';/)[1];
  const variant = (mode, start = 0, end = 0) => loader
    .replace(modeRe, "const MODE = '" + mode + "';")
    .replace(startRe, 'const DIRECT_START = ' + start + ';')
    .replace(endRe, 'const DIRECT_END = ' + end + ';');

  // OFF must not touch any global.
  vm.runInNewContext(variant('OFF'), {});
  console.log('PASS OFF loader (no globals)');

  // ---------- IFRAME mode (behavior preserved from the trial loader) ----------
  function iframeFixture(width = 320, embedded = false, ua = 'iPhone') {
    const frames = [], slots = [], urls = [];
    const body = { appendChild(node) { slots.push(node); } };
    const document = {
      body,
      querySelector(selector) { assert.equal(selector, '.rr-admax-slot'); return slots[0] || null; },
      createElement(type) {
        const node = { style: {}, attrs: {}, children: [], setAttribute(k, v) { this.attrs[k] = v; },
          appendChild(child) { this.children.push(child); },
          getBoundingClientRect() { return { width }; },
          remove() { slots.splice(slots.indexOf(this), 1); } };
        if (type === 'iframe') {
          frames.push(node);
          Object.defineProperty(node, 'src', { set(value) { urls.push(value); }, get() { return urls.at(-1); } });
        } else assert.equal(type, 'div');
        return node;
      }
    };
    const window = { self: {}, navigator: { userAgent: ua } };
    window.top = embedded ? {} : window.self;
    return { document, window, frames, slots, urls };
  }
  const runIframe = (f, code) => vm.runInNewContext(code, { document: f.document, window: f.window });
  const f = iframeFixture();
  runIframe(f, variant('IFRAME'));
  assert.equal(f.slots.length, 1);
  assert.equal(f.frames.length, 1);
  assert.equal(f.slots[0].children[0], f.frames[0]);
  assert.deepEqual(f.urls, ['https://ads.runnersrings.com/frame/auto01']);
  const frame = f.frames[0];
  assert.equal(frame.attrs.sandbox, 'allow-scripts allow-popups allow-popups-to-escape-sandbox');
  assert.equal(frame.referrerPolicy, 'origin');
  assert.equal(frame.loading, 'lazy');
  assert.equal(frame.width, '320'); assert.equal(frame.height, '50');
  runIframe(f, variant('IFRAME'));
  assert.equal(f.slots.length, 1); assert.equal(f.urls.length, 1);
  console.log('PASS IFRAME placement, isolation and duplicate guard');
  const desktop = iframeFixture(728, false, 'Windows NT 10.0');
  runIframe(desktop, variant('IFRAME'));
  assert.equal(desktop.frames[0].width, '728');
  assert.equal(desktop.frames[0].height, '90');
  const narrowPC = iframeFixture(727, false, 'Windows NT 10.0');
  runIframe(narrowPC, variant('IFRAME'));
  assert.equal(narrowPC.urls.length, 0);
  const narrow = iframeFixture(319);
  runIframe(narrow, variant('IFRAME'));
  assert.equal(narrow.slots.length, 0); assert.equal(narrow.urls.length, 0);
  const embedded = iframeFixture(320, true);
  runIframe(embedded, variant('IFRAME'));
  assert.equal(embedded.frames.length, 0); assert.equal(embedded.urls.length, 0);
  const missing = iframeFixture(); missing.document.body = null;
  runIframe(missing, variant('IFRAME'));
  assert.equal(missing.urls.length, 0);
  console.log('PASS IFRAME sizing and narrow/embedded/missing-body guards');

  // ---------- DIRECT mode ----------
  const NOW = Date.parse('2026-12-20T00:00:00+09:00');
  const START = Date.parse('2026-12-03T00:00:00+09:00');
  const END = Date.parse('2027-01-03T00:00:00+09:00');
  const flush = async () => { for (let i = 0; i < 30; i++) await new Promise(r => setImmediate(r)); };
  const storageStub = (entries = {}) => {
    const map = new Map(Object.entries(entries));
    return {
      get length() { return map.size; },
      key(i) { return [...map.keys()][i] ?? null; },
      setItem(k, v) { map.set(k, String(v)); },
      removeItem(k) { map.delete(k); },
      _map: map
    };
  };
  const idbStub = ({ databases = [], counts = null } = {}) => {
    if (databases === null) return {}; // indexedDB.databases unavailable
    return {
      databases: async () => databases,
      open() {
        const db = {
          objectStoreNames: { contains: n => counts !== null && Object.hasOwn(counts, n) },
          transaction: name => ({ objectStore: () => ({ count: () => {
            const req = {};
            queueMicrotask(() => { req.result = counts[name]; req.onsuccess && req.onsuccess(); });
            return req;
          } }) }),
          close() {}
        };
        const req = {};
        queueMicrotask(() => { req.result = db; req.onsuccess && req.onsuccess(); });
        return req;
      }
    };
  };
  function directFixture({ now = NOW, width = 320, ua = 'iPhone', pathname = '/today.html',
    local = { 'runners-rings-language': 'ja', 'RunnerRingsMapViewMode': 'rings', 'RunnerRingsImportIntroSeen': '1', 'RunnerRingsMapPrivacySeen': '1' },
    session = { 'runner-rings-splash-shown': '1', 'rr-language-return-monthly': '{}' },
    cookie = '_ga=GA1.1.1; _ga_CX6V4G2ML5=GS1.1.1',
    cachesList = ['rr-static-2026.12.07.03'],
    idb = idbStub() } = {}) {
    const slots = [], scripts = [], timers = [], listeners = {};
    const body = { appendChild(node) { slots.push(node); } };
    const document = {
      body, cookie,
      querySelector(selector) { assert.equal(selector, '.rr-admax-slot'); return slots[0] || null; },
      createElement(type) {
        const node = { style: {}, attrs: {}, children: [], className: '', textContent: '',
          setAttribute(k, v) { this.attrs[k] = v; },
          appendChild(child) { this.children.push(child); },
          getBoundingClientRect() { return { width }; },
          remove() { const i = slots.indexOf(this); if (i >= 0) slots.splice(i, 1); } };
        if (type === 'script') scripts.push(node);
        else assert.equal(type, 'div');
        return node;
      }
    };
    const window = { self: {}, navigator: { userAgent: ua },
      addEventListener(type, fn) { listeners[type] = fn; },
      removeEventListener(type) { delete listeners[type]; } };
    window.top = window.self;
    const sandbox = { document, window, location: { pathname },
      localStorage: storageStub(local), sessionStorage: storageStub(session),
      caches: cachesList === null ? undefined : { keys: async () => cachesList },
      indexedDB: idb,
      setInterval: fn => { timers.push(fn); return timers.length; },
      clearInterval: () => {},
      Date: { now: () => now } };
    return { sandbox, slots, scripts, timers, listeners, localMap: sandbox.localStorage._map };
  }
  const runDirect = async (fx, code) => { vm.runInNewContext(code, fx.sandbox); await flush(); };
  const directCode = variant('DIRECT', START, END);

  const clean = directFixture();
  await runDirect(clean, directCode);
  assert.equal(clean.slots.length, 1, 'clean environment loads the slot');
  const kids = clean.slots[0].children;
  assert.equal(kids.length, 3, 'switch div + push script + library script');
  assert.equal(kids[0].className, 'admax-switch');
  assert.equal(kids[0].attrs['data-admax-id'], '23c2aba925e8a3fe755be202461e9b2a');
  assert.match(kids[1].textContent, /admax_id: "23c2aba925e8a3fe755be202461e9b2a",type: "switch"/);
  assert.equal(kids[2].src, 'https://adm.shinobi.jp/st/t.js');
  assert.equal(kids[2].attrs.charset, 'utf-8');
  assert.equal(kids[2].async, true);
  assert.equal(clean.timers.length, 1, 'watcher started');
  console.log('PASS DIRECT clean environment injects the issued switch tag');

  const manuallyOff = directFixture();
  await runDirect(manuallyOff, variant('OFF', START, 0));
  assert.equal(manuallyOff.slots.length, 0, 'MODE=OFF adds no ad slot');
  assert.equal(manuallyOff.scripts.length, 0, 'MODE=OFF creates no external ad script');
  console.log('PASS DIRECT manual shutdown with MODE=OFF');

  const blocked = async (label, fx, code = directCode) => {
    await runDirect(fx, code);
    assert.equal(fx.slots.length, 0, label);
    console.log('PASS DIRECT blocked: ' + label);
  };
  await blocked('unknown localStorage key', directFixture({ local: { mystery: '1' } }));
  await blocked('Supabase auth token', directFixture({ local: { 'sb-fhwvntpzwyenendhcgbw-auth-token': 'x' } }));
  await blocked('user-scoped key', directFixture({ local: { 'rr-p0-dismiss:123': '1' } }));
  await blocked('COROS import result in sessionStorage', directFixture({ session: { RunnerRingsPendingCorosResult: 'x' } }));
  await blocked('unknown cookie', directFixture({ cookie: 'session=abc' }));
  await blocked('unknown cache', directFixture({ cachesList: ['someone-elses-cache'] }));
  await blocked('Cache Storage API unavailable', directFixture({ cachesList: null }));
  await blocked('IndexedDB enumeration unavailable', directFixture({ idb: idbStub({ databases: null }) }));
  await blocked('unknown IndexedDB database', directFixture({ idb: idbStub({ databases: [{ name: 'OtherDB' }] }) }));
  await blocked('app DB with stored runs', directFixture({ idb: idbStub({ databases: [{ name: 'RunnersRingsDB' }], counts: { importedGPX: 1, cloudRunsCache: 0 } }) }));
  await blocked('window unset', directFixture(), variant('DIRECT', 0, 0));
  await blocked('window expired', directFixture(), variant('DIRECT', START, NOW));
  await blocked('undersized slot', directFixture({ width: 319 }));

  const emptyDb = directFixture({ idb: idbStub({ databases: [{ name: 'RunnersRingsDB' }], counts: { importedGPX: 0, cloudRunsCache: 0 } }) });
  await runDirect(emptyDb, directCode);
  assert.equal(emptyDb.slots.length, 1, 'app DB present but empty still loads');
  console.log('PASS DIRECT app DB present-but-empty loads');

  const watched = directFixture();
  await runDirect(watched, directCode);
  assert.equal(watched.slots.length, 1);
  watched.localMap.set('sb-fhwvntpzwyenendhcgbw-auth-token', 'x');
  await watched.timers[0]();
  await flush();
  assert.equal(watched.slots.length, 0, 'watcher removes the slot when data appears');
  console.log('PASS DIRECT watcher removes the slot on state change');

  const dup = directFixture();
  await runDirect(dup, directCode);
  await runDirect(dup, directCode);
  assert.equal(dup.slots.length, 1, 'duplicate guard');
  console.log('PASS DIRECT duplicate guard');

  await blocked('top page (/)', directFixture({ pathname: '/' }));
  await blocked('top page (/index.html)', directFixture({ pathname: '/index.html' }));
  console.log('PASS DIRECT top page excluded');

  const crossTab = directFixture();
  await runDirect(crossTab, directCode);
  assert.equal(crossTab.slots.length, 1);
  assert.equal(typeof crossTab.listeners.storage, 'function', 'storage listener registered');
  crossTab.localMap.set('sb-fhwvntpzwyenendhcgbw-auth-token', 'x');
  await crossTab.listeners.storage();
  await flush();
  assert.equal(crossTab.slots.length, 0, 'storage event removes the slot (cross-tab sign-in)');
  console.log('PASS DIRECT storage event removes the slot on cross-tab change');

  // ---------- Shipped configuration ----------
  // Activation build: MODE=DIRECT with no scheduled end. Test well beyond
  // the former Jan 3 deadline so a stale expiry cannot pass unnoticed.
  const shipped = directFixture();
  await runDirect(shipped, loader);
  assert.equal(configuredMode, 'DIRECT', 'activation build ships DIRECT');
  assert.equal(shipped.slots.length, 1, 'shipped loader loads in a clean environment');
  assert.ok(loader.includes('const DIRECT_START = 1796223600000;') && loader.includes('const DIRECT_END = 0;'),
    'shipped DIRECT configuration has a valid start and no scheduled end');
  const longAfterFormerEnd = directFixture({ now: Date.parse('2027-06-20T00:00:00+09:00') });
  await runDirect(longAfterFormerEnd, loader);
  assert.equal(longAfterFormerEnd.slots.length, 1, 'shipped loader remains active well beyond the former deadline');
  console.log('PASS actual configured loader (MODE=' + configuredMode + ', no scheduled end)');
}
