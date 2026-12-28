// Journey cards are derived from already-authorized, cumulative distance.
// No database, local storage, dates, names, live GPS or server-generated images.
export function journeyCards(p){
 const cards=[];
 for(let m=100000;m<=p.metres;m+=100000){
  cards.push({id:'distance-'+m,kind:m%1000000===0?'gold':m%500000===0?'silver':'bronze',metres:m});
 }
 for(let i=1;i<=p.reached;i++){
  const {p:stop,threshold}=p.stops[i],home=i===p.stops.length-1;
  cards.push({id:(home?'home-':'arrival-')+stop.code,kind:home?'home':'arrival',metres:threshold,stop});
 }
 return cards.sort((a,b)=>b.metres-a.metres||Number(!!b.stop)-Number(!!a.stop));
}
const palettes={bronze:'#e8ad7a',silver:'#b9d3e1',gold:'#f5d36d',arrival:'#90e7ea',home:'#f5d36d'};
export function cardText(card,en){
 const tr=(a,b)=>en?b:a,km=new Intl.NumberFormat(en?'en':'ja',{minimumFractionDigits:card.stop?1:0,maximumFractionDigits:card.stop?1:0}).format(card.metres/1000)+' km';
 const place=card.stop?(en?card.stop.en:card.stop.ja):'';
 const city=card.stop?(en?card.stop.cityEn:card.stop.cityJa):'';
 const tier={bronze:tr('100kmごとの記念','100 km milestone'),silver:tr('500kmごとの記念','500 km milestone'),gold:tr('1,000kmごとの記念','1,000 km milestone'),arrival:tr('到着記念','Arrival'),home:tr('世界一周達成','Journey complete')}[card.kind];
 const title=card.kind==='home'?tr('おかえりなさい！','Welcome home!'):card.kind==='arrival'?place:km;
 const subtitle=card.stop?city+' · '+km:tr('走った距離が、ありがとうに変わる。','Every kilometre carries a thank you.');
 const message=card.kind==='home'?tr('世界のランナーのみなさん、ありがとう。','Thank you to runners around the world.'):card.kind==='arrival'?tr(place+'で走ってくれたみなさん、ありがとう。','Thank you to everyone who has run in '+place+'.'):tr('一歩ずつ、世界へ。','One step at a time, around the world.');
 const option=card.stop?tier+' · '+place+' · '+km:km+' · '+tier;
 return {tier,title,subtitle,message,option,accent:palettes[card.kind],notice:tr('仮想の旅・走行距離による達成記念','Virtual journey · distance achievement')};
}
export function clearCard(canvas){if(canvas&&typeof canvas.width==='number')canvas.width=canvas.width;}
export function drawCard(canvas,card,en,art){
 if(!canvas||typeof canvas.getContext!=='function')return false;
 try{
  const ctx=canvas.getContext('2d');if(!ctx)return false;
  const w=canvas.width,h=canvas.height,t=cardText(card,en);
  const font='"Hiragino Sans", "Noto Sans CJK JP", "Yu Gothic", system-ui, -apple-system, sans-serif';
  ctx.clearRect(0,0,w,h);
  ctx.fillStyle='#0b1725';ctx.fillRect(0,0,w,h);
  ctx.strokeStyle=t.accent;ctx.lineWidth=5;ctx.strokeRect(25,25,w-50,h-50);
  ctx.fillStyle='#13283a';ctx.fillRect(45,45,w-90,h-90);
  ctx.textAlign='center';ctx.textBaseline='middle';
  const text=(s,y,size,color,weight=700,limit=w-150)=>{
   ctx.font=weight+' '+size+'px '+font;while(ctx.measureText(s).width>limit&&size>20){size-=2;ctx.font=weight+' '+size+'px '+font}
   ctx.fillStyle=color;ctx.fillText(s,w/2,y,limit);
  };
  text('Rings Journey',100,52,'#f2f7ff',800);
  text(t.tier,157,33,t.accent,700);
  // Only the existing same-origin illustration already loaded by the page.
  const x=70,y=206,bw=w-140,bh=462;
  ctx.fillStyle='#0b1725';ctx.fillRect(x,y,bw,bh);
  if(art?.complete&&art.naturalWidth>0&&art.naturalHeight>0){
   const scale=Math.min(bw/art.naturalWidth,bh/art.naturalHeight),iw=art.naturalWidth*scale,ih=art.naturalHeight*scale;
   ctx.drawImage(art,x+(bw-iw)/2,y+(bh-ih)/2,iw,ih);
  }else{
   ctx.strokeStyle=t.accent;ctx.lineWidth=8;ctx.beginPath();ctx.arc(w/2,y+bh/2,120,0,Math.PI*2);ctx.stroke();
   text('RINGS',y+bh/2,48,t.accent,800);
  }
  text(t.title,744,72,t.accent,800);
  text(t.subtitle,815,34,'#f2f7ff',600);
  text(t.message,885,31,'#f2f7ff',600);
  text(t.notice,948,25,'#afc3d1',500);
  text("Runner's Rings  •  runnersrings.com",990,25,'#afc3d1',600);
  return true;
 }catch{clearCard(canvas);return false}
}
