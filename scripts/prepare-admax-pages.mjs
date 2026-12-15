import { readFile, writeFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
// Must match the loader version declared in rr-admax.js. A mode switch
// (OFF/IFRAME/DIRECT) always bumps this version so the change is not
// delayed by HTTP caching of the loader file (audit condition M6).
const LOADER_VERSION = 'admax-20261214-01';
const tag = '<script defer src="/rr-admax.js?v=' + LOADER_VERSION + '"></script>';
const legacyTag = '<script defer src="/rr-admax.js"></script>';
const versionedRe = /<script defer src="\/rr-admax\.js\?v=[^"]*"><\/script>/g;
// DIRECT scope (design audit 2026-12-03, M5): public content pages and
// generated Journal articles. Excluded: pages that can create or hold
// sensitive data in-page (gps-art: own auth + route creation; rings-umbrella-sky: login-gated location-sharing data), the
// English pages (provider delivery is Japan-focused), administration,
// review, auth callbacks, verification/experiment pages and the offline
// fallback. The loader's environment gate is a second layer, not a
// substitute for this list. The top page keeps its tag but is excluded
// from DIRECT inside the loader itself (sign-in and imports happen there).
const roots = ['index.html','about-runners-rings.html','contact.html','developer-message.html','faq.html','how-to.html','journal.html','my-today.html','partners.html','privacy.html','ranking.html','region-rings.html','ring-tools.html','rings-atlas.html','rings-people.html','sample.html','team.html','terms.html','territory.html','timelapse.html','today.html','tree.html',...Array.from({length:12},(_,i)=>'journal-'+String(i+1).padStart(3,'0')+'.html')];
const files = [...roots];
for (const entry of await readdir('journal/articles',{withFileTypes:true})) {
  if (entry.isDirectory()) files.push(join('journal/articles',entry.name,'index.html'));
}
const excluded = ['gps-art.html','en/index.html','en/start.html','admax-verify-auto01.html','admax-exp1.html','journal-admin.html','journal-review.html','garmin-return.html','rings-umbrella-sky.html','offline.html'];
const count = (text, needle) => text.split(needle).length - 1;
const versionedCount = text => (text.match(versionedRe) || []).length;
const staleCount = text => versionedCount(text) - count(text, tag);
// Any reference that is not the current tag, a stale versioned tag or the
// legacy unversioned tag is a hard error: exact-string counting alone
// once let a stale tag slip through.
const assertKnownForms = (text, file) => {
  if (count(text, 'rr-admax.js') !== count(text, tag) + count(text, legacyTag) + staleCount(text)) {
    throw new Error('Unexpected rr-admax.js reference: ' + file);
  }
};
const apply = process.argv.includes('--apply');
for (const file of files) {
  const old = await readFile(file,'utf8');
  if ((old.match(/<\/body\s*>/gi)||[]).length!==1) throw new Error('Unexpected markup: '+file);
  assertKnownForms(old, file);
  const total = count(old,tag) + count(old,legacyTag) + staleCount(old);
  if (total > 1) throw new Error('Duplicate loader tags: '+file);
  if (count(old,legacyTag) === 1 || staleCount(old) === 1) {
    if (!apply) throw new Error('Stale loader tag: '+file);
    await writeFile(file,old.replace(legacyTag,tag).replace(versionedRe,m => m === tag ? m : tag),'utf8');
  } else if (total === 0) {
    if (!apply) throw new Error('Missing loader tag: '+file);
    await writeFile(file,old.replace(/<\/body\s*>/i,tag+'\n$&'),'utf8');
  }
}
for (const file of excluded) {
  const old = await readFile(file,'utf8');
  assertKnownForms(old, file);
  if (count(old,tag) + count(old,legacyTag) + staleCount(old) === 0) continue;
  if (!apply) throw new Error('Loader tag on excluded page: '+file);
  await writeFile(file,old.replace(tag+'\n','').replace(legacyTag+'\n','').replace(versionedRe,'').replace(tag,'').replace(legacyTag,''),'utf8');
}
console.log((apply?'Applied':'Checked')+' common loader scope: '+files.length+' pages included, '+excluded.length+' pages excluded');
