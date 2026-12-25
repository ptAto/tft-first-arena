'use strict';
function Events(D,S,H){
 const {R,parts,recipes,sets,defaultTiers,release,mark,xp,arrange,pick,baseAug,rounds,itemMap}=H;
 const U=D.units,E=D.effects,I=D.items,ids=Object.keys(U),min=Math.min,max=Math.max,floor=Math.floor;
 const items=Object.keys(I).filter(k=>I[k].parts&&I[k].parts.every(i=>parts.includes(i))),emblems=Object.keys(I).filter(k=>I[k].trait);
 const artifacts=Object.keys(I).filter(k=>I[k].art);
 const tierLists={};for(let t of [21,32,42])for(let n=1;n<=3;n++)tierLists[10*t+n]=Object.keys(E).filter(k=>E[k].tier===n&&E[k].stages.includes(t));
 const filter=(typeof Offers==='function'?Offers:require('./offers'))(D);
 const byTrait=Object.fromEntries(Object.keys(D.traits).map(k=>[k,ids.filter(j=>U[j].traits.includes(k))]));
 function choose(rows,r){let a=0;for(let x of rows)a+=x[0];let v=r()*a;for(let x of rows)if((v-=x[0])<0)return x[1];return rows.at(-1)[1]}
 const bands=(typeof Rewards==='function'?Rewards:require('./rewards'))(D,S,{choose,observed,pick,grantUnit,mark,xp});
 const loot=(typeof Loot==='function'?Loot:require('./loot'))(D,S,{pick,choose,observed,grantUnit,parts,itemMap,defaultTiers});
 const encounterOdds=Object.entries(D.encounters).map(([k,v])=>[v[0],k]);
 function drawEncounter(r){return choose(encounterOdds,r)}
 function opener(g,p,r){
   const type=g.enc;
   if(!Object.keys(p.own).length){
     let cost=type==='two'?2:type==='three'?3:1,n=type==='upgraded'?3:1;
     const choices=defaultTiers[cost].filter(k=>g.pool[k]>=n);
     let k=grantUnit(g,p,pick(choices,r),n);
     if(k){p.line=[k];if(g.log&&p.i===0)g.log.push({round:11,orb:'starter',reward:k+(n===3?'*3':'')})}
   }
   if(type==='tour'){
     let group=defaultTiers[1].filter(id=>U[id].traits.some(t=>['Heartsteel','IonicSpark','KDA','Pentakill','TrueDamage'].includes(t)));
     const take=[];
     for(let j=0;j<3;j++)take.push(group.splice(floor(r()*group.length),1)[0]);
     observed(g,p,11,'bonus',take.join(' '),r)
   }
   if(type==='star'){
     let id=pick(defaultTiers[5].filter(k=>g.pool[k]>0),r);
     if(id){
       g.pool[id]--; (p.reserve??=[]).push(id);p.mem.star=id;
       if(g.log&&p.i===0)g.log.push({round:11,orb:'lock',reward:id})
     }
   }
   let gift=({anvil:'anvil',emblems:'emblem*3',components:'choice*2'})[type];
   if(gift)observed(g,p,11,'bonus',gift,r);
 }
 function bonus(g,p,t,r){
   const a=floor(t/10),e=g.enc;
   if(t===46&&e==='star'){
     let id=p.mem.star||pick(defaultTiers[5],r);
     if(p.mem.star){p.reserve.splice(p.reserve.indexOf(id),1);g.pool[id]++}
     let it=U[id].sets[0]?.[0]?.[0]||pick(items,r);
     observed(g,p,t,'freeStar',id+' '+it,r);
     if(p.own[id]&&(p.eq[id]?.length||0)<3){(p.eq[id]??=[]).push(p.items.pop())}
   }
   if(t===33&&e==='forge')observed(g,p,t,'bonus','complete*2 reforge*2',r);
   if(t===35&&e==='lucky')observed(g,p,t,'bonus','radiant',r);
   if(t%10===1&&a>=2&&e==='income')observed(g,p,t,'bonus','g'+max(1,Math.round(g.incomeRate*a/2)),r);
   if(t%10===1&&a>=2&&a<=7&&e==='rollpass')observed(g,p,t,'bonus','r'+(a+2),r);
 }
 function beat(g,p,t,r){
   let key=r()<.18?'beatHigh':'beat';
   observed(g,p,t,key,choose(D.bundles[key],r),r)
 }
 // B buy, S sell, X buy XP, R refresh. Stage 5+ uses the 19.2
 // sequences from TFT Flow. A mistaken input can still be a valid prefix.
 const codes=[['BXRS'],['RBRBRRS','XBRSXBR','XRBBBBB'],['BRSBBRS','BBXXSSR'],['XXRRBSBS','RRBBXXSS'],['RSSSBBBX','BSBSXXXR']];
 function cheat(g,p,t,k,r){
   let a=floor(t/10);if(a<2)return;
   let m=p.mem,stage=min(6,a)-2;
   const code=a>6&&m.codeChoice!==undefined?1-m.codeChoice:floor(r()*codes[stage].length);
   m.codeChoice=code;
   m.code={match:codes[stage][code],at:0,stage:a,tier:k==='CheatCode'?0:k==='CheatCodeGold'?1:2};
   if(g.log&&p.i===0)g.log.push({round:t,orb:'code',reward:m.code.match});
   signal(g,p,'')
 }
 function signal(g,p,input){
   let c=p.mem.code;if(!c)return;
   const str=c.match;
   if(input){
     const past=str.slice(0,c.at)+input;
     let n=min(str.length,past.length);
     while(n>0&&!past.endsWith(str.slice(0,n)))n--;
     c.at=n
   }
   while(p.lv>=10&&str[c.at]==='X')c.at++;
   if(c.at===str.length){
     delete p.mem.code;
     p.mem.codes=(p.mem.codes||0)+1;
     const v=D.cheats[min(6,c.stage)-2][c.tier];
     observed(g,p,p.stage,'cheat',v,R(g.seed^Math.imul(723001,p.i*127+p.stage)));
   }
 }


 function start(g,s){
   let r=R(g.seed^151748753),count=choose([[6295,0],[3000,1],[600,2],[100,3],[5,4]],r);
   let stages=[1,2,3,4],high=new Set();while(count--)high.add(stages.splice(floor(r()*stages.length),1)[0]);
   g.high=high;
   let possible=D.tiers;
   // Condition on observed past tiers when entered, never on hidden rolls.
   if(s.ledger?.tiers){
     let matching=possible.filter(([,code])=>[21,32,42].every((t,i)=>!s.ledger.tiers[t]||s.ledger.tiers[t]===+String(code)[i]));
     if(matching.length)possible=matching
   }
   let tier=String(choose(possible,r));
   g.tiers={21:+tier[0],32:+tier[1],42:+tier[2]};
   const e=g.enc;
   if(e==='crescendo')g.tiers={21:1,32:2,42:3};
   if(e==='golden')g.tiers={21:2,32:2,42:2};
   if(e==='pris'||e==='tour')g.tiers={21:3,32:3,42:3};
   if(e==='prisfirst'||e==='goldfirst')g.tiers[21]=e==='prisfirst'?3:2;
   if(e==='prislast'||e==='goldlast')g.tiers[42]=e==='prislast'?3:2;
   if(s.ledger?.tiers)Object.assign(g.tiers,s.ledger.tiers);
   if(e==='income')g.incomeRate=choose([[15,1],[35,2],[25,4],[23,6],[2,16]],r);
   g.grants=[0,0,0,0,0,0,0,0];
   g.live=s.alive;bands.start(g,s,R(g.seed^717719))
 }
 function init(p,g){
   p.cheap=g.enc==='cheap';p.mem={augAt:{},won:0,played:0,income:0,invest:0,attack:0,magic:0,deal:0,received:0,lastLv:p.lv,drop:[],once:{},buys:0,earned:0,extraGold:0,combat:0};
   p.buff={};p.partsDraw=Array.from({length:2},()=>parts.slice()).flat();
   p.small=0;p.dupes=0;p.fame=0;p.beats=0;p.bonusItem=0;p.stage=g.t;p.locked=[];p.gifts=[];bands.init(g,p);
 }
 // Existing ownership never grants starting resources twice. The age of a
 // purchased augment is inferred only if the user supplies no timestamp.
 function resume(p,s,t){
   const m=p.mem,o=s.ledger||{},past=[21,32,42].filter(j=>j<=t);
   for(let [index,key] of s.augs.entries()){
     const when=o.augAt?.[key]??(E[key].stages.includes(past[index])?past[index]:E[key].stages.find(j=>j<=t))??t;
     m.augAt[key]=when;
     if(o.progress?.[key]===undefined)m[key+'#']=rounds.filter(j=>j>=when&&j<t&&j>=21&&j%10!==4&&j%10!==7).length;
     if(key==='19_PyramidScheme')p.scheme=1;
     if(key==='ChampionAirdrop'&&o.air===undefined){
       let d=at(t)-at(when),n=3,left=5;
       while(d>=left){d-=left;left=++n+2}
       m.air=left-d;m.crates=n
     }
     if(key==='SoloLeveling'&&o.solo===undefined)m.solo=max(0,5-m[key+'#']);
     if(key==='TimeSkip'&&o.close===undefined&&s.shopOff)m.close=max(0,3-(at(t)-at(when)));
     if(key==='GoldenEgg'&&o.egg===undefined)m.egg=max(0,11-(at(t)-at(when)));
     if(key==='SpeedyDoubleKill'&&o.alive===undefined)m.alive=s.alive;
   }
 }
 function part(p,r){
   if(!p.partsDraw.length)p.partsDraw=parts.slice();
   return p.partsDraw.splice(floor(r()*p.partsDraw.length),1)[0]
 }
 function grantUnit(g,p,k,n=1){
   if(!k||!U[k])return '';
   let v=p.own[k]||0,count=0;
   for(let id in p.own)count+=S.copies(p.own[id]);
   let cap=p.bench+p.line.length;
   if((p.aug.has('DuplicatorDeal')&&v+n>=9)||v+n>9||g.pool[k]<n||count-S.copies(v)+S.copies(v+n)>cap){
     p.g+=n*U[k].cost;return ''
   }
   g.pool[k]-=n;p.own[k]=v+n;if(U[k].gate)mark(g,p,k,false);return k
 }
  function dice(rolls,r){
    let [x,y,z]=rolls,score=x+y+z;
    if(rolls.length===1)return D.rewards.die[x-1];
    if(x===6&&y===2&&z===6)return 'secretegg';
    if(x===y&&y===z)return x<4?'s3 g'+(4+floor(r()*3)):'TacticiansCape';
    if(score<=8)return 'grow250';
    if(score<=11)return 'star1 star2*2 star3';
    if(score<=15)return 'samefour reforge';
    return 'FryingPan p2'
  }
  function highRoll(g,p,t,r,rows){
    const m=p.mem,a=floor(t/10),weights=D.rewards.rolling[min(3,max(0,a-2))];
    if(!m.rollMeter)m.rollMeter={target:1+floor(r()*6),value:0,parts:0,wait:0};
    let b=m.rollMeter;
    for(let [crit,mult] of rows){
      let v=r()<crit?mult:1;b.value+=v;
      if(b.value<b.target)continue;
      b.value-=b.target;b.target=max(.01,r()*11.67);
      let base=choose(weights.map((w,i)=>[w,i+1]),r),value=min(10,max(1,Math.round(base*v)));
      let grant='';
      if(value>=7&&b.parts<2&&!b.wait&&r()<min(1,.5*mult)){
        b.wait=3;b.parts++;grant='p1'+(value>8?' g'+(value-8):'')
      }else{
        if(value>=3&&b.wait)b.wait--;
        grant=value>=3&&r()<.5?'u'+min(value,min(5,a+1)):'g'+value
      }
      m.clearance.push(['highRoll',grant])
    }
  }
  function quest(g,p,t,won,k,hits,r){
    const m=p.mem,id=k.split('_')[1].split('Prismatic')[0],qty=p.tr[id]||0;
    if(p.prism.includes(id))return;
    let ready=false;
    if(id==='KDA')ready=qty>=21;
    if(id==='TrueDamage'&&qty>=5){
       if(!m.pattern)m.pattern=pick(D.rewards.tourPatterns,r);
       m.track=((m.track||'')+(won?'W':'L')).slice(-7);
       ready=m.track===m.pattern
    }
    if(id==='IonicSpark'&&qty>=7){
       const signed=m.signed??=[];
       let next=p.line.find(j=>U[j].traits.includes('IonicSpark')&&p.own[j]>=3&&!signed.includes(j));
       if(next)signed.push(next);
       ready=signed.length===10&&qty>=10
    }
    if(id==='Pentakill'&&qty>=7){
       if(!m.bearer){
         let key=Object.entries(hits.lastFive||{}).find(([key,num])=>num>=5);
         if(key){m.bearer=key[0];m.light=0}
       }else{m.light+=(hits.lastEight?.[m.bearer]||0)}
       ready=m.light>=55&&p.lv>=10
    }
    if(id==='Heartsteel'&&qty>=7){
       let values=m.heart??=[0,0,0,0];
       for(let i=0;i<4;i++)values[i]+=hits.heart?.[i]||0;
       ready=values.every((v,i)=>v>=[125000,75000,130000,32000][i])
    }
    if(ready){p.prism.push(id);if(g.log&&p.i===0)g.log.push({round:t,orb:'prism',reward:id})}
  }
 function reward(g,p,txt,r,depth=0){
  if(!txt||depth>3)return;
  const m=p.mem,carry=p.plan.carry;
  function roll(it,n=4){let left=it.slice(),keys=[];while(keys.length<n&&left.length)keys.push(left.splice(floor(r()*left.length),1)[0]);return keys.sort((a,b)=>itemMap[carry][b]-itemMap[carry][a])[0]}
  for(let token of txt.split(' ')){
   let [sym,mult]=token.split('*');
   for(let z=0;z<Number(mult||1);z++){
    if(U[sym]){grantUnit(g,p,sym);continue}
    if(I[sym]){if(D.parts.includes(sym))p.parts.push(sym);else p.items.push(sym);continue}
    if(sym.startsWith('#')){p.items.push(pick(items.filter(it=>I[it].parts.includes(sym.slice(1))),r));continue}
    if(sym.startsWith('@')){let list=byTrait[sym.slice(1)];if(list?.length)grantUnit(g,p,pick(list,r));continue}
    let [,id,str]=sym.match(/^([a-z]+)(-?\d+)?$/)||[],v=+str||1;
    switch(id){
     case 'moneyartifact':p.items.push(roll(['Artifact_GamblersBlade','Artifact_MogulsMail','Artifact_GoldCollector']));break;
     case 'frontline':case 'backline':case 'showstar':loot.match(g,p,r,id==='frontline'?'front':id==='backline'?'back':'star');break;
     case 'c':{
       let opts=p.links.filter(k=>U[k].cost===v&&g.pool[k]>0&&(!U[k].gate||p.unlocked.has(k)));
       if(!opts.length)opts=p.links.filter(k=>U[k].cost<=v&&g.pool[k]>0&&(!U[k].gate||p.unlocked.has(k))).sort((i,j)=>U[j].cost-U[i].cost).slice(0,1);
       if(opts.length)grantUnit(g,p,pick(opts,r));else p.g+=v;break
     }
     case 'tiny':p.tiny+=v;break;
     case 'goldremover':m.removers=99;break;
     case 'allradiant':{
       const rad=i=>I['Radiant_'+i]?'Radiant_'+i:i;p.items=p.items.map(rad);for(let k in p.eq)p.eq[k]=p.eq[k].map(rad);break
     }
     case 'jackpot':{let src=defaultTiers[5].filter(k=>g.pool[k]>=9);if(src.length)grantUnit(g,p,pick(src,r),9);else p.g+=45;break}
     case 'u':m.last=grantUnit(g,p,pick(defaultTiers[v],r));break;
     case 'g':p.g=max(0,p.g+v);break;
     case 'r':p.free+=v;break;
     case 'h':p.hp=min(250,max(1,p.hp+v));break;
     case 'x':xp(p,v);break;
     case 'd':p.dupes+=v;break;
     case 's':p.small+=v;break;
     case 'p':for(let i=0;i<v;i++)p.parts.push(part(p,r));break;
     case 'pair':let k=part(p,r);p.parts.push(k,k);break;
     case 'l':p.items.push(roll(items));break;
     case 'choice':{
       let opts=parts.slice(),out='',best=-1;
       for(let i=0;i<4;i++){let a=opts.splice(floor(r()*opts.length),1)[0],score=0;for(let b of p.parts)score=max(score,itemMap[carry][recipes[b+a]]||0);if(score>best){best=score;out=a}}
       p.parts.push(out);break
     }
     case 'complete':p.items.push(pick(items,r));break;
     case 'tank':p.items.push(pick(['WarmogsArmor','BrambleVest','DragonsClaw','GargoyleStoneplate'],r));break;
     case 'anvil':p.items.push(roll(items));break;
     case 'extra':p.extra++;break;
     case 'emblem':m.emblem=pick(emblems,r);p.items.push(m.emblem);break;
     case 'artifact':p.items.push(roll(artifacts));break;
     case 'randomartifact':p.items.push(pick(artifacts,r));break;
     case 'radiant':p.items.push('Radiant_'+roll(items,5));break;
     case 'randrad':p.items.push('Radiant_'+pick(items,r));break;
     case 'master':m.masterwork=(m.masterwork||0)+1;break;
     case 'gray':observed(g,p,p.stage,'gray',choose(D.orbs.s,r),r);break;
     case 'remove':m.removers=(m.removers||0)+1;break;
     case 'reforge':m.reforges=(m.reforges||0)+1;break;
     case 'mushroom':{let big=(m.huge||0)<2&&r()<.05;if(big)m.huge=(m.huge||0)+1;let key=pick(mult==='6'&&z<2?['r','x']:['r','h','x'],r);reward(g,p,key+({r:1,h:3,x:2}[key]*(big?2:1)),r,depth+1);break}
     case 'coin':p.g+=r()<.5?6:0;break;
     case 'grow':p.stackHealth+=v;break;
     case 'secretegg':m.secretEgg=3;break;
     case 'samefour':p.parts.push(...Array(4).fill(pick(parts,r)));break;
     case 'die':case 'dice':case 'expected':{
       let result=Array.from({length:id==='die'?1:3},()=>1+floor(r()*6)),win=id==='expected'?loot.dice(result,floor(p.stage/10)):dice(result,r);
       observed(g,p,p.stage,'dice',win,r);
       if(g.log&&p.i===0)g.log.at(-1).roll=result.join('−');
       break
     }
     case 'gamble':reward(g,p,r()<.5?'radiant':'anvil*2',r,depth+1);break;
     case 'chaos':observed(g,p,p.stage,'chaos',pick(loot.chaos,r),r);break;
     case 'chaosegg':m.egg=11;break;
     case 'sixdistinct':{let options=parts.slice();for(let i=0;i<6;i++)p.parts.push(options.splice(floor(r()*options.length),1)[0]);break}
     case 'triple':m.last=grantUnit(g,p,pick(defaultTiers[1],r),9);break;
     case 'star':m.last=grantUnit(g,p,pick(defaultTiers[v],r),3);break;
     case 'buy':if(p.g>=3*v){let avail=defaultTiers[v].filter(k=>g.pool[k]>=3&&(p.own[k]||0)<=6),lst=[];while(lst.length<5&&avail.length)lst.push(avail.splice(floor(r()*avail.length),1)[0]);let value=k=>(p.own[k]||0)*.5+2*p.plan.team.includes(k)+4*(k===carry);let key=lst.sort((x,y)=>value(y)-value(x))[0];if(key&&grantUnit(g,p,key,3))p.g-=v*3}break;
     case 'allones':for(let k of defaultTiers[1])grantUnit(g,p,k);break;
     case 'pack':{let key='pack'+v;if(D.bundles[key])observed(g,p,p.stage,key,choose(D.bundles[key],r),r);else if(loot.reunion[v])loot.meet(g,p,v,r);else {
       const id=pick(defaultTiers[1],r),list=byTrait[U[id].traits[0]].filter(k=>!U[k].gate&&U[k].cost<=5);
       let money=v,all=[];while(money>0){let h=pick(list.filter(k=>U[k].cost<=money),r);all.push(h);money-=U[h].cost}
       observed(g,p,p.stage,'reunion',all.join(' '),r)
     }break}
     case 'scramble':p.items=p.items.map(k=>k.startsWith('Tacticians')?k:I[k].trait?pick(emblems,r):I[k].art?pick(artifacts,r):I[k].base?'Radiant_'+pick(items,r):pick(items,r));p.parts=p.parts.map(k=>parts.includes(k)?pick(parts,r):k);break;
     case 'transform':{
       let line=p.line.slice();for(let k of line){let count=3**(S.stars(p.own[k])-1),q=pick(defaultTiers[min(5,U[k].tier+1)],r);if(g.pool[q]<count||p.own[q])continue;
         g.pool[k]+=count;p.own[k]-=count;if(!p.own[k])delete p.own[k];g.pool[q]-=count;p.own[q]=count;p.eq[q]=p.eq[k]||[];delete p.eq[k];if(p.focus===k)p.focus=q
       }
       arrange(p,r);break
     }
     case 'random':{
       let choices=(tierLists[p.stage*10+v]||tierLists[320+v]).filter(k=>filter.eligible(p,k)&&!k.includes('Destiny')&&!k.startsWith('VIPAccess')&&k!=='PandorasBox');
       if(choices.length)apply(g,p,pick(choices,r),r,depth+1);break
     }
     default:throw Error('Unknown reward '+sym)
    }
   }
  }
 }
 function observed(g,p,t,kind,val,r){
   if(!g.log||p.i!==0){reward(g,p,val,r);return}
   const prev={g:p.g,own:{...p.own},gears:p.items.length,parts:p.parts.length};
   reward(g,p,val,r);
   const received=[...p.items.slice(prev.gears),...p.parts.slice(prev.parts)];
   for(const key of Object.keys(p.own)){
     const n=p.own[key]-(prev.own[key]||0);if(n>0)received.push(key+(n>1?'*'+n:''))
   }
   if(p.g>prev.g)received.push('g'+(p.g-prev.g));
   g.log.push({round:t,orb:kind,reward:val,received:received.join(' ')});
 }
 function orb(g,p,k,a,r,bonus=false){
   let t=k==='s'&&a>=3||k==='b'&&a>=4||k==='g'&&a>=4?k.toUpperCase():k;
   const val=k==='c'?'p1':choose(D.orbs[t],r);
   observed(g,p,p.stage,t,val,r);
   if(!bonus)loot.gift(g,p,a,r,true)
 }
 function drop(g,p,t,r){
   const a=floor(t/10),m=p.mem;
   if(t===11){opener(g,p,r);return}
   if(g.enc==='scuttle'){
     if(t===12)observed(g,p,t,'bonus','remove*5 p1',r);
     if(t%10===7&&a>=2&&a<=4)observed(g,p,t,'bonus','remove',r);
     if(t%10===7&&a>=5){
       orb(g,p,'s',a,r);orb(g,p,'b',a,r);
       observed(g,p,t,'bonus','remove anvil*2',r);return
     }
   }
   if(t%10===4&&a>=2){
     let n=1+g.players.filter(q=>q.alive&&q.hp>p.hp).length;
     n=p.aug.has('YoungAndWildAndFree')?8:p.aug.has('HardBargain')?1:n;
     let best=-1,select;
     for(let i=0;i<n;i++){
       let k=pick(defaultTiers[min(5,max(1,a-1+floor(3*r())))],r),it=a>=5?pick(items,r):pick(parts,r);
       let val=U[k].cost*.1+(p.plan.team.includes(k)?.38:0)+(p.own[k]===2?.62:0);
       if(a<5){for(let b of p.parts)val=max(val,(itemMap[p.plan.carry][recipes[it+b]]||0)+.22)}else val+=itemMap[p.plan.carry][it];
       if(val>best){best=val;select=[k,it]}
     }
     let [k,it]=select;if(p.plan.team.includes(k)||p.own[k])grantUnit(g,p,k);else p.g+=U[k].cost;
     if(a<5)p.parts.push(it);else p.items.push(it);
     if(p.aug.has('HardBargain')){p.g+=8;p.hp+=6}
     if(g.log&&p.i===0)g.log.push({round:t,orb:'carousel',reward:k+' '+it});if(g.enc==='gwen'&&t<=34)observed(g,p,t,'bonus','p1 remove',r);return
   }
   if(a<=4){
     if(a===1){
       if(!m.initial){
         let loot=choose(D.loot[+g.high.has(1)],r).split('');
         for(let j=loot.length-1;j>0;j--){let n=floor(r()*(j+1));[loot[n],loot[j]]=[loot[j],loot[n]]}
         m.initial=[[],[],[]];loot.forEach((c,j)=>m.initial[j%3].push(c));
       }
       for(let c of m.initial[t-12])orb(g,p,c,a,r)
     }else if(t%10===7)for(let c of choose(D.loot[(a-1)*2+Number(g.high.has(a))],r))orb(g,p,c,a,r)
   }else if(t%10===7){observed(g,p,t,'boss','anvil',r)}
 }
 function apply(g,p,k,r,depth=0){
   if(!E[k]||p.aug.has(k)||depth>3)return;
   const m=p.mem; m.augAt[k]=p.stage;
   baseAug(p,k,r);reward(g,p,E[k].grant,r,depth);
   if(k==='18_FOURcing'||k==='StarOfTheShow')m[k]=m.last;
   if(k==='Annie19_HeroAugment')mark(g,p,'Tibbers');
   if(k.startsWith('CheatCode'))cheat(g,p,p.stage,k,r);
   if(k==='CalledShot')p.streak=4;
   if(k==='Kingslayer')p.g++;
   if(k==='AdvancedLoan'||k==='AdvancedLoanPlus'||k==='AugmentedPower')m.shift=k==='AugmentedPower'?1:-1;
   if(k==='TimeSkip')m.close=3;
   if(k==='GoldenEgg')m.egg=11;
   if(k==='SoloLeveling')m.solo=5;
   if(k==='Dummify'){
     m.dummy=0;for(let id of Object.keys(p.own)){m.dummy+=U[id].base[0]*[0,1,1.8,3.24][S.stars(p.own[id])]*.75;release(g,p,id)}
     p.line=[];grantUnit(g,p,pick(defaultTiers[2].filter(k=>U[k].role!=='Tank'),r),3);arrange(p,r)
   }
   if(['CaretakersAlly','WorththeWait','WorththeWaitII'].includes(k)){
     let hero=pick(defaultTiers[k==='WorththeWait'?1:2],r);m[k]=hero;grantUnit(g,p,hero,k==='WorththeWaitII'?2:1)
   }
   if(k==='Replication'){reward(g,p,'choice',r);m.rep=p.parts.at(-1)}
   if(k==='19_PyramidScheme')p.scheme=1;
   if(k==='SpeedyDoubleKill')m.alive=g.live;
   if(k==='FutureFocused')m.delay=5;
   if(k==='StatsOnStats'||k==='StatsOnStatsII')loot.boosts(p,r,k.endsWith('II')?3:2);
   if(k==='ChampionAirdrop'){m.air=5;m.crates=3}
   if(k==='19_TrueDamagePrismaticTour')m.pattern=pick(D.rewards.tourPatterns,r);
   if(k==='SliceOfLife')reward(g,p,'u'+min(5,floor(p.stage/10)),r);
   if(k==='TacticiansKitchen')m.kitchen=3;
   m.lastLv=p.lv
 }
 function options(g,p,t,r){
   const tier=min(3,max(1,g.tiers[t]+(p.mem.shift||0)));p.mem.shift=0;
   let list=tierLists[t*10+tier],seen=new Set(),arr=[],track=g.log&&p.i===0?[]:null;
   function draw(){
     for(let i=0;i<40;i++){const k=pick(list,r);if(!seen.has(k)&&filter.eligible(p,k)){seen.add(k);return k}}
     const k=list.find(k=>!seen.has(k)&&filter.eligible(p,k));if(k)seen.add(k);return k
   }
   for(let j=0;j<3;j++){let k=draw();if(k)arr.push(k)}
   if(track)track.push(arr.slice());
   // Only the current offers determine whether one should be discarded.
   // Each slot normally has one use. Scouting Party adds one extra pass.
   if(arr.length>1&&!D.sim?.noAugRoll){
     let remaining=arr.map(()=>g.enc==='scout'?2:1);
     for(let j=0;j<6;j++){
       let scores=p.coach?p.coach.augment(p,t,arr,rate,true):arr.map(k=>rate(p,k)+.4*r());
       const best=scores.indexOf(max(...scores));let index=-1;
       for(let i=0;i<arr.length;i++)if(i!==best&&remaining[i]&&(index<0||scores[i]<scores[index]))index=i;
       if(index<0)break;
       let k=draw();if(!k)break;
       remaining[index]--;arr[index]=k;
       if(track)track.push(arr.slice())
     }
   }
   if(track&&track.length>1)g.log.push({round:t,orb:'augRoll',reward:String(track.length-1),history:track});
   return arr
 }
 function rate(p,k){
   let d=E[k],v=0,raw=d.grant;
   if(/(Gold|Income|Money|Invested|Capital|Hedge|Commerce|TradeSector|LevelUp|Shopping|PrismaticTicket)/.test(k))v+=p.hp>=50?1.15:.25;
   if(/(Blessing|Armor|Drop|Ascension|Lotus|Stats|GlassCannon|Mighty|PlotArmor)/.test(k))v+=p.hp<50?1.24:.72;
   if((k.startsWith('19_')||k.endsWith('HeroAugment'))&&p.plan.team.some(j=>raw.split(' ').includes(j)))v+=1.4;
   if(/HeroAugment/.test(k)&&!p.own[k.split('19_')[0]])v-=.3;
   if(/(Dummify|SoloLeveling|TimeSkip|NoScout|DuplicatorDeal|Expedition)/.test(k))v-=1.6;
   if(/Star|Emblem/.test(raw))v+=.18;
   if(raw.includes('artifact')||raw.includes('radiant'))v+=.48;
   return v
 }
 function select(g,p,t,r){
   let a=options(g,p,t,r);let fallback=a.map(k=>[k,rate(p,k)+r()*1.5]).sort((a,b)=>b[1]-a[1])[0]?.[0];
   let key=a.length&&p.coach?p.coach.augment(p,t,a,rate):fallback;
   if(key)apply(g,p,key,r);
   if(g.log&&p.i===0)g.log.push({round:t,orb:'augment',reward:key,offers:a})
 }
 const delayed={
  BeltSmith2:[1,'#GiantsBelt'],Staffsmith:[1,'#NeedlesslyLargeRod'],Swordsmith:[1,'#BFSword'],
  ChampDelivery:[6,'u2*3'],ChampDeliveryPlus:[6,'u3*3'],ChampDeliveryPlusPlus:[6,'u4*3'],
  ThreeFourTime:[4,'u3'],FourFourTime:[4,'u4'],TacticiansKitchen:[3,'extra'],
  Augment19_Manager_StakeholderMeeting:[4,'Leona @Prodigy*2'],ChampionAirdrop:null};
 const after={
   BandOfThievesII:[5,'ThiefsGloves'],BandOfThievesIIPlus:[5,'ThiefsGloves'],BandOfThievesIIPlusPlus:[3,'ThiefsGloves'],
   CasterApprentice:[3,'NeedlesslyLargeRod'],TankApprentice:[3,'NegatronCloak'],MarksmanApprentice:[3,'BFSword'],FighterApprentice:[3,'ChainVest'],
   LatentForge:[8,'artifact'],ShimmerscaleEssence:[6,'Artifact_MogulsMail'],TeamBuilding:[5,'s1'],SpreadingRoots:[3,'emblem'],
   LuckyGlovesPlus:[4,'SparringGloves*2'],SalvageBin:[8,'p1'],SalvageBinPlus:[4,'p1']};
 const at=t=>rounds.filter(x=>x<=t&&(x<21||x%10!==4)).length;
 function level(g,p,r){
   const m=p.mem;if(p.lv<=m.lastLv)return;
   for(let n=m.lastLv+1;n<=p.lv;n++){
     if(n===9&&p.aug.has('LateGameSpecialist'))p.g+=27;
     if(n===9&&p.aug.has('MaxBuild'))p.dupes++;
     if(p.aug.has('BirthdayPresent'))reward(g,p,'star'+min(5,max(1,n-4))+' g1',r);
     if(p.aug.has('BirthdayReunion')&&[6,9].includes(n))reward(g,p,n===6?'p1':'complete',r);
     if(p.aug.has('CaretakersFavor')&&n>=5&&n<=8)reward(g,p,'choice',r);
     if(m.CaretakersAlly)grantUnit(g,p,m.CaretakersAlly);
   }
   m.lastLv=p.lv
 }
 function before(g,p,t,r){
   const m=p.mem,a=floor(t/10),newStage=t%10===1;
   if(t<21||t%10!==4)bands.pay(g,p,t,r);
   bonus(g,p,t,r);level(g,p,r);
   if(t>=21&&t%10===4)return;
   if(p.scheme===2)p.g+=g.players.filter(x=>x.scheme===1).length;
   if(m.pilferUnit){let u=m.pilferUnit;delete m.pilferUnit;grantUnit(g,p,u);m.pilferValue=(m.pilferValue||0)+U[u].cost;if(!m.pilferPaid&&m.pilferValue>=21){p.items.push('ThiefsGloves');m.pilferPaid=true}}
   m.closed=m.close>0;if(m.close>0)m.close--;else if(m.close===0){xp(p,32);delete m.close}
   if(m.egg>0&&--m.egg===0)hatch(g,p,r);
   if(m.secretEgg>0&&--m.secretEgg===0)observed(g,p,t,'secretEgg','g5 u5*2 extra',r);
   for(let k of p.aug){
     let age=at(t)-at(m.augAt[k]||g.t),d=delayed[k];
     if(d&&d[0]===age)reward(g,p,d[1],r);
     if(newStage){
       if(k==='Flexible')reward(g,p,'emblem',r);
       if(k==='LuxurySubscription'&&a-floor((m.augAt[k]||g.t)/10)<=2)reward(g,p,'u5 star1 g5',r);
       if(k.startsWith('MoneyHungry'))p.g+=7;
       if(k==='BoosterBox'&&a-floor((m.augAt[k]||g.t)/10)<=2)reward(g,p,a>=4?'pack26':'pack18',r);
       if(k==='ExpectedUnexpectedness'&&a-floor((m.augAt[k]||g.t)/10)<=2)reward(g,p,'expected',r);
       if(k==='Glitterbomb19_RerollExe')p.free+=2+floor(p.quest.hype/250);
       if(k.startsWith('CheatCode'))cheat(g,p,t,k,r);
       if(k==='Dummify')m.dummy=(m.dummy||0)+1150
     }
     switch(k){
      case '18_WeightTheWorth':{let id=Object.keys(p.own).find(k=>p.own[k]===9);if(id)p.g+=U[id].cost;break}
      case 'WorththeWait':case 'WorththeWaitII':if(m[k])grantUnit(g,p,m[k]);break;
      case 'BuriedTreasuresIII':if(age<=6)reward(g,p,'p1',r);break;
      case 'CapitalGainsI':case 'CapitalGainsII':if(t===33)p.g+=floor(m.invest*(k.endsWith('II')?1.25:1));break;
      case 'MoneyMonsoon':p.g+=7;break;
      case 'Royalties':p.g+=2;break;
      case 'InfinityProtection':if(t===37)reward(g,p,'artifact',r);break;
      case 'Replication':if(age<=2&&m.rep)p.parts.push(m.rep);break;
      case 'ChampionAirdrop':if(--m.air===0){reward(g,p,'u2*'+m.crates,r);m.crates++;m.air=m.crates+2}break;
      case 'SliceOfLife':if(!m.sliced&&(newStage||t%10===5)&&a<=5){reward(g,p,'u'+a,r);if(a===5)m.sliced=1}break;
      case 'PatienceIsAVirtue':if(m.buys===0)p.free++;break;
      case 'StarOfTheShow':if(t===31&&m[k])grantUnit(g,p,m[k],6);break;
      case 'StatsOnStats':case 'StatsOnStatsII':if(age>0&&age%5===0)loot.boosts(p,r,k.endsWith('II')?3:2);break;
      case 'PandorasBench':for(let id of Object.keys(p.own).filter(j=>!p.line.includes(j)&&!p.eq[j]?.length&&j!==p.plan.carry).slice(-3)){
        let q=pick(defaultTiers[U[id].tier],r),n=p.own[id];if(!p.own[q]&&g.pool[q]>=n){release(g,p,id);grantUnit(g,p,q,n)}
       }break;
      case 'Expedition':if(!m.expeditionDone){
       let id=Object.keys(p.own).filter(j=>!p.line.includes(j)&&!p.eq[j]?.length).at(-1);
       if(id)m.earned+=release(g,p,id);if(m.earned>=33){reward(g,p,'u5*2 g15 choice master',r);m.expeditionDone=true}
      }break;
      case 'CookingPot':{
        m.cook??={};
        for(let id of p.line)if(p.eq[id]?.some(it=>I[it]?.trait||it==='Spatula'||it==='FryingPan')){
          let z=p.positions[id],dist=k=>Math.abs(p.positions[k]%7-z%7)+Math.abs(floor(p.positions[k]/7)-floor(z/7));
          let k=p.line.filter(q=>q!==id).sort((a,b)=>dist(a)-dist(b))[0];if(k)m.cook[k]=(m.cook[k]||0)+70
        }
        break
      }
      case 'SpeedyDoubleKill':if(m.alive&&m.alive-g.live>=2){p.g+=40;m.alive=0}break;
      case '19_PyramidScheme':{let n=g.players.filter(q=>q.scheme).length;p.g+=n===g.players.length?10:max(0,n-1);break}
      default:if(k.startsWith('PandorasItems'))reward(g,p,'scramble',r)
     }
   }
   m.buys=0;
   if(m.reforges&&p.items.length&&itemMap[p.plan.carry][p.items[0]]<.25){m.reforges--;p.items[0]=pick(items,r)}
   if(m.removers&&p.own[p.plan.carry]){
     let id=Object.keys(p.eq).find(k=>p.own[k]&&!p.line.includes(k)&&p.eq[k]?.length);
     if(id){m.removers--;p.items.push(...p.eq[id]);p.eq[id]=[]}
   }
   for(let i=0;i<4&&(p.dupes||p.small||p.tiny);i++){
     let choices=Object.keys(p.own).filter(k=>(p.own[k]===8||p.own[k]===2)&&g.pool[k]&&(!p.aug.has('DuplicatorDeal')||p.own[k]===2)).sort((x,y)=>score(y)-score(x));
     function score(k){return 4*(p.own[k]===8)+2*(k===p.plan.carry)+U[k].cost}
     let k=choices.find(k=>(U[k].cost<=1&&p.tiny||U[k].cost<=3&&p.small||p.dupes)&&(U[k].cost===1&&p.tiny||p.hp<28||p.own[k]===8||U[k].cost>=4||a>=4&&k===p.plan.carry));
     if(!k)break;if(U[k].cost===1&&p.tiny)p.tiny--;else if(U[k].cost<=3&&p.small)p.small--;else p.dupes--;grantUnit(g,p,k)
   }
 }
 function hatch(g,p,r){observed(g,p,p.stage,'egg',choose(D.bundles.egg,r),r)}
 function bought(g,p,k){
   let m=p.mem;m.buys++;
   if(!m.forge&&U[k].cost===1&&(p.aug.has('ForgeAFriend')||p.aug.has('ConstructACompanion'))){
     let n=max(0,min(9-p.own[k],g.pool[k]));p.own[k]+=n;g.pool[k]-=n;m.forge=1
   }
   if(p.aug.has('19_AimHigh')&&U[k].gate&&(D.sim?.legacyPool?U[k].tier:U[k].cost)===5){
     m.aim??=new Set();if(m.aim.size<2&&!m.aim.has(k)){m.aim.add(k);p.g+=7;let it=U[k].sets[0]?.[0]?.[0];if(it)p.items.push(it)}
   }
 }
 function hand(p,shop,r){
   const m=p.mem,counts={},costs={};
   let matches=0,most=0,match='',streak=0,lucky=false,unique=new Set();
   for(let id of shop){
     if(!U[id]){streak=0;continue}
     let c=U[id].cost;
     costs[c]=(costs[c]||0)+1;counts[id]=(counts[id]||0)+1;
     if(counts[id]>most){most=counts[id];match=id}
     matches=max(matches,costs[c]);unique.add(id);
     if(c===7){if(++streak>=3)lucky=true}else streak=0
   }
   if(counts.TwistedFate===5)return ['jackpot','TwistedFate*9'];
   if(most>=5)return ['perfect',match+'*9 complete'];
   if(counts.Graves>=4)return ['partner','Graves*3 Oceansong19_Emblem reforge Artifact_EternalPact'];
   if(counts.Jhin>=4)return ['four','BFSword*4 r4 g4'];
   if(lucky)return ['seven','g40'];
   if(unique.size===5&&shop.every(k=>['Ashe','BaronNashor','Elise','Mel','Qiyana','Swain','Viego','Wukong'].includes(k)))return ['royal','extra'];
   if(['Ahri','AkaliKDA','Evelynn','Kaisa'].every(id=>unique.has(id)))return ['fire','Artifact_HellfireHatchet reforge'];
   if(matches<3)return ['card12',p.own.TwistedFate===9?'g100':'g1'];
   if(matches===5){
     if(m.fullHouse)return ['repeatCards',choose(D.rewards.repeatCards,r)];
     m.fullHouse=true;
     return ['card5',choose(D.bundles.card5.filter(row=>!(p.own.TwistedFate>=3&&p.own.TwistedFate<=5&&row[1].includes('TwistedFate'))),r)]
   }
   return ['card'+matches,choose(D.bundles['card'+matches],r)]
 }
 function preCombat(g,p,t,r){
   if(p.line.includes('TwistedFate')&&p.refreshed){
     let [kind,gift]=hand(p,p.offered||[],r);
     observed(g,p,t,kind,gift,r);
     if(kind==='jackpot')p.mem.tfFour=true
   }
 }
 function post(g,p,t,won,damage,casts,kills,details,other,r){
   const m=p.mem,tr=p.tr,a=floor(t/10);
   if(details.hats!==undefined)m.hats=details.hats;
   m.executes=(m.executes||0)+(details.executes||0);p.fame+=details.fame||0;p.g+=details.gold||0;
   m.kenKills=(m.kenKills||0)+(details.kenKills||0);
   for(let key of ['steel','capKills','bladeKills'])if(details[key])m[key]=(m[key]||0)+details[key];
   if(details.rock){m.rock??={};for(let [id,n]of Object.entries(details.rock))m.rock[id]=(m.rock[id]||0)+n}
   p.petals=(p.petals||0)+(details.petals||0);
   if(p.line.includes('Viego'))p.takedowns=(p.takedowns||0)+(details.details?details.swords||0:kills);
   if(p.line.includes('AkaliTD')){let count=(p.tdKills||0)+(details.details?details.akali||0:kills);
      if(p.feature.sideB)p.hp+=floor(count/4)*(p.own.AkaliTD===9?10:1);else p.g+=floor(count/4)*(p.own.AkaliTD===9?10:1);
      p.tdKills=count%4}
   if(details.beats){p.beats+=details.beats;if(p.beats>=15+(m.sm||0)*10){p.beats-=15+(m.sm||0)*10;m.sm=(m.sm||0)+1;reward(g,p,'emblem',r)}}
   if(details.meeps)xp(p,details.meeps);
   if(m.solo>0){xp(p,kills);if(--m.solo===0)reward(g,p,'p2',r)}
   m.played++;m.won+=+won;m.deal+=damage;m.physical=(m.physical||0)+(details.details?details.physical||0:damage*.55);m.attack+=details.attacks||0;m.magic+=details.details?details.mana||0:casts*53;
   m.combat+=kills;m.received+=details.taken||0;m.playerDmg=(m.playerDmg||0)+(won?details.playerLoss||H.baseDamage[a]+max(1,p.line.length-2):0);
   for(let k of p.aug){
    let count=m[k+'#']=(m[k+'#']||0)+1,d=after[k];
    if(d&&count===d[0])reward(g,p,d[1],r);
    function once(ready,token){if(!m.once[k]&&ready){m.once[k]=1;reward(g,p,token,r)}}
    switch(k){
     case 'QuickStreaks':p.streak+=won?1:-1;break;
     case 'GoldenEgg':if(won&&m.egg>0&&--m.egg===0)hatch(g,p,r);break;
     case 'GoodForSomethingI':{let n=details.details?details.emptyDeaths||0:(!won?p.line.filter(k=>!p.eq[k]?.length).length:0);while(n-->0)if(r()<.45)p.g++;break}
     case 'Kingslayer':if(won)p.g+=other.pre>p.pre?6:1;break;
     case 'FutureFocused':if(count===5)reward(g,p,'u4*3 g5',r);break;
     case 'ExtraBuckles':once(m.received>=75000,'GiantsBelt*2');break;
     case 'BackupBows':once(m.attack>=1000,'RecurveBow*2');break;
     case 'CarveAPath':once(m.physical>=65000,'BFSword*2');break;
     case 'FlowingTears':once(m.magic>=7000,'TearOfTheGoddess*2');break;
     case 'Cloning':if(p.line.length<3&&r()<.5)p.g+=2;else if(p.line.length)grantUnit(g,p,choose(p.line.map(id=>[1+.15*(U[id].tier-1),id]),r));break;
     case 'Pilfer':if(details.firstKill)m.pilferUnit=details.firstKill;else if(!details.details&&kills&&other.line.length)m.pilferUnit=pick(other.line,r);break;
     case 'ComponentQuest':if(won&&(m.prog||0)<7){reward(g,p,'p1',r);m.prog=(m.prog||0)+1}break;
     case 'ThreeStepsAhead':if(!won&&(m.step||0)<3){reward(g,p,'u5 p2',r);m.step=(m.step||0)+1}break;
     case 'WovenMagic':while(m.magic>=2200*(1+(m.weave||0))&&(m.weave||0)<3){reward(g,p,'p1',r);m.weave=(m.weave||0)+1}break;
     case 'LivingForge':if(count%10===0)reward(g,p,'artifact',r);break;
     case 'WorldTour':if(count%7===0)reward(g,p,'anvil',r);break;
     case 'TraitLadder':{let level=D.rewards.ladder[m.ladder||0];if(level&&p.ntraits>=level[0]){m.ladder=(m.ladder||0)+1;m.clearance.push(['ladder',choose(level[1],r)])}break}
     case 'Warpath':once(m.playerDmg>=80,'u5*3 anvil*2 star4');break;
     case 'ForgedInStrength':once(p.hp<35,'randomartifact complete p3');break;

     case 'ItsMeBaby':{m.spotKills=(m.spotKills||0)+(details.spotKills||0);p.g+=floor(m.spotKills/5);m.spotKills%=5;break}
     case '19_PyramidScheme':if(!other.scheme){other.scheme=2;if(other.g){other.g--;p.g++}}break;
     case 'Choreographer19_DanceParty':if(won)for(let i=0;i<(details.survivors??max(1,p.line.length-2));i++)if(r()<.05+.15*(tr.Choreographer||0))p.g++;break;
     case 'TrueDamage19_PainIntoPassion':if(p.feature.sideB&&!won)m.clearance.push(['passion','g3']);break;
     case 'Oceansong19_EconAugment':loot.dig(p,t,details,r);break;
     case 'Renegade19_HighRolling':highRoll(g,p,t,r,details.renegade||[]);break;
     case 'Swiftstriker19_DeathByAThousandCuts':m.ss=(m.ss||0)+(details.details?details.swift||0:(details.attacks||0)*(tr.Swiftstriker||0)/max(1,p.line.length));if(m.ss>=250&&!m.ss1){reward(g,p,'anvil g7',r);m.ss1=1}once(m.ss>=1000,'anvil g7');break;
     case 'Pinata':p.g+=floor((details.pinata||0)/700);break;
     case 'Augment19_Manager_ManagementTrack':case 'Augment19_Manager_ManagementTrackPlus':
       m.managerG=(m.managerG||0)+(details.managerG||0);
       once(m.managerG>=(k.endsWith('Plus')?20:35),'DrMundo WarmogsArmor');break;
     case 'NoScoutNoPivot':p.locked=p.line.slice();break;
    }
    if(k.includes('PrismaticTour'))quest(g,p,t,won,k,details,r);
   }
 }
 function prepare(p){
  loot.consume(p);
  const m=p.mem,A=p.aug;
  let f=p.line.filter(k=>p.positions[k]<7).length,back=p.line.length-f;
  p.buff={front:f,back,items:p.line.reduce((n,id)=>n+(p.eq[id]?.length||0),0),open:p.line.filter(k=>U[k].gate).length,
    ascend:A.has('Ascension')?.35:A.has('PartialAscension')?.2:0,critSpell:A.has('JeweledLotus_I')||A.has('JeweledLotus_II'),
    orbHeal:A.has('HealingOrbsI')?250:A.has('HealingOrbsII')?575:0};
  if(m.solo>0&&p.line.length>1)p.line=p.line.slice(0,1)
 }
 function modify(p,f,k){
   let m=p.mem,b=p.buff,row=f.y,eq=f.twin?[]:p.eq[k]||[],u=U[k],front=row===0,back=row>=2,has=t=>u.traits.includes(t),atk=1,life=1,prot=0;
   for(let key of p.aug){
    let d=0;
    switch(key){
     case '18_FOURcing':f.h+=120*(p.eq[m[key]]?.length||0);break;
     case '19_RareCollection':f.h+=40*b.open;f.speed*=1+.03*b.open;break;

     // Heartsteel members and bias are resolved by Stats before combat.

     case 'BattleOfTheBands':if(['KDA','TrueDamage','IonicSpark','Heartsteel','Pentakill'].filter(t=>p.active[t]).length>=2)atk+=.18;break;
     case 'BeltOverflow':f.h+=85*eq.reduce((n,j)=>n+(j==='GiantsBelt'?1:I[j].parts?.filter(b=>b==='GiantsBelt').length||0),0);break;
     case 'BodyguardTraining':prot+=15+2*p.lv;break;
     case 'BoxingLessons':f.h+=30*b.front;break;
     case 'CelestialBlessingI':case 'CelestialBlessingII':case 'CelestialBlessingIII':f.vamp+=key.endsWith('III')?.25:key.endsWith('II')?.18:.12;f.q.over=key.endsWith('III')?1000:key.endsWith('II')?400:200;break;
     case 'ComebackStory':d=max(0,100-p.hp);f.h+=4*d;f.speed*=1+d*.004;break;
     case 'CritQuintessence':case 'CritPlus':f.crit+=.01;break;
     case 'CryMeARiver':f.regen++;break;
     case 'CyberneticImplants_Gold':if(eq.length){f.h+=100;f.phys+=.15*f.adMult}break;
     case 'CyberneticUplink_Gold':if(eq.length){f.h+=100;f.regen+=2}break;
     // Twin combat stats and Golden Dragon's cost are computed on fielded pieces.
     case 'FighterFlight':case 'FighterFlightII':if(['Fighter','Assassin'].includes(f.role)){f.q.flight=key.endsWith('II')?.18:.1;f.speed+=f.baseAS*f.q.flight}break;
     case 'FindYourCenter':if(p.positions[k]===3){life+=.25;f.amp+=.15}break;
     case 'Flexible':f.h+=40*p.line.reduce((n,j)=>n+(p.eq[j]?.filter(y=>I[y].trait).length||0),0);break;
     case 'FocusedFire':f.phys+=.10*f.adMult;break;
     case 'GiantAndMighty':f.h+=225;life+=.1;break;
     case 'GildedSteel':if(u.cost<=4&&p.line.some(j=>U[j].cost===5))f.dur+=.08;break;
     case 'GlassCannon_Gold':case 'GlassCannon_Silver':if(back){f.q.fragile=true;f.amp+=key.endsWith('Gold')?.25:.16}break;
     case 'GroupHugI':case 'GroupHugII':prot+=p.line.filter(j=>{if(j===k)return false;const y=floor(p.positions[j]/7),x=p.positions[j]%7+.5*(y%2);return Math.abs(y-row)<=1&&Math.abs(x-f.x)+.5*Math.abs(y-row)<=1}).length*(key.endsWith('II')?10:7);break;
     case 'HoldTheLine':if(back)atk+=.11*b.front;break;
     case 'IonicSpark19_ForeverBurningBrighter':if(has('IonicSpark'))atk+=.05+floor(p.quest.fans/50)*.01;break;
     case 'ItsMeBaby':if(p.positions[k]===27&&!f.twin){f.amp+=.15;f.speed+=.15*f.baseAS;f.q.spotlight=true}break;
     case 'JeweledLotus_I':case 'JeweledLotus_II':f.crit+=key.endsWith('II')?.25:.15;if(key.endsWith('II'))f.critMult+=.1;break;
     case 'LegionOfThrees':if(u.cost===3||eq.some(i=>I[i].trait)){f.h+=150;f.speed+=.12*f.baseAS}break;
     case 'MadScience':if(R(p.randomKey^Math.imul(75791,p.stage+17*(p.positions[k]||0)))()<.5){life+=.12;atk+=.16}else{f.dur+=.11;f.speed+=.16*f.baseAS}break;
     case 'MakeshiftArmorI':case 'MakeshiftArmorII':if(!eq.length)prot+=key.endsWith('II')?55:30;break;
     case 'Pentakill19_GatheringStorm':if(has('Pentakill'))f.h+=6*(m.executes||0);break;
     case 'PlotArmor':prot+=10;break;
     case 'SeraphimsStaff':if(eq.includes('ArchangelsStaff')&&f.ap>=1.10)f.regen+=2;break;
     case 'SoloLeveling':if(m.solo>0){life+=1.7;atk+=1.15;prot+=60}break;
     case 'SoloPlate':if(eq.some(i=>i.endsWith('GargoyleStoneplate'))&&p.line.filter(id=>Math.floor(p.positions[id]/7)===row).length===1)life+=.17;break;
     case 'SweetTreats':f.h+=16*b.items;break;
     case 'SwordOverflow':case 'WandOverflow':f.speed+=f.baseAS*eq.reduce((n,j)=>{let name=key==='SwordOverflow'?'BFSword':'NeedlesslyLargeRod';return n+(j===name?1:I[j].parts?.filter(b=>b===name).length||0)},0)*(key==='SwordOverflow'?.04:.05);break;
     case 'ThatsThatEspresso':f.speed+=.1*f.baseAS;break;
     
     case 'TonsOfStatsI':case 'TonsOfStatsII':d=key.endsWith('II')?8:4;f.h+=11*d;prot+=d;atk+=d/100;f.speed+=f.baseAS*d/100;f.mana+=d;break;
     case 'TrueDamage19_PainIntoPassion':if(has('TrueDamage')&&!p.feature.sideB){let v=floor((m.tdEarned||0)/30);f.speed+=f.baseAS*.01*v;f.h+=10*v}break;
     case 'TwinGuardians':if(front&&b.front===2){f.h+=100;prot+=35}break;
     case 'URF':if(eq.some(i=>I[i].trait)){f.speed+=.20*f.baseAS;f.regen+=3}break;
     case 'WeStickTogether':if(m.emblem&&has(I[m.emblem].trait))f.speed*=1.25;break;
    }
   }
   atk+=p.bonusItem;f.h*=life;f.phys+=(atk-1)*f.adMult;f.ap+=(atk-1)*f.apMult;f.attack=f.baseAD*f.phys;f.ar+=prot;f.mr+=prot;f.dur=min(.75,f.dur);
   return f
 }
 return {resume,rate,filter,codes,cheat,signal,loot,preCombat,hand,dice,quest,highRoll,bands,grantUnit,drawEncounter,beat,start,init,reward,orb,drop,apply,select,options,choose,before,post,modify,prepare,level,bought}
}
if(typeof module!=='undefined'&&module.exports)module.exports=Events;
