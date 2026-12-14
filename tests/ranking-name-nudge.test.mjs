import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const html=readFileSync(new URL('../ranking.html',import.meta.url),'utf8');
const gateStart=html.indexOf('function rankingNameNudgeRequired(');
const gateEnd=html.indexOf('\nfunction renderRankingNameNudge',gateStart);
assert(gateStart>=0&&gateEnd>gateStart,'ranking name visibility gate must exist');
const gateSource=html.slice(gateStart,gateEnd);
function required(user,settings){
 const context={user,settings,result:null};
 runInNewContext(gateSource+'\nresult=rankingNameNudgeRequired(user,settings)',context);
 return context.result;
}

test('nudge is above the ranking tables and has the approved Japanese and English copy',()=>{
 const nudgeAt=html.indexOf('id="rankingNameNudge"');
 const firstTableAt=html.indexOf('<section id="distance"');
 assert(nudgeAt>=0&&nudgeAt<firstTableAt);
 assert.match(html,/id="rankingNameNudge"[^>]*hidden/);
 assert.match(html,/名前を設定すると、ランキングにあなたの名前が表示されます/);
 assert.match(html,/Set a name to appear by name in the rankings/);
});

test('nudge is limited to signed-in users missing a public name or with name display off',()=>{
 assert.equal(required(null,null),false);
 assert.equal(required({id:'user'},null),true);
 assert.equal(required({id:'user'},{ranking_display_name:'',show_ranking_name:true}),true);
 assert.equal(required({id:'user'},{ranking_display_name:'   ',show_ranking_name:true}),true);
 assert.equal(required({id:'user'},{ranking_display_name:'Runner',show_ranking_name:false}),true);
 assert.equal(required({id:'user'},{ranking_display_name:'Runner',show_ranking_name:true}),false);
});

test('click sends an anonymous event and scrolls to and focuses the public name field',()=>{
 const clickAt=html.indexOf("$('rankingNameNudge').addEventListener('click'");
 const initAt=html.indexOf('async function init()',clickAt);
 assert(clickAt>=0&&initAt>clickAt);
 const click=html.slice(clickAt,initAt);
 assert.match(click,/gtag\('event','ranking_name_nudge_click'\)/);
 assert.match(click,/scrollIntoView\(\{behavior:'smooth',block:'center'\}\)/);
 assert.match(click,/input\.focus\(\{preventScroll:true\}\)/);
 assert.doesNotMatch(click,/user\.id|email|ranking_display_name/);
});

test('saving settings keeps the existing event and reevaluates the nudge',()=>{
 assert.match(html,/ranking_settings_saved/);
 assert.match(html,/renderRankingNameNudge\(\{ranking_display_name:name,show_ranking_name:/);
});
