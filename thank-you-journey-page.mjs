import {ROUTE,START_DATE,CYCLE_M,progress,milestoneProgress,localDate,fetchDistance} from './thank-you-journey-core.mjs?v=2026122806';
import {geographyProgress} from './thank-you-journey-geography.mjs?v=2026122807';
import {mapJourney,drawJourneyMap,clearJourneyMap} from './thank-you-journey-map.mjs?v=2026122808';
import {journeyCards,cardText,drawCard,clearCard} from './thank-you-journey-cards.mjs?v=2026122809';
const $=id=>document.getElementById(id);
const sb=window.supabase?.createClient('https://fhwvntpzwyenendhcgbw.supabase.co','sb_publishable_8ZhwV5lVHGbud8v6AS3YBQ_C78JbXyM',{auth:{persistSession:true,autoRefreshToken:true}});
function read(k){try{return localStorage.getItem(k)}catch{return null}}
function write(k,v){try{localStorage.setItem(k,v);return localStorage.getItem(k)===v}catch{return false}}
let en=read('runners-rings-language')==='en',owner=null,start=null,result=null,generation=0,state='loading',storageIssue=false,busy=false,editing=false;
let selectedCard=null;
const tr=(ja,eng)=>en?eng:ja;
const name=p=>p.flag+' '+(en?p.en:p.ja)+' · '+(en?p.cityEn:p.cityJa);
const fmt=km=>new Intl.NumberFormat(en?'en':'ja',{minimumFractionDigits:1,maximumFractionDigits:1}).format(km)+' km';
const key=()=> 'rr-thank-you-journey-v1:'+owner;
const validStart=x=>ROUTE.some(p=>p.code===x);
function clearSensitive(){
 owner=null;start=null;result=null;busy=false;storageIssue=false;editing=false;$('journey').hidden=true;$('choose').hidden=true;
 for(const id of ['distance','total','wholeLabel','current','next','leg','missing','thanksTitle','thanksMessage'])$(id).textContent='';
 selectedCard=null;
 if($('cardPanel')){
  $('cardPanel').hidden=true;clearCard($('cardCanvas'));$('cardSelect').replaceChildren();$('cardContent').hidden=true;$('cardSave').disabled=true;
  for(const id of ['cardTitle','cardCount','cardEmpty','cardLabel','cardSummary','cardSave','cardNotice','cardFeedback'])$(id).textContent='';
 }
 if($('journeyMapPanel')){
  $('journeyMapPanel').hidden=true;clearJourneyMap($('journeyMap'));
  for(const id of ['journeyMapTitle','journeyMapLegend','journeyMapLocation','journeyMapNotice','journeyMapFallback'])$(id).textContent='';
 }
 if($('milestonePanel')){
  $('milestonePanel').hidden=true;
  for(const id of ['milestoneTitle','milestoneNext','milestoneRemaining','milestoneLast','milestoneCounts'])$(id).textContent='';
  $('milestoneProgress').value=0;
 }
 if($('geoPanel')){
  $('geoPanel').hidden=true;
  for(const id of ['geoTitle','geoNext','geoRemaining','geoDetail','geoLast','geoListTitle','geoNotice'])$(id).textContent='';
  $('geoList').replaceChildren();$('geoDetails').open=false;
 }
 $('stops').replaceChildren();$('start').replaceChildren();$('wholeProgress').value=0;$('legProgress').value=0;$('thanks').hidden=true;
}
function labels(){
 document.documentElement.lang=en?'en':'ja';document.title=tr("Rings Journey（お礼の旅巡り） | Runner's Rings","Rings Journey | Runner's Rings");$('language').textContent=en?'日本語':'EN';
 const entries={heading:['Rings Journey','Rings Journey'],journeySubtitle:['お礼の旅巡り','Thank You Journey'],lead:['走った距離が、ありがとうに変わる。','Every kilometre carries a thank you.'],chooseTitle:['出発国・地域を選ぶ','Choose your starting country or territory'],chooseHelp:['居住国を自分で選んでください。対象外の場合は12の国・地域から選べます。選択はこの端末・アカウント専用で、他の端末では再選択が必要です。','Choose your country of residence, or any of the 12 destinations if it is not listed. Your choice is saved for this account in this browser only; select again on another device.'],startLabel:['出発国・地域','Starting country or territory'],confirm:['決定','Confirm'],cancel:['キャンセル','Cancel'],changeStart:['出発国を変更','Change starting country'],changeHelp:['変更すると、今までの累計距離はそのままに、出発国・到着順・到着状況を再計算します。','Changing the start recalculates your route and arrivals without changing your accumulated distance.'],roadmap:['通過地点の詳しい紹介は今後追加予定です。','More stories about checkpoints are planned for a later update.'],distanceLabel:['2027年1月1日からの累計距離','Distance since January 1, 2027'],refresh:['更新','Refresh'],routeLabel:['お礼を届ける順番','Your thank-you route'],privacy:['仮想の旅です。距離は記録された走行距離から計算します。位置情報や進捗を公開しません。','This is a virtual journey based on saved run distances. Your location and progress are not published.'],back:['トップへ戻る','Back to home']};
 for(const [id,words] of Object.entries(entries))$(id).textContent=tr(...words);
}
function renderMilestones(metres){
 // Old cached HTML may not have this panel. Keep the existing journey usable.
 if(!$('milestonePanel'))return;
 const m=milestoneProgress(metres);
 $('milestoneTitle').textContent=tr('旅のチェックポイント','Journey checkpoints');
 $('milestoneNext').textContent=m.done?tr('🎉 世界一周達成！','🎉 Journey complete!'):
  (m.next===CYCLE_M?tr('次は帰還ゴール：','Next: return & finish: '):tr('次のチェックポイント：','Next checkpoint: '))+fmt(m.next/1000);
 $('milestoneRemaining').textContent=m.done?'':tr('あと：','Remaining: ')+fmt(Math.ceil(m.remaining/100)/10);
 $('milestoneProgress').value=m.fraction;
 $('milestoneLast').textContent=m.last?tr('✓ 最新の通過記念：','✓ Latest checkpoint: ')+fmt(m.last/1000):tr('最初の100kmから、旅を楽しもう。','Enjoy the journey, starting with the first 100 km.');
 const count=n=>new Intl.NumberFormat(en?'en':'ja').format(n);
 $('milestoneCounts').textContent=tr('100kmごと：'+count(m.count100)+'回 ／ 500kmごと：'+count(m.count500)+'回 ／ 1,000kmごと：'+count(m.count1000)+'回',
  'Every 100 km: '+count(m.count100)+' / Every 500 km: '+count(m.count500)+' / Every 1,000 km: '+count(m.count1000));
 $('milestonePanel').hidden=false;
}
function geoLabel(c){
 const label=en?c.en:c.ja;
 return c.kind==='city'?tr('🏙️ '+label+'周辺','🏙️ Near '+label):
  (c.kind==='sea'?'🌊 ':'🏞️ ')+label+(c.extraJa?' · '+tr(c.extraJa,c.extraEn):'');
}
function geoCoordinates(c){
 const number=n=>Math.abs(n).toFixed(2);
 return tr((c.lat>=0?'北緯':'南緯')+number(c.lat)+'°・'+(c.lon>=0?'東経':'西経')+number(c.lon)+'°',
  number(c.lat)+'°'+(c.lat>=0?'N':'S')+', '+number(c.lon)+'°'+(c.lon>=0?'E':'W'));
}
function renderJourneyMap(p){
 if(!$('journeyMapPanel'))return;
 const map=mapJourney(p);
 $('journeyMapTitle').textContent=tr('世界を巡る旅の地図','Your world journey map');
 $('journeyMapLocation').textContent=tr('仮想現在地：','Virtual location: ')+geoCoordinates(map.current);
 $('journeyMapLegend').textContent=tr('灰色：これから ／ 水色：走破済み ／ 黄色の輪：出発地 ／ オレンジ：現在地',
  'Grey: upcoming / Teal: completed / Yellow ring: start / Orange: current location');
 $('journeyMapNotice').textContent=tr('走行距離から計算した仮想の現在地です。実際のGPSではありません。地理データ：Natural Earth。',
  'Approximate virtual location calculated from run distances, not actual GPS. Geography: Natural Earth.');
 const drawn=drawJourneyMap($('journeyMap'),map);
 $('journeyMap').hidden=!drawn;
 $('journeyMapLegend').hidden=!drawn;
 $('journeyMapFallback').textContent=drawn?'':tr('この端末では地図を表示できません。旅の進捗は引き続き確認できます。','The map is unavailable on this device. Your journey progress is still available.');
 $('journeyMapPanel').hidden=false;
}
function renderGeography(p){
 if(!$('geoPanel'))return;
 const g=geographyProgress(p);
 $('geoPanel').hidden=g.done;
 if(g.done){$('geoList').replaceChildren();for(const id of ['geoNext','geoRemaining','geoDetail','geoLast'])$(id).textContent='';return;}
 $('geoTitle').textContent=tr('旅の通過地点','Geographic checkpoints');
 $('geoNext').textContent=g.next?tr('次の通過地点：','Next geographic checkpoint: ')+geoLabel(g.next):
  tr('次はお礼の目的地：','Next thank-you destination: ')+name(g.destination.p);
 $('geoRemaining').textContent=tr('あと：','Remaining: ')+fmt(Math.ceil(g.remaining/100)/10);
 $('geoDetail').textContent=g.next?geoCoordinates(g.next)+(g.next.nearKm!==null?
   tr(' ／ 参照都市：'+g.next.nearJa+'まで約'+g.next.nearKm+'km',' / Reference city: '+g.next.nearEn+', about '+g.next.nearKm+' km away'):''):'';
 $('geoLast').textContent=g.last?tr('✓ この区間で最後に通過：','✓ Latest in this leg: ')+geoLabel(g.last):
  tr('この区間は、まだ通過地点に到着していません。','No intermediate checkpoint reached on this leg yet.');
 $('geoListTitle').textContent=tr('この区間の通過地点一覧','Checkpoints on this leg');
 $('geoNotice').textContent=tr('仮想ルート上の目安です。都市の中心に到着するわけではありません。距離は増えません。地理データ：Natural Earth。',
  'Approximate points on the virtual route, not visits to city centers. No extra distance is added. Geography: Natural Earth.');
 $('geoList').replaceChildren(...g.checkpoints.map(c=>{
  const li=document.createElement('li'),a=document.createElement('span'),b=document.createElement('span');
  a.textContent=geoLabel(c);b.textContent=(c.reached?'✓ ':'')+fmt(c.threshold/1000);
  if(c.reached)li.className='done';li.append(a,b);return li;
 }));
}
function renderCards(p){
 if(!$('cardPanel'))return;
 const cards=journeyCards(p),card=cards.find(c=>c.id===selectedCard)||cards[0];
 selectedCard=card?.id??null;
 $('cardTitle').textContent=tr('旅の記念カード','Journey card collection');
 $('cardCount').textContent=tr(cards.length+'枚獲得しました',cards.length+' cards collected');
 $('cardEmpty').textContent=card?'':tr('最初の100kmで記念カードを獲得しよう！','Earn your first card at 100 km!');
 $('cardContent').hidden=!card;
 $('cardNotice').textContent=tr('カードは本人専用です。画像保存したものは、ご自身の判断で共有できます。出発地の変更や記録の修正・削除に応じて獲得状況は再計算されます。お礼は自動送信されません。',
  'Cards are private. You may choose to share saved images. Cards are recalculated if you change your start or edit/delete runs. Thank-you messages are not sent automatically.');
 $('cardSelect').replaceChildren(...cards.map(c=>new Option(cardText(c,en).option,c.id)));
 $('cardSelect').value=selectedCard||'';
 $('cardFeedback').textContent='';
 if(card){
  const t=cardText(card,en);
  $('cardLabel').textContent=tr('獲得したカードを選ぶ','Choose a collected card');
  $('cardSummary').textContent=[t.tier,t.title,t.subtitle,t.message].join(' · ');
  const drawn=drawCard($('cardCanvas'),card,en,$('journeyArt'));
  $('cardCanvas').hidden=!drawn;$('cardSave').disabled=!drawn||editing||busy;
  $('cardSave').textContent=tr('記念カードを画像保存','Save card image');
  if(!drawn)$('cardFeedback').textContent=tr('画像を表示できない端末では、カードの内容を文字で確認できます。','Card details are available as text if images cannot be displayed.');
 }else{
  clearCard($('cardCanvas'));$('cardSummary').textContent='';$('cardSave').disabled=true;
 }
 $('cardPanel').hidden=false;
}
function saveSelectedCard(){
 if(!owner||!start||!result||busy||editing||$('journey').hidden)return;
 const c=journeyCards(progress(start,result.km)).find(c=>c.id===selectedCard);
 if(!c||$('cardSave').disabled)return;
 try{
  if(!drawCard($('cardCanvas'),c,en,$('journeyArt')))throw Error('Cannot draw');
  const url=$('cardCanvas').toDataURL('image/png');
  if(!url.startsWith('data:image/png;base64,'))throw Error('Cannot save');
  const a=document.createElement('a');a.href=url;a.download='rings-journey-'+c.id+'.png';
  document.body.append(a);try{a.click()}finally{a.remove()}
 }catch{
  $('cardFeedback').textContent=tr('画像保存ができませんでした。カードを画面で確認してください。','Could not save the image. You can still view the card here.');
 }
}
function render(){
 labels();
 const messages={loading:tr('読み込み中…','Loading…'),login:tr('Runner’s Ringsでログインしてから開いてください。','Sign in to Runner’s Rings first.'),ready:tr('',''),error:tr('読み込めませんでした。再読み込みしてください。','Could not load. Please reload.'),waiting:tr('旅は2027年1月1日に始まります。','Your journey begins on January 1, 2027.')};
 $('status').textContent=storageIssue?tr('出発地を保存できませんでした。ブラウザの保存設定をご確認ください。','Could not save your starting point. Check browser storage settings.'):messages[state]||'';
 $('choose').hidden=!owner||!!start&&!editing;
 $('cancel').hidden=!editing;$('changeHelp').hidden=!editing;
 $('journey').hidden=!owner||!start||!result||state==='error';
 if(owner&&(!start||editing)){
  const old=$('start').value;
  $('start').replaceChildren(new Option(tr('選択してください','Choose a country or territory'),''),...ROUTE.map(p=>new Option(name(p),p.code)));
  $('start').value=validStart(old)?old:editing?start:'';
  $('confirm').disabled=!validStart($('start').value);
 }
 if($('journey').hidden)return;
 const p=progress(start,result.km),last=p.stops[p.reached].p,next=p.stops[p.reached+1]?.p;
 renderJourneyMap(p);
 renderMilestones(p.metres);
 renderCards(p);
 renderGeography(p);
 $('distance').textContent=fmt(result.km);
 $('total').textContent=tr('一周の距離：','Full journey: ')+fmt(CYCLE_M/1000);
 $('wholeProgress').value=p.metres/CYCLE_M;$('wholeLabel').textContent=(p.metres/CYCLE_M*100).toFixed(1)+'%';
 $('current').textContent=p.done?tr('世界一周達成！','Journey complete!'):tr('現在の区間：','Current leg: ')+name(last)+' → '+name(next);
 $('next').textContent=p.done?tr('出発地に帰ってきました。','You returned to your starting point.'):tr('次の目的地：','Next destination: ')+name(next);
 $('leg').textContent=p.done?'':tr('到着まで：','Remaining: ')+fmt(p.remaining/1000);
 $('legProgress').value=p.done?1:p.legMetres/p.legTotal;
 $('missing').textContent=result.missing?tr('距離不明の記録があるため、集計から除外しています。','Some saved runs have unknown distances and are excluded.'):'';
 $('thanks').hidden=p.reached===0;
 if(p.reached>0){$('thanksTitle').textContent=tr('到着しました！ ','Arrived! ')+name(last);$('thanksMessage').textContent=p.done?tr('世界のランナーのみなさん、ありがとう。','Thank you to runners around the world.'):tr(last.ja+'で走ってくれたみなさん、ありがとう。', 'Thank you to everyone who has run in '+last.en+'.');}
 $('stops').replaceChildren(...p.stops.map(({p:stop,threshold},i)=>{
  const li=document.createElement('li'),a=document.createElement('span'),b=document.createElement('span');
  a.textContent=name(stop);b.textContent=i===0?tr('出発','Start'):i===p.stops.length-1?(p.done?tr('帰還達成','Returned'):tr('帰還ゴール','Return & finish')):i<=p.reached?tr('到着済み','Arrived'):i===p.reached+1?tr('次の目的地','Next'):fmt(threshold/1000);
  if(i<=p.reached)li.className='done';li.append(a,b);return li;
 }));
 $('refresh').disabled=busy||editing;$('changeStart').disabled=busy||editing;
}
async function refresh(){
 const token=++generation;clearSensitive();state='loading';render();
 try{
  if(!sb)throw Error('Unavailable');
  const {data,error}=await sb.auth.getUser();if(token!==generation)return;
  if(error||!data?.user){state='login';render();return;}
  owner=data.user.id;start=read(key());if(!validStart(start))start=null;
  const today=localDate();state=today<START_DATE?'waiting':'ready';render();
  if(!start)return;
  const expected=owner;busy=true;render();
  const fetched=await fetchDistance(sb,expected,today,()=>token===generation&&owner===expected);
  if(token!==generation||owner!==expected)return;
  result=fetched;busy=false;render();
 }catch{if(token!==generation)return;clearSensitive();state='error';render();}
}
// Shared site navigation uses these hooks for live language changes without reload.
function setJourneyLanguage(next){en=next==='en';render();return true;}
window.rrApplyEnglishWithoutReload=()=>setJourneyLanguage('en');
window.rrRestoreJapaneseWithoutReload=()=>setJourneyLanguage('ja');
// Retain the legacy button only if the shared navigation cannot load.
$('language').onclick=()=>{const next=en?'ja':'en';write('runners-rings-language',next);setJourneyLanguage(next)};
$('start').onchange=()=>$('confirm').disabled=!validStart($('start').value);
$('confirm').onclick=()=>{
 const value=$('start').value;if(!owner||(start&&!editing)||!validStart(value))return;
 if(!write(key(),value)){storageIssue=true;render();return;}
 storageIssue=false;
 if(editing){start=value;selectedCard=null;editing=false;render();$('changeStart').focus();return;}
 refresh();
};
$('changeStart').onclick=()=>{if(!owner||!start||!result||busy||editing)return;editing=true;storageIssue=false;render();$('start').value=start;$('confirm').disabled=false;$('start').focus()};
$('cancel').onclick=()=>{if(!editing)return;editing=false;storageIssue=false;render();$('changeStart').focus()};
$('refresh').onclick=refresh;
if($('cardPanel')){
 $('cardSelect').onchange=()=>{if(!owner||!start||!result||$('journey').hidden)return;selectedCard=$('cardSelect').value;renderCards(progress(start,result.km))};
 $('cardSave').onclick=saveSelectedCard;
 $('journeyArt')?.addEventListener?.('load',()=>{if(owner&&start&&result&&!$('journey').hidden)renderCards(progress(start,result.km))});
}
sb?.auth.onAuthStateChange((event,session)=>{
 if(['INITIAL_SESSION','TOKEN_REFRESHED'].includes(event)&&(!owner||session?.user?.id===owner))return;
 if(event==='SIGNED_IN'&&owner&&session?.user?.id===owner)return;
 ++generation;clearSensitive();state='loading';render();setTimeout(refresh,0);
});
window.addEventListener('pagehide',()=>{++generation;clearSensitive()});
window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
refresh();
