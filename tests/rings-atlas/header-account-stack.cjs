#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const html=fs.readFileSync(path.resolve(__dirname,'../../index.html'),'utf8');
const js=fs.readFileSync(path.resolve(__dirname,'../../header-account-placement.js'),'utf8');
for(const id of ['rrHeaderTopRow','rrHeaderAccount','accountProfileArea','accountProfile',
                 'accountDisplayName','accountSettingsButton','rrMapRecordSummary']) {
  assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id+' must remain unique');
}
const h=html.indexOf('<header>'), row=html.indexOf('id="rrHeaderTopRow"');
const title=html.indexOf('<span class="rrBrandEnglish">Runner\'s Rings</span>');
const slot=html.indexOf('id="rrHeaderAccount"'), end=html.indexOf('</header>');
assert(h<row && row<title && title<slot && slot<end,'account slot must be to the right of title');
assert.match(html, /#rrHeaderAccount #accountProfileArea\s*\{[^}]*flex-direction:column/);
assert.match(html, /#rrHeaderAccount #accountSettingsButton\s*\{[^}]*min-height:40px/);
assert.match(html, /header\.rrHasAccount #languageSwitch\s*\{[^}]*position:static/);
assert.match(js, /slot\.appendChild\(profile\)/);
assert.match(js, /getComputedStyle\(root\)\.display\s*!==\s*'none'/);
assert.match(js, /getComputedStyle\(auth\)\.display\s*===\s*'none'/);
assert.match(js, /slot\.hidden\s*=\s*!signedIn/);
assert.match(js, /actions\.id = 'rrHeaderAccountActions'/);
assert.match(js, /actions\.appendChild\(settingsButton\)/);
assert.match(js, /actions\.appendChild\(shareButton\)/);
assert.match(js, /justify-content:flex-end;gap:5px;max-width:100%/);
assert(html.includes('#rrHeaderAccount #rrHeaderAccountActions { flex-wrap:nowrap; }'));
const narrowStart=html.indexOf('@media(max-width:360px) {');
const narrowEnd=html.indexOf('\n}',narrowStart);
const narrowCss=html.slice(narrowStart,narrowEnd+2);
assert(narrowCss.includes('#rrHeaderAccount #accountProfileArea { width:100%; }'));
assert(narrowCss.includes('#rrHeaderAccount #rrHeaderAccountActions { flex-wrap:wrap; justify-content:flex-end; }'));
assert.match(js, /shareButton\.style\.cssText = '[^']*min-height:40px/);
assert.doesNotMatch(js, /tagline\.insertAdjacentElement|rrHeaderShareSlot/);
assert.match(html, /@media\(min-width:361px\) and \(max-width:420px\)\s*\{[^}]*#rrHeaderAccount \{ flex:0 0 54%; max-width:54%; \}/);
assert.match(html, /#rrHeaderAccount #accountProfileArea \{ width:100%; \}/);
assert.match(js, /shareButton\.addEventListener\('click', async/);
assert.match(js, /new MutationObserver\(sync\)/);
assert.match(js, /window\.addEventListener\('pageshow', sync\)/);
assert.doesNotMatch(js, /fetch\s*\(|localStorage|sessionStorage|indexedDB|cloneNode/);
assert(html.indexOf('id="rrMapRecordSummary"')<html.indexOf('id="map"'));
console.log('PASS: title-right single account stack, login visibility, language control, map summary preserved');
