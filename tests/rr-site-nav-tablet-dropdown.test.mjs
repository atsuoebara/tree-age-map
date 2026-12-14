import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('tablet menu dropdown opens to the right of its trigger',()=>{
 const nav=readFileSync(new URL('../rr-site-nav.js',import.meta.url),'utf8');
 assert.match(nav,/@media\(min-width:621px\) and \(max-width:960px\)\{#rrGlobalNavigation \.rrNavDropdown\{left:0;right:auto\}\}/);
});
