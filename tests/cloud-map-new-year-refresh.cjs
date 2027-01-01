'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
function extract(name) {
  const start = html.indexOf('function '+name+'(');
  assert.ok(start>=0,name);
  const end = html.indexOf('\n}',start);
  assert.ok(end>start,name);
  const prefix = html.slice(start-6,start)==='async ' ? 'async ' : '';
  return prefix+html.slice(start,end+2);
}
const names=['beginCloudRefresh','isCloudRefreshCurrent','acceptCloudRefresh','applyCloudMapAdditions',
  'refreshCloudRowsInBackground','buildActivityFromCloudRow','createActivitySignature','registerActivity',
  'createYearFilters','getSelectedActivities','getCloudRowsSnapshotKey','renderCloudRuns'];
function fixture() {
  return new Function(`
    const owner='synthetic-a';
    const row=(id,year,km=5,source='garmin',route=[[35,id],[35.1,id+.1]])=>({
      id,user_id:owner,activity_date:year+'-01-01',distance_km:km,source,route
    });
    const old=row(1,2026), next=row(2,2027,8), next2=row(3,2027,9), future=row(4,2028,3);
    let currentUser={id:owner},cloudMapOwner=owner,cloudMapRowIds=new Set(['1']);
    let cloudRefreshEpoch=0,cloudRefreshIssued=0,cloudRefreshAccepted=0;
    let cloudRows=[old],cloudRunCount=1,cloudBackgroundRefreshStarted=false;
    let cloudListLastFetchAt=0,cloudListLastFetchOwner=null,rrCalOwner=owner,rrCalMode='calendar';
    let fresh=[old,next,next2],saved=null,status='',renders=0,calendarRenders=0;
    let selectedYear='ALL',selectedMonth='ALL';
    const cloudActivityCache=new Map(),selectedStatsCache=new Map(),activitySignatures=new Set(),cloudSignatures=new Set(),cloudRouteSignatures=new Set(),activities=[];
    let conquestCardCache=null;
    const analyseRoute=()=>({regionDistances:{},calculatedKm:0});
    const buttons=[], area={set innerHTML(v){buttons.length=0},appendChild(b){buttons.push(b)}};
    const document={getElementById(id){return id==='filters'?area:{innerHTML:''}},createElement(){return {classList:{add(){}},textContent:''}}};
    const setStatus=v=>{status=v};
    const cloudEnabled=()=>!!currentUser;
    const fetchCloudRuns=async()=>{if(fresh instanceof Error)throw fresh;return await fresh};
    const saveCloudRowsCache=async rows=>{saved=rows};
    const updateStorageInfo=async()=>{};
    const renderCloudRowsList=()=>{};
    const rrCalRender=()=>{calendarRenders++};
    const renderSelectedData=()=>{renders++};
    ${names.map(extract).join('\n')}
    registerActivity(buildActivityFromCloudRow(old));
    createYearFilters();
    return {owner,row,old,next,next2,future,activities,selectedStatsCache,cloudSignatures,
      beginCloudRefresh,acceptCloudRefresh,isCloudRefreshCurrent,applyCloudMapAdditions,
      refreshCloudRowsInBackground,renderCloudRuns,
      setFresh(v){fresh=v}, setOwner(v){currentUser=v?{id:v}:null},
      invalidate(){cloudRefreshEpoch++;cloudMapOwner=null;cloudMapRowIds.clear()},
      select(y,m){selectedYear=y;selectedMonth=m;createYearFilters()},
      local(r){const a=buildActivityFromCloudRow(r);registerActivity({...a,source:'local',cloudId:null})},
      selected(){return getSelectedActivities().map(a=>a.year)},
      state(){return {years:buttons.map(b=>String(b.textContent)),count:activities.length,
       distance:activities.reduce((n,a)=>n+a.distance,0),cloudCount:cloudRunCount,
       renders,calendarRenders,selectedYear,selectedMonth,saved,status}}
    };
  `)();
}
test('cached startup applies new year and totals without reload',async()=>{
  const h=fixture(); h.selectedStatsCache.set('ALL|ALL|base',{}); await h.refreshCloudRowsInBackground([h.old]);
  const s=h.state(); assert.deepEqual(s.years,['ALL','2027','2026']);assert.equal(s.count,3);assert.equal(s.distance,22);assert.equal(s.cloudCount,3);assert.equal(s.renders,1);assert.equal(h.selectedStatsCache.size,0);
});
test('calendar refresh also applies new year and repeated refresh is idempotent',async()=>{
  const h=fixture();await h.renderCloudRuns();await h.renderCloudRuns();assert.equal(h.state().count,3);assert.equal(h.state().renders,1);assert.equal(h.state().calendarRenders,2);
});
test('a future year appears automatically without changing selected year/month',async()=>{
  const h=fixture();h.select(2026,1);h.setFresh([h.old,h.future]);await h.renderCloudRuns();assert.deepEqual(h.state().years,['ALL','2028','2026']);assert.deepEqual(h.selected(),[2026]);assert.equal(h.state().selectedMonth,1);
});
test('an already imported local activity is not duplicated',async()=>{
  const h=fixture();h.local(h.next);await h.renderCloudRuns();assert.equal(h.state().count,3);assert.equal(h.state().distance,22);
});
test('indoor Garmin activity is included without inventing a route',async()=>{
  const h=fixture();h.setFresh([h.old,h.row(5,2027,4,'garmin',[])]);await h.renderCloudRuns();assert.equal(h.state().count,2);assert.equal(h.activities[1].latlngs.length,0);
});
test('empty or failed background response retains last map',async()=>{
  for(const result of [[],new Error('synthetic failure')]){
    const h=fixture();h.setFresh(result);await h.refreshCloudRowsInBackground([h.old]);assert.equal(h.state().count,1);assert.equal(h.state().saved,null);
  }
});
test('foreign-owner and duplicate-id snapshots do not update state',async()=>{
  for(const makeRows of [h=>[h.old,{...h.next,user_id:'synthetic-b'}],h=>[h.old,h.next,h.next]]){
    const x=fixture();x.setFresh(makeRows(x));await x.renderCloudRuns();assert.equal(x.state().count,1);assert.equal(x.state().saved,null);
  }
});
test('sign-out or a newer accepted refresh invalidates an older response',()=>{
  const h=fixture(),a=h.beginCloudRefresh(),b=h.beginCloudRefresh();assert.equal(h.acceptCloudRefresh(b,[h.old]),true);assert.equal(h.acceptCloudRefresh(a,[h.old,h.next]),false);
  h.invalidate();assert.equal(h.isCloudRefreshCurrent(b),false);
});
test('non-additive deletion snapshot does not replace live map',async()=>{
  const h=fixture();h.setFresh([h.next]);await h.renderCloudRuns();assert.equal(h.state().count,1);assert.deepEqual(h.state().years,['ALL','2026']);
});
test('both refresh paths reuse existing request and keep production builds aligned',()=>{
  assert.match(extract('refreshCloudRowsInBackground'),/applyCloudMapAdditions/);
  assert.match(extract('renderCloudRuns'),/applyCloudMapAdditions/);
  assert.equal((extract('refreshCloudRowsInBackground').match(/fetchCloudRuns\(/g)||[]).length,1);
  assert.equal((extract('renderCloudRuns').match(/fetchCloudRuns\(/g)||[]).length,1);
  const sw=fs.readFileSync(path.join(__dirname,'../sw.js'),'utf8');
  assert.equal(html.match(/const APP_BUILD = '([^']+)'/)[1],sw.match(/const RR_BUILD = '([^']+)'/)[1]);
});
