import { readFile, writeFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
// Must match the loader version declared in rr-admax.js. A mode switch
// (OFF/IFRAME/DIRECT) always bumps this version so the change is not
// delayed by HTTP caching of the loader file (audit condition M6).
const LOADER_VERSION = 'admax-20261203-01';
const tag = '<script defer src="/rr-admax.js?v=' + LOADER_VERSION + '"></script>';
const legacyTag = '<script defer src="/rr-admax.js"></script>';
// DIRECT scope (design audit 2026-12-03, M5): public content pages and
// generated Journal articles. Excluded: pages that can create or hold
// sensitive data in-page (gps-art: own auth + route creation), the
// English pages (provider delivery is Japan-focused), administration,
// review, auth callbacks, verification/experiment pages and the offline
// fallback. The loader's environment gate is a second layer, not a
// substitute for this list.
const roots = ['index.html','about-runners-rings.html','contact.html','developer-message.html','faq.html','how-to.html','journal.html','my-today.html','partners.html','privacy.html','ranking.html','region-rings.html','ring-tools.html','rings-atlas.html','rings-people.html','sample.html','team.html','terms.html','territory.html','timelapse.html','today.html','tree.html',...Array.from({length:12},(_,i)=>'journal-'+String(i+1).padStart(3,'0')+'.html')];
const files = [...roots];
for (const entry of await readdir('journal/articles',{withFileTypes:true})) {
  if (entry.isDirectory()) files.push(join('journal/articles',entry.name,'index.html'));
}
const excluded = ['gps-art.html','en/index.html','en/start.html','admax-verify-auto01.html','admax-exp1.html','journal-admin.html','journal-review.html','garmin-return.html','offline.html'];
const count = (text, needle) => text.split(needle).length - 1;
const apply = process.argv.includes('--apply');
for (const file of files) {
  const old = await readFile(file,'utf8');
  if ((old.match(/<\/body\s*>/gi)||[]).length!==1) throw new Error('Unexpected markup: '+file);
  // Any other reference form (variant tag, stray mention) is a hard error:
  // exact-string counting alone once let a stale tag slip through.
  if (count(old,'rr-admax.js') !== count(old,tag) + count(old,legacyTag)) throw new Error('Unexpected rr-admax.js reference: '+file);
  const total = count(old,tag) + count(old,legacyTag);
  if (total > 1) throw new Error('Duplicate loader tags: '+file);
  if (count(old,legacyTag) === 1) {
    if (!apply) throw new Error('Stale unversioned loader tag: '+file);
    await writeFile(file,old.replace(legacyTag,tag),'utf8');
  } else if (total === 0) {
    if (!apply) throw new Error('Missing loader tag: '+file);
    await writeFile(file,old.replace(/<\/body\s*>/i,tag+'\n$&'),'utf8');
  }
}
for (const file of excluded) {
  const old = await readFile(file,'utf8');
  if (count(old,'rr-admax.js') !== count(old,tag) + count(old,legacyTag)) throw new Error('Unexpected rr-admax.js reference: '+file);
  if (count(old,tag) + count(old,legacyTag) === 0) continue;
  if (!apply) throw new Error('Loader tag on excluded page: '+file);
  await writeFile(file,old.replace(tag+'\n','').replace(tag,'').replace(legacyTag+'\n','').replace(legacyTag,''),'utf8');
}
console.log((apply?'Applied':'Checked')+' common loader scope: '+files.length+' pages included, '+excluded.length+' pages excluded');
