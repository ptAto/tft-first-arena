'use strict';
/*
 * Eight-player offline stochastic game. Each root is a bundled action with
 * a continuation policy. All branches are evaluated only by terminal firsts.
 * No final-board win statistic is used to decide a battle or to add rewards.
 */
function Tour(D,S){
 const U=D.units,T=D.traits,I=D.items,ids=Object.keys(U),poolIds=Array.from({length:6},(_,t)=>ids.filter(k=>U[k].tier===t));
 const blank=Object.fromEntries(ids.map(k=>[k,0])),stock=Object.fromEntries(ids.map(k=>[k,D.pool[U[k].tier]]));
 const clamp=(n,a,b)=>Math.min(b,Math.max(a,n)),sum=a=>a.reduce((n,x)=>n+x,0),unique=a=>[...new Set(a)];
 const R=seed=>{let x=seed|0;return ()=>{x=x+0x6D2B79F5|0;let z=x;z=Math.imul(z^z>>>15,z|1);z^=z+Math.imul(z^z>>>7,z|61);return ((z^z>>>14)>>>0)/4294967296}};
 const pick=(a,r)=>a[Math.floor(r()*a.length)],star=S.stars,space=S.space;
 const time=(a,b)=>a*10+b,baseDamage=[0,0,2,6,7,10,12,17,150];
 const rounds=[];for(let a=1;a<=8;a++)for(let b=1;b<=(a===1?4:7);b++)rounds.push(time(a,b));
 const isPvP=t=>t>=21&&t%10!==4&&t%10!==7;
 const parts=D.parts.slice(0,8),recipes={},sets=D.comps;
 for(let [id,v]of Object.entries(I))if(v.parts){let [x,y]=v.parts;recipes[x+y]=recipes[y+x]=id}
 
 const defaultTiers=poolIds.map(arr=>arr.filter(id=>!U[id].gate));
 const itemMap={};
 for(let id of ids){
   const u=U[id];
   itemMap[id]={};
   for(let k of Object.keys(I))itemMap[id][k]=S.itemFit(id,k);
 }
 const patchEffects={
   SilverSpoon:[0,10,0],KnowledgeDownload:[0,20,0],GainGold:[0,30,0],LevelUp:[0,8,0],
   RollingForDays:[0,0,10],CommerceCore:[0,0,16],HedgeFund:[22,0,0],Hustler:[3,0,0],InvestmentStrategy:[6,0,0],
   InvestmentStrategyI:[3,0,0],TradeSector:[2,0,1],TradeSectorPlus:[8,0,1],ShoppingSpree:[7,0,0],
   Epoch:[0,4,3],EpochPlus:[0,8,3],MaxBuild:[0,0,10],CursedCrown:[0,0,0],
   ClearMind:[0,0,0],ClutteredMind:[0,0,0],PatientStudy:[0,0,0],UpwardMobility:[0,0,0],
   PrismaticTicket:[0,0,0],EpicRolldown:[0,0,0],CalculatedLoss:[0,0,0],Steamroll:[0,0,0],
   LateGameScaling:[0,0,0],Slammin:[3,0,0],SlamminPlus:[4,10,0],
   InvestedPlus:[26,0,0],InvestedPlusPlus:[45,0,0],
 };
 const coach=(typeof Coach==='function'?Coach:require('./coach'))(D);
 const labels={rl:'整局自我對弈',learned:'自我對弈策略',normal:'彈性營運',greed:'保利息',streak:'前期控連敗',tempo:'搶節奏',reroll:'慢抽追星',pivot:'轉陣',pairs:'留對子',unlock:'拚解鎖'};
 function refreshTraits(p){
   let tally={},links=p.links;
   for(let k of p.line){
     let u=p.own[k],n=star(u);
     for(let t of U[k].traits)tally[t]=(tally[t]||0)+(t==='KDA'?n:1);
     if(links.includes(k)&&k!=='Sona')tally.Collab=(tally.Collab||0)+1;
     if(k==='Sona'&&p.sona)tally[p.sona]=(tally[p.sona]||0)+1;
     for(let it of p.eq[k]||[])if(I[it].trait){let t=I[it].trait;tally[t]=(tally[t]||0)+(t==='KDA'?n:1)}
   }
   p.tr=tally;
   let active={},n=0;
   for(let k in tally){
     if(T[k].unique)continue;
     let tier=0;for(let b of T[k].bp)if(tally[k]>=b)tier++;
     if(tier){active[k]=tier;n++}
   }
   p.active=active;p.ntraits=n;
 }
 const attributes=(typeof Stats==='function'?Stats:require('./stats'))(D,S,{modify:(p,f,k)=>ev.modify(p,f,k)},R);
 const profile=attributes.profile;
 const heroOf=(p,k)=>D.hero?.[k]&&p.aug.has(k+'19_HeroAugment')?D.hero[k]:U[k];
 const load=(p,k)=>space(k)+Number(p.aug.has('TheGoldenDragon')&&!!p.eq[k]?.includes('Artifact_MogulsMail'));
 // Same-id pieces count once for traits. A 3-star bonus twin is a created
 // piece. No shop copies are returned for it when the owner is eliminated.
 function fitPieces(p){
   p.twins=null;
   const twins=p.aug.has('DoubleTrouble'),dragon=p.aug.has('TheGoldenDragon');
   if(!dragon&&!twins)return;
   let free=Math.max(1,p.lv+p.extra)-sum(p.line.map(k=>load(p,k)));
   const value=k=>boardValue(p,k)+(load(p,k)>space(k)?4:0);
   function remove(avoid,threshold){
     let k='',v=Infinity;
     for(let id of p.line)if(id!==avoid&&!p.twins?.[id]&&(!p.locked.includes(id)||threshold===Infinity)&&value(id)<v){v=value(id);k=id}
     if(!k||v>=threshold)return false;
     p.line.splice(p.line.indexOf(k),1);free+=load(p,k);return true
   }
   while(free<0&&remove('',Infinity)){}
   if(!twins||p.mem.solo>0)return;
   p.twins={};let cells=new Set(p.line.map(k=>p.positions[k]));
   let keys=p.line.slice().sort((a,b)=>value(b)-value(a));
   for(let k of keys){
     const n=p.own[k];
     if(!p.line.includes(k)||n<2||n===3||space(k)>1)continue;
     const star=n>=6?2:1;
     const score=(1.8+.78*U[k].cost)*(star===2?1.58:1)+2.3+(k===p.plan.carry?1.1:0);
     if(free<1&&!remove(k,score))continue;
     let cell=p.positions[k]??0,row=Math.floor(cell/7),best=-1,cost=Infinity;
     for(let x=0;x<28;x++)if(!cells.has(x)){
        let c=Math.abs(x%7-cell%7)+2*Math.abs(Math.floor(x/7)-row);
        if(c<cost){cost=c;best=x}
     }
     if(best<0)continue;
     cells.add(best);p.twins[k]={star,cell:best};free--;
   }
 }
 function build(p){
   fitPieces(p);ev.prepare(p);
   refreshTraits(p);attributes.prepare(p);p.sunder=0;p.shred=0;
   p.army=p.line.map((k,i)=>profile(p,k,i));
   if(p.twins)for(let k of p.line)if(p.twins[k])p.army.push(profile(p,k,p.army.length,p.twins[k]));
   let ehp=0,dps=0;
   for(let f of p.army){
     let casts=f.maxMana?(f.maxMana<=5?f.speed/f.maxMana:(f.regen+f.speed*f.manaOnAttack+(f.tank?7:0))/f.maxMana):0;
     ehp+=(f.h+f.shield+Math.min(1.3*f.h,f.heal*casts*12))*(1+(f.ar+f.mr)/200)/(1-f.dur);
     dps+=f.amp*((f.attack+f.onhit)*f.speed+f.spell*casts*Math.min(2.6,f.hits))*(1+.36*f.crit)*(1+f.vamp*.5);
   }
   p.force=Math.sqrt(ehp*dps)*(1+.23*(p.shred+p.sunder));
 }
 for(let k in D.effects)if(!patchEffects[k])patchEffects[k]=[0,0,0];
 const battle=(typeof Combat==='function'?Combat:require('./combat'))(D);
 const ev=(typeof Events==='function'?Events:require('./events'))(D,S,{R,parts,recipes,sets,defaultTiers,release,mark,xp,arrange,pick,baseAug:augment,rounds,itemMap,baseDamage});
 function player(i,plan,s,r){
   let p={i,randomKey:0,lv:1,xp:0,g:0,hp:100,alive:true,streak:0,own:{},eq:{},free:0,items:[],parts:[],unlocked:new Set(),queue:[],aug:new Set(),
      line:[],active:{},tr:{},link:0,links:s.collab,prism:[],positions:{},sona:'',plan,style:'normal',extra:0,power:0,stackHealth:0,
      focus:'',aim:0,bench:9,skip:new Set(),luck:r(),last:-1,exits:0,price:2,cap:5,refund:0,won:0,lost:0,emo:0,tf:0,xCash:0,
      quest:{fans:0,bling:0,casts:0,hype:0,kills:0,capture:0,stacks:0,xayah:0,combat:0,roll:0,damage:0,interest:0,instruments:0,malz:0,since:0},
      wins:0,losses:0,aimLoss:false,bonus:0,change:0};
   p.randomKey=Math.floor(p.luck*2147483647);return p
 }
 function mark(g,p,k,guarantee=true){
   if(!U[k].gate||p.unlocked.has(k))return;
   if(k==='AkaliTD'&&p.unlocked.has('AkaliKDA')||k==='AkaliKDA'&&p.unlocked.has('AkaliTD'))return;
   p.unlocked.add(k);g.open[k]++;if(guarantee)p.queue.push(k)
 }
 function openGates(g,p,t,vs,win,dmg,casts,kills,hits=null){
   let q=p.quest,a=p.active,tr=p.tr,line=p.line,l=p.lv;
   const has=k=>line.includes(k),n=(k)=>star(p.own[k]||0),it=k=>(p.eq[k]||[]).length;
   const member=(k,x)=>U[k].traits.includes(x)||!!p.eq[k]?.some(j=>I[j].trait===x)||k==='Sona'&&p.sona===x;
   let seen=(x,y,byStars=false)=>{let count=0;for(let k of line)if(member(k,x)||member(k,y))count+=byStars?n(k):1;return count};
   const equipped=(traits,m)=>line.some(k=>it(k)>=m&&traits.some(tag=>member(k,tag)));
   if(vs){
     if(l>=8){if(win){p.wins++;p.losses=0}else{p.losses++;p.wins=0}
       if(p.wins>=4)p.won=1;if(p.losses>=3)p.lost=1;}
   }
   if(has('Ziggs')&&n('Ziggs')>=2&&it('Ziggs'))mark(g,p,'Kobuko');
   if(equipped(['BeachPop'],2))mark(g,p,'Ashe');
   if(q.casts>=10)mark(g,p,'Lulu');if(q.kills>=5)mark(g,p,'Tristana');
   if(equipped(['Classical','Renegade','Trickshot'],2))mark(g,p,'Samira');
   if(t<24&&q.roll>=4)mark(g,p,'Seraphine');
   if(seen('KDA','Renegade')>=3)mark(g,p,'Evelynn');
   if(has('Annie')&&n('Annie')>=2&&it('Annie'))mark(g,p,'Tibbers');
   if(l>=7){
     if(line.some(k=>['Marksman','Caster'].includes(U[k].role)&&p.eq[k]?.includes('ChainVest')))mark(g,p,'Alistar');
     if(seen('Heartsteel','Prodigy')>=4)mark(g,p,'Alune');
     if(equipped(['IonicSpark','Hitmaker'],3))mark(g,p,'Jinx');
     if(seen('Pentakill','Swiftstriker')>=4)mark(g,p,'Kayle');
     if(seen('Rock','Trickshot',true)>=5)mark(g,p,'Vayne');
     if(seen('TrueDamage','Slayer',true)>=6)mark(g,p,'Yasuo');
     if(seen('BeachPop','Juggernaut')>=5)mark(g,p,'Zac');
     if(p.g>=85)mark(g,p,'Pyke');
   }
   if(q.capture>=275)mark(g,p,'Thresh');
   if(q.xayah>=25000)mark(g,p,'Wukong');
   if((tr.KDA||0)>=12)mark(g,p,'AkaliKDA');if(Math.max(q.bling+p.tf,p.mem.tdEarned||0)>=320)mark(g,p,'AkaliTD');
   if(has('Alune')&&n('Alune')>=2||has('Yone')&&n('Yone')>=2)mark(g,p,'Aphelios');
   if(q.fans>=250)mark(g,p,'Gwen');
   if(q.interest>=25)mark(g,p,'Janna');if(q.damage>=40)mark(g,p,'LeeSin');
   if(seen('Pentakill','Pentakill',true)>=9)mark(g,p,'Mordekaiser');
   if(a.BeachPop&&hits?.beachMask===62)mark(g,p,'Taliyah');
   if(q.hype>=900)mark(g,p,'Teemo');
   if(l>=8&&line.filter(k=>p.positions[k]<14).length===1)mark(g,p,'Vladimir');
   if(q.malz>=60000&&q.instruments>=5)mark(g,p,'BaronNashor');
   if(p.won&&p.lost)mark(g,p,'Rakan');
   if(p.ntraits>=9&&l>=9)mark(g,p,'Smeech');
   if(q.stacks>=20)mark(g,p,'Sona');
 }
 const xpTo=p=>p.cheap?Math.max(2,D.xp[p.lv]-2):D.xp[p.lv];
 function xp(p,n){
   if(p.lv>=10)return;
   p.xp+=n;
   while(p.lv<10&&p.xp>=xpTo(p)){
     p.xp-=xpTo(p);p.lv++;
     if(p.aug.has('ShoppingSpree'))p.free+=p.lv+1;
     if(p.aug.has('UpwardMobility')){p.free+=2;p.hp+=2}
     if(p.aug.has('EpicRolldown')&&p.lv===8)p.free+=20;
     if(p.aug.has('MaxBuild')&&p.lv===9)p.free+=3;
   }
 }
 function augment(p,k,r){
   if(!k||Aug(k)&&p.aug.has(k))return;
   p.aug.add(k);
   let effect=patchEffects[k];
   if(effect){
     p.g+=effect[0];xp(p,effect[1]);p.free+=effect[2];
     if(k==='HedgeFund')p.cap=10;if(k==='Hustler')p.cap=0;if(k==='InvestmentStrategy')p.cap+=2;
     if(k==='CursedCrown')p.extra+=2;
   }else if(k==='fight')p.power+=.105;
   else if(k==='cash')p.g+=15;
   else if(k==='rerolls')p.free+=8;
   else if(k==='items')p.parts.push(pick(parts,r),pick(parts,r),pick(parts,r));
   else if(k==='experience')xp(p,20);
   else if(Aug(k)){
     // Unrecognized effects are reported as unscored in the UI.
     p.power+=.07;
   }
 }
 function Aug(k){return Object.prototype.hasOwnProperty.call(D.augs,k)}
 function release(g,p,k){
   let n=p.own[k]||0;if(!n)return;
   g.pool[k]+=n;delete p.own[k];if(p.mem?.boosters)delete p.mem.boosters[k];if(p.mem?.cook)delete p.mem.cook[k];
   if(p.eq[k]){
     for(let it of p.eq[k]){
       if((p.aug.has('SalvageBin')||p.aug.has('SalvageBinPlus'))&&I[it]?.parts&&!I[it].trait&&!it.startsWith('Tacticians'))p.parts.push(...I[it].parts);
       else if(D.parts.includes(it))p.parts.push(it);else p.items.push(it)
     }
     delete p.eq[k]
   }
   return n*U[k].cost-(U[k].cost>1?Math.floor(n/3)%3+(n>=9?1:0):0)
 }
 function boardValue(p,k,n=p.own[k]){
   let u=U[k],bonus=k===p.plan.carry?1.72:p.plan.team.includes(k)?.84:0;
   let v=(1.8+.78*u.cost)*[0,1,1.58,2.58][star(n)]+bonus+(k===p.focus?1:0)+(p.eq[k]?.length||0)*1.48;
   if(heroOf(p,k).role==='Tank')v+=.26;
   if(D.hero?.[k]&&heroOf(p,k)!==u)v+=2;
   return v;
 }
 // A bounded, one-swap formation search. Only owned units can enter play.
 function improve(p,line,rank,mode){
   const count={},extra={},bonds={};
   let remaining=Math.max(1,p.lv+p.extra);
   for(let k in p.own){
     let more=(p.eq[k]||[]).filter(id=>I[id].trait).map(id=>I[id].trait);
     if(p.links.includes(k)&&k!=='Sona')more.push('Collab');
     if(k==='Sona'&&p.sona)more.push(p.sona);
     extra[k]=more.length?U[k].traits.concat(more):U[k].traits;
     bonds[k]=heroOf(p,k).role==='Tank'
   }
   function inc(k,d){
     for(let v of extra[k])count[v]=(count[v]||0)+d*(v==='KDA'?star(p.own[k]):1)
   }
   function link(k){
     let n=0;
     for(let v of extra[k]){
       const amt=v==='KDA'?star(p.own[k]):1,x=count[v]||0;
       if(T[v].unique)continue;
       for(let tier of T[v].bp)if(tier>x&&x+amt>=tier)n+=1+.10*tier
     }
     return n
   }
   let tanks=0;
   for(let k of line){inc(k,1);remaining-=load(p,k);tanks+=+bonds[k]}
   const factor=mode==='traits'?1.48:.82;
   let top=.12,pair=null;
   for(let j=0;j<line.length;j++){
     let from=line[j];if(p.locked.includes(from))continue;inc(from,-1);
     let before=link(from),floor=tanks-(+bonds[from]);
     for(let k in p.own)if(!line.includes(k)&&load(p,k)<=remaining+load(p,from)){
       let gain=rank[k]-rank[from]+(link(k)-before)*factor;
       if(floor<Math.min(2,Math.ceil(line.length/4)))gain+=(+bonds[k]-bonds[from])*(mode==='support'?3.4:1.6);
       if(gain>top){top=gain;pair=[j,k]}
     }
     inc(from,1)
   }
   if(pair)line[pair[0]]=pair[1]
 }
 function arrange(p,r,weak=false){
   let keys=Object.keys(p.own),rank={};
   const mode=p.order?.board;
   for(let k of keys){
     rank[k]=boardValue(p,k);
     if(mode==='strength')rank[k]+=.22*U[k].cost+.90*star(p.own[k])-(p.plan.team.includes(k)?.8:0);
     if(mode==='funnel')rank[k]+=(k===p.plan.carry?2.5:0)+(p.plan.team.includes(k)?1.6:0)+(p.eq[k]?.length||0)*.4;
   }
   keys.sort((a,b)=>Number(p.locked.includes(b))-Number(p.locked.includes(a))||rank[b]-rank[a]);
   let avail=Math.max(1,p.lv+p.extra),line=[],rest=[];
   if(weak){
     let total=0;for(let k of keys)total+=S.copies(p.own[k]);
     avail=Math.min(avail,Math.max(1,avail-2,total-p.bench+(p.own.BaronNashor?1:0)))
   }
   for(let k of keys){
     if(avail>=load(p,k)){line.push(k);avail-=load(p,k)}else rest.push(k)
   }
   if(!weak){
     let tanks=line.filter(k=>heroOf(p,k).role==='Tank').length;
     if(tanks<Math.min(2,Math.floor(line.length/3))){
       let k=rest.find(k=>heroOf(p,k).role==='Tank'&&load(p,k)===1);
       if(k)for(let j=line.length-1;j>=0;j--)if(!p.locked.includes(line[j])&&heroOf(p,line[j]).role!=='Tank'&&rank[k]+3>rank[line[j]]){line[j]=k;break}
     }
   }
   if(!weak&&keys.length>line.length&&(mode==='traits'||mode==='support'))improve(p,line,rank,mode);
   p.line=line;
   p.positions={};let front=0,mid=0,back=0,side=r()<.5;
   for(let k of line){
     let u=heroOf(p,k),tank=u.role==='Tank',melee=u.base[5]<=2;
     let row=tank?0:melee?1:3;
     let col=tank?[3,5,1,6,0,4,2][front++%7]:melee?[4,2,6,0,3,5,1][mid++%7]:[6,0,4,2,5,1,3][back++%7];
     let slot=row*7+(side?col:6-col);
     if(front>7||mid>7||back>7){let occupied=Object.values(p.positions);while(occupied.includes(slot))slot=(slot+7)%28}
     p.positions[k]=slot;
   }
 }
 function placeGear(p,force=true){
   if(!p.line.length)return;
   const decision=p.order?.items,carry=p.plan.carry;
   let wear=(k,it)=>{if(!p.eq[k])p.eq[k]=[];p.eq[k].push(it)};
   function bestFor(it){
     let best='',value=-1;
     if(it.startsWith('Tacticians'))return ['',3];
     for(let k of p.line){
       let prev=p.eq[k]||[];
       if(I[it].single&&prev.includes(it)||prev.length>=3||prev.some(v=>v.endsWith('ThiefsGloves'))||it.endsWith('ThiefsGloves')&&prev.length||I[it].trait&&(U[k].traits.includes(I[it].trait)||prev.some(old=>I[old].trait===I[it].trait)))continue;
       let fit=(heroOf(p,k)===U[k]?itemMap[k][it]:S.itemFit(k,it,[],true)+.36)*(prev.includes(it)?.55:1)+.075*star(p.own[k])+.13*(k===p.plan.carry)+.03*U[k].tier;
       if(decision==='funnel')fit+=+(k===carry)*.55+.14*(p.plan.team.includes(k));
       else if(decision==='carry')fit+=.23*star(p.own[k])+.08*U[k].tier+.10*prev.length;
       else if(decision==='quality')fit+=.16*(p.plan.team.includes(k));
       if(fit>value){value=fit;best=k}
     }
     return [best,value]
   }
   for(let j=p.items.length-1;j>=0;j--){
     let it=p.items[j];
     if(it.startsWith('Tacticians')){p.extra++;p.items.splice(j,1);continue}
     let [id,v]=bestFor(it);
     if(id&&v>.21){wear(id,it);p.items.splice(j,1)}
   }
   while(p.parts.length>1){
     let high=force?.57:1.17,choice=null;
     if(decision&&p.hp>20){if(decision==='bank'&&p.stage<42)high=1.70;if(decision==='maker')high=.38;if(decision==='quality')high=1.05;if(decision==='funnel'&&!p.line.includes(carry)&&p.stage<41)high=1.07}
     for(let i=0;i<p.parts.length;i++)for(let j=i+1;j<p.parts.length;j++){
       let it=recipes[p.parts[i]+p.parts[j]];if(!it)continue;
       let [k,v]=bestFor(it);
       if(v>high){high=v;choice=[i,j,k,it]}
     }
     if(!choice)break;
     let [i,j,k,it]=choice;if(p.aug.has("CraftedCrafting"))p.free+=2;p.parts.splice(j,1);p.parts.splice(i,1);
     if(k)wear(k,it);else p.extra++;
   }
 }
 function recomputePlan(p,g,r,force=false){
   let best=p.plan,score=-1;
   for(let c of sets){
     let fit=c===p.plan?.82:0;
     for(let k of c.team)if(p.own[k])fit+=.59+.59*star(p.own[k]);
     if(c.carry===p.focus)fit+=1.1;
     if(p.own[c.carry])fit+=.48*Math.min(6,p.own[c.carry])+(p.eq[c.carry]?.length||0)*.44;
     if(U[c.carry].gate&&!p.unlocked.has(c.carry))fit-=.7;
     // Only fielded and benched copies visible to a scout inform the strategy.
     let seen=0;for(let o of g.players)if(o.alive&&o!==p)seen+=o.own[c.carry]||0;
     fit-=1.4*clamp(seen/D.pool[U[c.carry].tier],0,1);
     if(c.slow&&p.lv>c.lv+1&&!p.own[c.carry])fit-=2.7;
     fit+=r()*.38;
     if(force&&c===p.plan)continue;
     if(fit>score){score=fit;best=c}
   }
   if(p.plan!==best)p.change++;
   p.plan=best;
 }
 function returnOffer(g,p){
   if(p.offered){for(let k of p.offered)g.pool[k]++;p.offered=[]}
 }
 function freeShop(g,p,r){
   returnOffer(g,p);
   const seen=[],odds=D.odds[p.lv],pending=p.queue.shift();
   p.instrumentOffer=0;p.refreshed=true;
   const canCompose=p.line.includes('Malzahar')&&p.quest.instruments<5;
   let slots=5;
   if(pending&&g.pool[pending]>0){g.pool[pending]--;seen.push(pending)}
   while(seen.length<slots){
     let t=1,roll=r()*100;
     while(t<5&&(roll-=odds[t-1])>=0)t++;
     let pool=defaultTiers[t],total=0;
     for(let k of pool)if(p.own[k]!==9)total+=g.pool[k];
     let unlocked=[],weights=[];
     for(let k of p.unlocked){
       if(U[k].tier!==t||p.own[k]===9||g.pool[k]<=0)continue;
       let w=(!p.own[k]&&p.skip.has(k))?.2:(t>=4&&p.own[k]>=3&&g.open[k]<4?g.penalty:1);
       unlocked.push(k);weights.push(w*g.pool[k]);total+=w*g.pool[k]
     }
     if(!total)break;
     // One instrument is modelled as an additional candidate of its rarity.
     // Occurrence rate is configurable, since the server weight is unknown.
     if(canCompose&&slots===5&&!((p.mem.instruments||0)&1<<t)){
       let weight=(D.sim?.instrumentWeight??1)*D.pool[t];
       if(r()<weight/(weight+total)){p.instrumentOffer=t;slots--;continue}
     }
     let y=r()*total,found='';
     for(let k of pool)if(p.own[k]!==9&&(y-=g.pool[k])<0){found=k;break}
     if(!found)for(let i=0;i<unlocked.length;i++)if((y-=weights[i])<0){found=unlocked[i];break}
     if(!found)break;
     g.pool[found]--;seen.push(found);
   }
   p.offered=seen.slice();
   if(pending&&seen[0]===pending)seen.push(seen.shift());
   return seen
 }
 function purchase(g,p,k){
   const index=p.offered?.indexOf(k)??-1;
   if(index<0||p.g<U[k].cost||p.own[k]>=9||p.aug.has("DuplicatorDeal")&&p.own[k]===8)return false;
   p.g-=U[k].cost;p.own[k]=(p.own[k]||0)+1;p.offered.splice(index,1);p.skip.delete(k);ev.bought(g,p,k);if(p.mem.code)ev.signal(g,p,'B');return true
 }
 function buyShop(g,p,shop,floor,style,stage,targetOnly=null){
   let count=0;
   for(let id in p.own)count+=S.copies(p.own[id]);
   let cap=p.bench+p.lv+p.extra-(p.own.BaronNashor?1:0);
   let picks=[];
   for(let k of shop){
     let v=p.own[k]||0,c=U[k].cost,need=k===p.focus&&v<p.aim,carry=k===p.plan.carry,match=p.plan.team.includes(k);
     let aim=targetOnly?.find(a=>a[0]===k);
     if(targetOnly&&(!aim||v>=aim[1]))continue;
     if(v>=9||(v>=3&&v<5&&!need&&!(carry&&p.plan.slow)&&!(c<=3&&match&&stage<=3&&p.plan.slow)))continue;
     let best=boardValue(p,k,v+1),worst=p.line.length?boardValue(p,p.line.at(-1)):0;
     let keep=aim||need||carry||match||v===2||v===8||v===1&&c<=4||count<p.lv+p.extra||best>worst+.46&&c>=3;
     if(!keep||!v&&!match&&!carry&&!need&&count>=p.lv+2&&c<4)continue;
     let priority=+!!aim*6+(v===2||v===8?4:0)+(+need)*4.8+(+carry)*2.6+(+match)*1.82+Math.min(2,v)*.47+best*.24;
     const order=p.order?.shop;
     if(order==='interest'&&count>=p.lv&&p.g<10*p.cap&&!aim&&!need&&p.g%10<c&&priority<4.8)continue;
     if(order==='pairs'&&v>0)priority+=2.4;
     if(order==='liquid'&&!aim&&!carry&&!need&&count>=p.lv&&v!==2&&v!==8&&!match&&c<5)continue;
     if(order==='core'){if(carry)priority+=5;if(match)priority+=1.4;if(v===1&&!match&&count>=p.lv+1)continue}
     if(order==='keep'&&match)priority+=1.9;
     if(style==='greed'&&count>=p.lv&&p.g<=50&&!aim&&!need&&p.g%10<c&&priority<4)continue;
     picks.push([k,priority]);
   }
   picks.sort((a,b)=>b[1]-a[1]);
   for(let [k]of picks){
     let v=p.own[k]||0,c=U[k].cost;
     if(targetOnly&&v>=(targetOnly.find(x=>x[0]===k)?.[1]||0))continue;
     if(p.g-c<floor)continue;
     let delta=S.copies(v+1)-S.copies(v);
     if(count+delta>cap){
       let discard='',low=Infinity;
       for(let j in p.own)if(!p.locked.includes(j)&&!p.line.includes(j)&&j!==p.focus&&j!==k&&!p.eq[j]?.length){
         let price=boardValue(p,j);if(price<low){low=price;discard=j}
       }
       if(!discard||low>boardValue(p,k,v+1)+.75)continue;
       count-=S.copies(p.own[discard]);p.g+=release(g,p,discard);if(p.mem.code)ev.signal(g,p,'S');
     }
     if(purchase(g,p,k))count+=delta;
   }
   if(p.instrumentOffer>0&&p.g>=floor+p.instrumentOffer&&(!targetOnly||p.plan.carry==='Malzahar')){
     let tier=p.instrumentOffer;p.g-=tier;p.mem.instruments=(p.mem.instruments||0)|1<<tier;
     p.quest.instruments++;p.instrumentOffer=0;
     if(g.log&&p.i===0)g.log.push({round:p.stage,orb:'instrument',reward:String(tier)})
   }
   for(let k of shop)if(U[k].gate&&!p.own[k])p.skip.add(k)
 }
 function roll(g,p,t,limit,style,r,targets=null){
   if(p.mem.closed)return;
   let n=0,phase=Math.floor(t/10);
   while(n++<70&&(p.free>0||p.g>=limit+p.price+1)){
     if(targets&&!targets.some(([k,goal])=>(p.own[k]||0)<goal&&p.g-limit>=U[k].cost+(p.free?0:p.price)))break;
     if(p.free>0)p.free--;else p.g-=p.price;
     p.quest.roll++;if(p.mem.code)ev.signal(g,p,'R');
     let shop=freeShop(g,p,r);p.shop=shop;
     buyShop(g,p,shop,limit,style,phase,targets);
     if(p.aug.has('PrismaticTicket')&&r()<.45)p.free++;
     if(targets&&p.focus&&p.own[p.focus]>=p.aim&&p.hp>23)break;
     if(!targets&&p.plan.slow&&p.own[p.plan.carry]===9&&p.hp>25)break;
     if(!targets&&p.hp>=34&&n>=12&&style!=='max')break;
     if(!targets&&p.g<=limit+2&&!p.free)break;
   }
 }
 // Between turns a legal board must have room for every physical piece.
 // If a slot was lost or a temporary clone displaced a champion, liquidate
 // the cheapest expendable bench piece and account for cards and gold.
 function trimBench(g,p){
   let n=-p.line.length-p.bench;
   for(let k in p.own)n+=S.copies(p.own[k]);
   if(n<=0)return;
   if(p.aug.has('DoubleTrouble')){
      let spare=Math.max(0,p.lv+p.extra-sum(p.line.map(k=>load(p,k))));
      n-=Math.min(spare,p.line.filter(k=>space(k)===1&&S.copies(p.own[k])>1).length)
   }
   while(n>0){
     let list=Object.keys(p.own).filter(k=>!p.line.includes(k)&&!p.locked.includes(k));
     const val=k=>boardValue(p,k)+(k===p.focus?10:0)+(k===p.plan.carry?8:0);
     list.sort((a,b)=>val(a)-val(b));
     let k=list[0];
     if(!k){
       k=p.line.filter(k=>S.copies(p.own[k])>1).sort((a,b)=>val(a)-val(b))[0];
       if(!k)break;
       const take=p.own[k]%3===0?3:1;
       p.own[k]-=take;g.pool[k]+=take;p.g+=U[k].cost*take-Number(take===3&&U[k].cost>1);n--
     }else{
       n-=S.copies(p.own[k]);p.g+=release(g,p,k)
     }
     if(g.log&&p.i===0)g.log.push({round:p.stage,orb:'benchSale',reward:k});
     if(p.mem.code)ev.signal(g,p,'S')
   }
 }
 function snapshot(g,p,t,shop){
   // A replay checkpoint is captured before the automated buyer. It consumes no RNG.
   let s=S.base(),stage=Math.floor(t/10)+'-'+t%10;
   let held={},opp=g.players.filter(x=>x.alive&&x.i!==p.i);
   for(let id of ids){
      let n=0;for(let o of opp)n+=o.own[id]||0;
      if(n>0)held[id]=n;
   }
   let line=Object.keys(p.own).map(id=>({id,n:p.own[id],on:p.line.includes(id),items:(p.eq[id]||[]).slice()}));
   let params={stage,ledger:S.ledger.store(p),shopOff:!!p.mem.closed,positions:Object.fromEntries(p.line.filter(k=>p.positions[k]!==undefined).map(k=>[k,p.positions[k]])),level:p.lv,xp:p.lv>=10?0:p.xp,cap:Math.max(10,p.lv),gold:Math.min(300,p.g),hp:p.hp,alive:opp.length+1,
     streak:p.streak,units:line,shop:shop.slice(),parts:p.parts.slice(0,14),gear:p.items.filter(k=>!D.parts.includes(k)).slice(0,10),held,
     augs:[...p.aug].filter(Aug).slice(0,5),collab:p.links,quest:p.prism,sona:p.sona,unlocked:[...p.unlocked],pending:p.queue[0]||'',
     small:Math.min(9,p.small),dupes:Math.min(9,p.dupes),free:Math.min(60,p.free),extra:p.extra-(p.aug.has('CursedCrown')?2:0),bench:p.bench,interestOverride:p.cap,rollPrice:p.price,
     penalty:Math.round(g.penalty*100),focus:p.focus,aim:p.focus?[0,1,3,9].indexOf(p.aim):0,encounter:g.enc||'ordinary',
     popular:[...p.unlocked].filter(k=>g.open[k]>=4),skipped:[...p.skip].filter(k=>!p.own[k]),
     rivalHP:opp.map(x=>x.hp),title:'模擬分支 · '+stage,
     notes:'模擬回合，尚未買牌。起始參考 '+p.plan.name+'。保留站位、當前商店、已知場外牌數與已發生的任務進度。對手、未揭露掉落、隨機商店與後續事件會重新抽樣。'};
   const shown=Object.fromEntries([21,32,42].filter(round=>round<=t).map(round=>[round,g.tiers[round]]));
   if(Object.keys(shown).length)params.ledger.tiers=shown;
   if(sets.indexOf(p.plan)>=0)params.ledger.route=sets.indexOf(p.plan);
   if(g.enc==='star'&&t<=46&&p.mem.star)params.ledger.star=p.mem.star;
   if(g.enc==='income'&&t>=21)params.ledger.incomeRate=g.incomeRate;
   if(p.instrumentOffer)params.ledger.instrumentOffer=p.instrumentOffer;
   if(params.pending&&params.shop.includes(params.pending))params.pending='';
   if(params.aim===-1)params.aim=0;
   return S.checked(Object.assign(s,params))
 }
 const phaseTurns=[21,32,42,51],moves=['normal','tempo','greed','reroll','pressure','streak'];
 const portals=['superstar','orb','forge','scuttle','ordinary'];
 function policySlot(enc){const i=portals.indexOf(enc);return i<0?4:i}
 function context(p,t){
   const hp=p.hp>(t===21?95:t===32?78:t===42?55:34);
   return 6*Number(!!p.plan.slow)+3*Number(hp)+(p.g<20?0:p.g<48?1:2)
 }
 function decide(g,p,t,team,log){
   const j=phaseTurns.indexOf(t);
   if(j<0||!team)return;
   const c=context(p,t),a=team.pick(j,c,p.i,p);
   if(a!==undefined&&a>=0)p.style=moves[a];
   if(log&&p.i===0)log.push({round:t,orb:'policy',reward:p.style,state:c})
 }
 function agent(policy){return {pick:(j,c)=>policy.play[j][c]}}
 function scout(g,p){
   let seen={};
   for(let o of g.players)if(o.alive&&o!==p)for(let k in o.own)seen[k]=(seen[k]||0)+o.own[k];
   return seen
 }
 function recordOrder(p,order){
   p.order=order;p.style=order.econ;
   if(!p.manualSide){
     p.planSide=({aggressive:'A',defend:'B',loss:'B'})[order.td]||'';
     p.cashAt=({aggressive:100,defend:150,loss:300,stack:500})[order.td]
   }
 }
 function control(g,p,t){
   let change=t===26||t===32||t===41||t===51;
   if(!p.order||change||t===21||t%10===5||t>=61&&t%10===1){
     const seen=scout(g,p);
     if(change&&!p.fixedPlan){
       let k=p.coach.swap(p,t,seen);
       if(p.plan!==sets[k])p.change++;
       p.plan=sets[k]
     }
     const carry=p.plan.carry;
     recordOrder(p,p.coach.turn(p,t,(seen[carry]||0)/D.pool[U[carry].tier]))
   }
 }
 function tryCode(g,p,r){
   if(!p.mem.code||p.mem.closed)return;
   // Complete as many attainable inputs as possible using actual actions.
   // Never pay for a refresh or XP twice, or sell a protected unit.
   for(let limit=0;limit<15&&p.mem.code;limit++){
     let c=p.mem.code,action=c.match[c.at];
     if(action==='X'){
       if(p.lv>=10){ev.signal(g,p,'');continue}
       let fee=p.aug.has('UpwardMobility')?3:4;if(p.g<fee)break;
       p.g-=fee;xp(p,p.aug.has('LevelUp')?6:4);ev.signal(g,p,'X')
     }else if(action==='B'){
       let count=0;for(let j in p.own)count+=S.copies(p.own[j]);
       let keys=(p.offered||[]).filter(k=>(p.own[k]||0)<9&&p.g>=U[k].cost&&S.copies((p.own[k]||0)+1)-S.copies(p.own[k]||0)+count<=p.bench+p.line.length);
       let price=k=>U[k].cost-.8*p.plan.team.includes(k)-.6*(p.own[k]===2);
       keys.sort((a,b)=>price(a)-price(b));if(!keys.length||!purchase(g,p,keys[0]))break
     }else if(action==='R'){
       if(p.free>0)p.free--;else if(p.g>=p.price)p.g-=p.price;else break;
       p.quest.roll++;p.shop=freeShop(g,p,r);
       if(p.aug.has('PrismaticTicket')&&r()<.45)p.free++;
       ev.signal(g,p,'R')
     }else if(action==='S'){
       let key=Object.keys(p.own).filter(k=>p.own[k]===1&&!p.line.includes(k)&&!p.eq[k]?.length&&k!==p.focus&&!p.locked.includes(k)&&k!==p.plan.carry).sort((a,b)=>boardValue(p,a)-boardValue(p,b))[0];
       if(!key)break;p.g+=release(g,p,key);ev.signal(g,p,'S')
     }else break
   }
 }
 function manage(g,p,t,r){
   let a=Math.floor(t/10),sty=p.style;
   if(!p.directed&&(p.hp<=23||a>=5))sty='normal';
   if(!p.coach&&sty==='pivot'&&p.change===0){p.change++;p.style='normal'}
   else if(!p.coach&&(t===26||t===32||t===41||t===51))recomputePlan(p,g,r);
   let shop=p.mem.closed?[]:freeShop(g,p,r);p.shop=shop;
   if(p.coach){control(g,p,t);sty=p.style}
   trimBench(g,p);
   if(g.capture&&p.i===0){
     try{g.capture.push({t,s:snapshot(g,p,t,shop)})}catch(e){g.capture.push({t,error:e.message})}
   }
   if(p.mem.code){tryCode(g,p,r);shop=p.offered?.slice()||[]}
   buyShop(g,p,shop,0,sty,a);
   let slow=(p.plan.slow||sty==='reroll')&&p.own[p.plan.carry]!==9;
   let goal=t<21?3:t<25?4:t<32?5:t<35?6:t<42?7:t<52?8:t<63?9:10;
   if(sty==='tempo'&&t>=23&&t<53&&(t<41||p.directed))goal=minLevel(goal);
   function minLevel(n){return Math.min(10,n+1)}
   if(slow&&p.hp>20&&a<=4)goal=Math.min(goal,p.plan.slow?p.plan.lv:7);
   let keep=sty==='tempo'?10:sty==='greed'||sty==='streak'?50:24;
   if(sty==='rush'){slow=false;goal=Math.min(10,goal+1);keep=t<32?16:t<52?26:10}
   if(sty==='protect'){keep=48;goal=Math.min(goal,p.plan.lv)}
   if(sty==='stabilize')keep=p.streak<=-2||p.hp<=50?8:25;
   let fee=p.aug.has('UpwardMobility')?3:4,step=p.aug.has('LevelUp')?6:4;
   if(t>=21&&p.lv<10){
     let cost=Math.ceil((xpTo(p)-p.xp)/step)*fee;
     if(p.lv<goal&&p.g>=cost&&(p.g-cost>=(t<=25&&sty!=='streak'&&sty!=='greed'?0:keep)||p.hp<38&&p.g>=cost||p.lv<=4&&a>=3)
        ||(!slow&&p.g-cost>=50)){
       p.g-=cost;xp(p,cost/fee*step);if(p.mem.code)for(let j=0;j<cost/fee;j++)ev.signal(g,p,'X');
     }else if(!slow&&p.g>50+fee&&p.lv<goal+1){
       let clicks=Math.floor((p.g-50)/fee);p.g-=clicks*fee;xp(p,clicks*step);if(p.mem.code)for(let j=0;j<clicks;j++)ev.signal(g,p,'X');
     }
   }
   let floor=p.hp<=19?0:p.hp<=31?10:slow&&p.lv>=p.plan.lv?50:sty==='tempo'&&a>=3?30:p.lv>=8?40:Infinity;
   if(sty==='pressure'&&t>=21)floor=p.hp>50?23:p.hp>24?12:0;
   if(sty==='greed'&&p.directed&&p.hp>24)floor=Math.max(50,floor);
   if(sty==='max')floor=0;
   if(sty==='rush')floor=p.lv>=9?20:p.hp<=31?12:Infinity;
   if(sty==='stabilize')floor=p.hp<=28?0:p.streak<=-2||p.hp<=50?18:a>=4?32:46;
   if(sty==='protect')floor=50;
   if((p.hp<=14||a>=6)&&sty!=='protect')floor=0;
   ev.level(g,p,r);
   if(p.free||p.g>floor+2)roll(g,p,t,Math.min(floor,Math.max(0,p.g-(p.free?5:0))),sty,r);
   if(sty==='unlock'&&t<24&&p.quest.roll<4&&p.g>=9)roll(g,p,t,p.g-8,sty,r);
   p.aimLoss=sty==='streak'&&a<=2&&t<=26&&p.hp>54&&p.streak<=0;
   arrange(p,r,p.aimLoss);
   // Recycle a bench when the intended lineup changes; items only move on sale.
   for(let k in p.own){
     if(p.line.includes(k)||k===p.focus||p.plan.team.includes(k))continue;
     let n=p.own[k],cost=U[k].cost,canInterest=p.g<10*p.cap&&p.g%10+cost>=10;
     if(!p.locked.includes(k)&&((n===1&&sty!=='pairs'&&p.order?.shop!=='keep'&&canInterest)||p.order?.shop==='liquid'&&n===1||a>=4&&(n===1||p.eq[k]?.length)&&p.line.length>=p.lv-1)){p.g+=release(g,p,k);if(p.mem.code)ev.signal(g,p,'S')}
   }
   placeGear(p,!(p.aimLoss||sty==='greed'&&a<4));build(p);trimBench(g,p)
 }


 function init(s,opt,seed,stress=null){
   let t=+s.stage.replace('-',''),a=Math.floor(t/10),r=R(seed);
   if(!stress&&s.openRivals?.count>0&&t===11)stress={count:s.openRivals.count,route:s.openRivals.route};
   let g={pool:{...stock},open:{...blank},players:[],t,penalty:s.penalty/100,bank:{...blank},seed,versus:0,checks:0};
   g.enc=s.encounter==='random'?ev.drawEncounter(R(seed^912734)):s.encounter;
   let h=player(0,sets[opt.route],s,r),p0=opt.p;
   g.players.push(h);
   Object.assign(h,{lv:p0.lvl,xp:p0.lc.xp,g:p0.cash,hp:s.hp+p0.lc.heal,streak:s.streak,free:p0.lc.free,focus:opt.focus,aim:opt.aim,
     cap:S.icap(s),price:s.rollPrice,bench:s.bench,extra:s.extra+(s.augs.includes('CursedCrown')?2:0),
     aug:new Set(s.augs),style:opt.style,own:{...p0.q},line:p0.line.slice(),skip:new Set(s.skipped),sona:s.sona,prism:s.quest,
     power:s.augs.filter(k=>!patchEffects[k]).length*.07+Math.max(0,(t>=42?3:t>=32?2:t>=21?1:0)-s.augs.length-(opt.aug?1:0))*.05});
   for(let id in h.own)g.pool[id]-=h.own[id];
   for(let id of S.available(s))mark(g,h,id,false);
   for(let id of s.popular)g.open[id]=Math.max(4,g.open[id]);
   if(s.pending)h.queue.push(s.pending);
   for(let id of s.shop)if(U[id].gate&&!h.own[id])h.skip.add(id);
   for(let [k,v] of Object.entries(s.held)){g.pool[k]-=v;g.bank[k]+=v}
   h.offered=s.shop.slice();
   for(let key of p0.buy){let j=h.offered.indexOf(key);if(j>=0)h.offered.splice(j,1)}
   for(let j=h.offered.length-1;j>=0;j--){let key=h.offered[j];if(g.pool[key]>0)g.pool[key]--;else h.offered.splice(j,1)}
   for(let [tier,n] of Object.entries(s.outside)){
     let list=poolIds[tier].filter(k=>!s.held[k]&&k!==h.focus&&(!U[k].gate||h.unlocked.has(k))&&h.own[k]!==9);
     let j=0;
     while(n>0&&list.length){
       let k=list[j%list.length];
       if(g.pool[k]>0){g.pool[k]--;g.bank[k]++;n--;j++}else list.splice(j%list.length,1)
     }
   }
   if(opt.hold){
     h.eq=Object.fromEntries(s.units.map(u=>[u.id,u.items.slice()]));h.items=s.gear.slice();h.parts=s.parts.slice();
   }else{
     h.eq=Object.fromEntries(Object.entries(opt.gear.eq).map(([k,v])=>[k,v.slice()]));
     h.items=opt.gear.gear.slice();h.parts=opt.gear.parts.slice();h.extra+=opt.gear.plan.filter(x=>!x.id).length;
   }
   h.positions={...opt.positions};
   h.prism=s.quest.slice();ev.start(g,s);ev.init(h,g);h.shop=s.shop.slice();h.refreshed=!s.shopOff&&h.shop.length>0;
   h.small=s.small-(p0.dup?.small||0);h.dupes=s.dupes-(p0.dup?.big||0);h.mem.closed=s.shopOff;
   for(let k of h.aug)h.mem.augAt[k]=t;
   if(h.aug.has('NoScoutNoPivot'))h.locked=s.units.filter(u=>u.on).map(u=>u.id);
   S.ledger.restore(h,s.ledger);
   if(s.ledger?.star&&g.pool[s.ledger.star]>0){
      h.mem.star=s.ledger.star;g.pool[h.mem.star]--;h.reserve=[h.mem.star]
   }
   if(s.ledger?.incomeRate)g.incomeRate=s.ledger.incomeRate;
   if(s.ledger?.instrumentOffer)h.instrumentOffer=s.ledger.instrumentOffer;
   if(t>11){
     ev.resume(h,s,t);
     if(h.lv>s.level){
       h.mem.lastLv=s.level;ev.level(g,h,R(seed^794613));
       if(h.mem.code)for(let i=0;i<p0.lc.cost/(h.aug.has('UpwardMobility')?3:4);i++)ev.signal(g,h,'X')
     }
     for(let key of p0.buy){h.skip.delete(key);ev.bought(g,h,key);if(h.mem.code)ev.signal(g,h,'B')}
   }
   if(opt.aug)ev.apply(g,h,opt.aug,R(seed^93371));
   if(h.aug.has('CraftedCrafting')&&!opt.hold)h.free+=opt.gear.plan.filter(o=>o.craft).length*2;
   // Public snapshot lacks other players' exact boards. Sample coherent rosters
   // from templates; observations in bank relate to these players, never twice.
   for(let i=1;i<s.alive;i++){
     let o=R(seed^Math.imul(i,789221));
     let plan=pick(sets,o),p=player(i,plan,s,o);
     let base=t<12?1:t<14?2:t<21?3:t<25?4:t<32?5:t<35?6:t<42?7:t<52?8:9;
     p.lv=clamp(base+(t>=21&&o()<.33?-1:0)+(t>=35&&o()<.2?1:0),1,10);
     if(plan.slow&&a>=3&&a<=4)p.lv=Math.min(p.lv,plan.lv);
     p.cheap=g.enc==='cheap';p.xp=2*Math.floor(o()*(xpTo(p)||0)*.44);
     p.g=Math.round((t<21?0:t<25?7:t<32?23:a===3?39:a===4?28:18)*(.52+o()));
     p.hp=clamp(Math.round(([0,100,94,76,55,36,22,11,5][a]||10)+(o()-.5)*Math.min(52,(a-1)*19)),3,100);
     if(s.rivalHP?.[i-1])p.hp=s.rivalHP[i-1];
     p.streak=t>=25?Math.floor(o()*7)-3:0;
     p.style=pick(['normal','normal','tempo','greed','streak','normal','reroll'],o);
     p.power=(t>=42?3:t>=32?2:t>=21?1:0)*.05+s.pressure*.042+(o()-.5)*.10;
     // Counterfactual sensitivity scenarios for the separate offline audit.
     // Change only starting preferences, allowing the same subsequent pivots.
     if(stress&&t===11&&i<=stress.count)p.plan=plan=sets[stress.route];
     if(stress?.symmetry&&t===11){p.style='normal';p.power=0}
     let list=plan.team.slice().sort((a,b)=>U[a].cost-U[b].cost),filler=defaultTiers[Math.max(1,Math.min(4,a-1))];
     let left=p.lv;
     // Keep sampled boards feasible for the shop odds of the snapshot.
     // Cap rarity and total sunk gold. In particular 2-star legendaries
     // should be rare on level 7-8 before stage 5.
     let high=0,legend=0,fund=Math.floor(([0,4,9,24,43,63,83,95,110][a]+(t%10)*1.6)*(.78+.43*o()));
     if(t>=12){
       for(let j=0;j<54&&left>0;j++){
         let k=j<list.length?list[j]:pick(filler,o);
         if(space(k)>left||p.own[k]||g.pool[k]+g.bank[k]<=0)continue;
         let u=U[k];
         if(u.cost>1&&a===1||u.cost>=4&&p.lv<6||u.cost>=5&&p.lv<7||u.gate&&u.gate[0]>p.lv||u.gate&&a<3||u.cost>5&&a<5)continue;
         if(u.tier===5&&(legend>=(p.lv<8?1:p.lv===8?2:4)||o()>(p.lv<8?.085:p.lv===8?.28:.74)))continue;
         if(u.tier===4&&(high>=(p.lv<=6?1:p.lv===7?2:5)||o()>(p.lv<=6?.15:p.lv===7?.39:.84)))continue;
         if(j<list.length&&o()>(.24+.13*a))continue;
         let prob=clamp((a-1)*.226-(u.cost-2)*.164,.03,.83);
         if(u.tier===5)prob=p.lv<8?0:p.lv===8?(a>=5?.065:.008):a>=6?.53:.21;
         if(u.tier===4)prob=p.lv<=6?.012:p.lv===7?.06:p.lv===8&&a<5?.245:.53;
         let n=o()<prob?3:1;
         if(u.cost<=3&&plan.slow&&k===plan.carry&&a>=4&&o()<.56)n=9;
         if(n*u.cost+Math.max(0,left-1)>fund)n=1;
         if(fund<u.cost&&j<list.length)continue;
         n=Math.min(n,g.pool[k]+g.bank[k]);fund-=n*u.cost;
         if(u.tier===5)legend++;if(u.tier===4)high++;
         let from=Math.min(g.bank[k],n);g.bank[k]-=from;g.pool[k]-=n-from;
         p.own[k]=n;left-=space(k);if(u.gate)mark(g,p,k,false)
       }
     }
     ev.init(p,g);arrange(p,o);
     if(t>=21){
       let count=(a===2?1:a===3?3:a===4?5:a===5?7:9)+(o()<.3?1:0);
       for(let j=0;j<count;j++){
         let k=p.line.filter(x=>(p.eq[x]?.length||0)<3&&!(p.eq[x]||[]).some(it=>it.endsWith('ThiefsGloves'))).sort((a,b)=>boardValue(p,b)-boardValue(p,a))[0];
         if(!k)break;
         let eq=p.eq[k]||(p.eq[k]=[]),options=U[k].sets[0]?.[0]||Object.keys(U[k].gear);
         let it=options[eq.length]||pick(options,o);
         if(it&&!(it.endsWith('ThiefsGloves')&&eq.length))eq.push(it)
       }
     }
     g.players.push(p)
   }
   // The remainder of observed cards is assigned to unknown rival benches.
   let j=1;
   for(let k of ids)while(g.bank[k]>0){
     let p=g.players[j];if(!p.reserve)p.reserve=[];
     p.reserve.push(k);g.bank[k]--;j=j%(s.alive-1)+1;
   }
   return g
 }
 function check(g){
   let total={...g.pool};
   for(let p of g.players)if(p.alive){
     if(!Number.isFinite(p.hp)||!Number.isFinite(p.xp)||p.army?.some(f=>![f.attack,f.h,f.scale,f.speed].every(Number.isFinite)))throw Error('無效戰鬥數值 '+p.i);
     if(!Number.isFinite(p.g)||p.g<0)throw Error('負金錢 '+p.i+' '+p.g);
     if(p.line.some(k=>!p.own[k]))throw Error('上場英雄遺失');
     if(sum(p.line.map(k=>load(p,k)))+Object.keys(p.twins||{}).length>Math.max(1,p.lv+p.extra))throw Error('人口溢出');
     for(let k in p.own){if(!(p.own[k]>0&&p.own[k]<=9))throw Error('張數越界');total[k]+=p.own[k]}
     for(let k of p.reserve||[])total[k]++;
     for(let k of p.offered||[])total[k]++;
   }
   for(let k of ids)if(total[k]!==stock[k]||g.pool[k]<0)throw Error('牌庫不守恆 '+k+' '+total[k]+' '+g.pool[k]);
   g.checks++;
 }
 function settle(g,p,t,won,loss,damage,casts,kills,hits){
   let a=Math.floor(t/10);
   if(!won)p.hp-=loss*(p.aug.has('CursedCrown')?2:1);
   p.streak=won?Math.max(p.streak,0)+1:Math.min(p.streak,0)-1;
   if(won){p.g++;if(p.aug.has('Steamroll'))p.free++}
   if(!won&&p.aug.has('CalculatedLoss')){p.g+=2;p.free++}
   ev.bands.collect(g,p,t,won,damage,kills,hits||{casts},loss,R(g.seed^Math.imul(106919,t+117*p.i)));
   openGates(g,p,t,true,won,damage,casts,kills,hits);
   if(p.aug.has('PatientStudy'))xp(p,won?2:3);
   let bench=0;for(let k in p.own)bench+=S.copies(p.own[k]);bench-=p.line.length;if(p.twins)for(let id of Object.keys(p.twins))if(p.own[id]!==9)bench--;
   if(p.aug.has('ClearMind')&&bench===0||p.aug.has('ClutteredMind')&&bench>=p.bench)xp(p,3);
   if((p.aug.has('Slammin')||p.aug.has('SlamminPlus'))&&!p.parts.length&&!p.items.length)xp(p,2);
   

 }
 function endRound(p,t){
   if(t>=21&&t%10===4)return;
   let a=Math.floor(t/10),earn=Math.min(p.cap,Math.floor(p.g/10));
   if(p.line.includes('Xayah'))p.quest.interest+=earn;
   if(p.aug.has('InvestmentStrategy'))p.stackHealth+=10*earn;
   if(p.aug.has('InvestmentStrategyI'))p.stackHealth+=8*earn;
   p.mem.invest+=earn;p.g+=earn+S.streakGold(p.streak);
 }
 function startRound(p,t){
   if(t%10===4&&t>=21)return;
   if(t>12)xp(p,2);
   p.g+=t<=13?2:t===14?3:t===21?4:5;
   if(isPvP(t)){
     if(p.aug.has('Hustler'))p.g+=3;
     if(p.aug.has('LateGameScaling'))xp(p,2)
   }
   if(p.aug.has('TradeSector')||p.aug.has('TradeSectorPlus'))p.free++;
   if(p.aug.has('CommerceCore'))p.free+=3;
   if(p.aug.has('InvestedPlus')||p.aug.has('InvestedPlusPlus'))p.free+=clamp(Math.floor((p.g-50)/10),0,3);
   if(t%10===1&&(p.aug.has('Epoch')||p.aug.has('EpochPlus'))){xp(p,p.aug.has('Epoch')?4:8);p.free+=3}
 }
 function match(g,a,b,t,r,ghost,full){
   let a0=a.hp,b0=b.hp,sg=Math.floor(t/10),d;
   if(full||a.i===0||b.i===0||sg>=6){
     const combatLog=g.capture&&(a.i===0||!ghost&&b.i===0)?[]:null;
     d=battle(a,b,r,combatLog,D.sim);
     if(combatLog){
       const side=a.i===0?0:1;
       (g.capture.fights??=[]).push({t,side,rival:1+(side?a.i:b.i),ghost,won:(d[0]>0)===(side===0),
         survivors:d[1],seconds:combatLog.seconds||0,summary:combatLog.summary||[],events:combatLog.slice()})
     }
   }else{
     let q=Math.log((a.force+5)/(b.force+5))+(r()+r()+r()-1.5)*.46;
     let sign=q>0?1:-1,survive=clamp(1+Math.round(Math.abs(q)*6),1,Math.max(1,(q>0?a:b).line.length));
     d=[sign,survive,a.force*1.2,b.force*1.2,Math.floor(a.line.length*1.7),Math.floor(b.line.length*1.7)]
   }
   let loss=baseDamage[sg]+d[1],aWon=d[0]>0;
   let killsA=d[6]?.details?(d[6].kills||0):Math.max(0,b.line.length-(aWon?0:d[1])),killsB=d[7]?.details?(d[7].kills||0):Math.max(0,a.line.length-(aWon?d[1]:0));
   settle(g,a,t,aWon,loss,d[2],d[4],killsA,d[6]);
   if(!ghost)settle(g,b,t,!aWon,loss,d[3],d[5],killsB,d[7]);
   ev.post(g,a,t,aWon,d[2],d[4],killsA,{playerLoss:loss,...(d[6]||{}),taken:d[3]},b,R(g.seed^Math.imul(480131,t+a.i*10)));
   if(!ghost){ev.post(g,b,t,!aWon,d[3],d[5],killsB,{playerLoss:loss,...(d[7]||{}),taken:d[2]},a,R(g.seed^Math.imul(480131,t+b.i*10)));a.last=b.i;b.last=a.i}
   if(a.i===0||!ghost&&b.i===0){
     let h=g.players[0];g.versus++;
     if(g.versus===1){g.firstWon=a.i===0?aWon:!aWon;g.firstDamage=(a.i===0?a0:b0)-h.hp}
   }
 }
 function run(s,opt,seed,full=false,verify=false,trace=false,capture=null,stress=null){
   let g=init(s,opt,seed,stress),h=g.players[0],live=g.players.slice(),history=[],place=0;
   g.capture=capture;if(trace)g.log=[];let root=rounds.indexOf(g.t);
   let league=stress?.league,net=opt.net&&D.policy?agent(D.policy):null;
   if(league){for(let p of g.players){p.plan=sets[league.open(p.i,g.enc)];p.style='normal';p.power=0;p.directed=true}}
   let duel=stress?.duel;
   if(duel){
      for(let i=0;i<2;i++){
        let player=g.players[i],opt=duel.options[i];
        player.directed=!!opt.net;player.power=0;player.style=opt.net?'normal':opt.style;
        player.plan=sets[opt.net?D.policy.routes[policySlot(g.enc)]:opt.route]
      }
      net=null
   }
   if(net){h.directed=true;h.style='normal';if(g.t===11&&!opt.fixedOpening)h.plan=sets[D.policy.routes[policySlot(g.enc)]]}
   const bots=stress?.bots;
   for(let p of g.players){
     let ctrl=bots?.[p.i];
     if(ctrl?.reference){
       let ref=ctrl.reference;p.power=0;p.style=ref.net?'normal':ref.style;p.directed=!!ref.net;
       p.plan=sets[ref.net?D.policy.routes[policySlot(g.enc)]:ref.route];if(ref.net)p.reference=agent(D.policy);
     }
     if(ctrl?.bot||p===h&&opt.rl&&D.trained){
       p.coach=ctrl?.bot||coach.bot(D.trained,{log:g.log?((round,orb,reward)=>g.log.push({round,orb,reward})):null});
       p.style='normal';p.directed=true;p.fixedPlan=!!(ctrl?.fixedPlan||opt.fixedPlan&&p===h);
       if(g.t===11){
         p.power=0;
         let ri=ctrl?.open??(p===h&&opt.fixedOpening?opt.route:p.coach.open(g.enc,p.links));
         p.plan=sets[ri]
       }else if(p===h&&opt.order){
         recordOrder(p,opt.order);
         if(g.log)g.log.push({round:g.t,orb:'strategy',reward:Object.values(opt.order).join('/')})
       }
     }
   }
   if(g.log)g.log.push({round:g.t,orb:'encounter',reward:g.enc},{round:g.t,orb:'route',reward:h.plan.name});
   if(g.log&&opt.aug)g.log.push({round:g.t,orb:'augment',reward:opt.aug,offers:s.offers});
   if(root<0)throw Error('未知回合');
   if(verify)check(g);
   for(let ix=root;ix<rounds.length&&live.length>1;ix++){
     let t=rounds[ix],sg=Math.floor(t/10),carousel=sg>=2&&t%10===4,pvp=isPvP(t),code=(seed^Math.imul(t,538747))|0;
     let rr=R(code^397591),offset=Math.floor(rr()*live.length);
     if(ix!==root&&!carousel)for(let p of live){returnOffer(g,p);p.refreshed=false}
     for(let z=0;z<live.length;z++){
       let p=live[(z+offset)%live.length],r=R(code^Math.imul(p.i+1,0x72a6577));
       p.pre=p.hp;p.stage=t;g.live=live.length;
       if(ix!==root){startRound(p,t);ev.before(g,p,t,r)}
       if((t===21||t===32||t===42)&&ix!==root)ev.select(g,p,t,r);
       if(ix!==root)decide(g,p,t,p.reference||league||(duel?.options[p.i]?.net?agent(D.policy):p.i===0?net:null),g.log);
       if(ix===root){
         if(p===h&&p.instrumentOffer&&p.g>=p.instrumentOffer&&(p.plan.carry==='Malzahar'||p.line.includes('Malzahar'))&&p.g-p.instrumentOffer>=(opt.p.floor??0))buyShop(g,p,[],0,p.style,sg);
         if(p===h&&opt.p.floor!==null&&!s.shopOff){
           roll(g,p,t,opt.p.floor,p.style,r,opt.p.targets);
           arrange(p,r);placeGear(p,!opt.hold);
         }
         if(p===h&&p.style==='streak'&&t>=21&&t<=26&&p.hp>54)arrange(p,r,true);
         build(p)
       }else if(!carousel)manage(g,p,t,r);
       if(!pvp&&!carousel)openGates(g,p,t,false,false,0,0,0);
       if(!p.starter&&p.line.length)p.starter=p.line[0];

     }
     if(pvp){
       for(let p of live)ev.preCombat(g,p,t,R(code^Math.imul(10063,p.i+777)));
       let order=live.slice();
       for(let i=order.length-1;i>0;i--){let j=Math.floor(rr()*(i+1));[order[i],order[j]]=[order[j],order[i]]}
       for(let i=0;i+1<order.length;i+=2){
         let a=order[i];
         if(order[i+1].i===a.last&&i+2<order.length)[order[i+1],order[i+2]]=[order[i+2],order[i+1]];
         let b=order[i+1],r=R(code^(Math.min(a.i,b.i)*529+Math.max(a.i,b.i)*95257));
         match(g,a,b,t,r,false,full)
       }
       if(order.length%2===1){
         let a=order.at(-1),b=order[Math.floor(rr()*(order.length-1))];
         match(g,a,b,t,R(code^8277191),true,full)
       }
     }else for(let p of live)ev.drop(g,p,t,R(code^Math.imul(15+p.i,77537)));
     for(let p of live){
       if(t===11&&p.line.length)p.starter=p.line[0];
       if(g.enc==='superstar'&&t!==11&&!carousel&&++p.quest.combat%3===0){
         let id=p.starter;
         if(id&&(p.own[id]||0)<9&&g.pool[id]>0){
           let count=0;for(let k in p.own)count+=S.copies(p.own[k]);
           if(count<p.bench+p.line.length||S.copies((p.own[id]||0)+1)<S.copies(p.own[id]||0)){
             p.own[id]=(p.own[id]||0)+1;g.pool[id]--;if(g.log&&p.i===0)g.log.push({round:t,orb:'superstar',reward:id})
           }
         }
       }
       if(g.enc==='orb'&&p.hp<=40&&p.pre>40&&p.hp>0)ev.beat(g,p,t,R(code^((p.i+13)*38149)));

       endRound(p,t);
     }
     if(trace&&h.alive)history.push({t,hp:h.hp,lv:h.lv,g:h.g,streak:h.streak,alive:live.length,team:h.line.slice(),name:h.plan.name,open:h.unlocked.size});
     if(ix===root){g.rootHP=h.hp;g.rootCash=h.g}
     if(t===26){g.earlyHP=h.hp;g.earlyCash=h.g}
     let dead=live.filter(p=>p.hp<=0).sort((a,b)=>a.hp-b.hp||a.pre-b.pre||a.luck-b.luck);
     for(let p of dead){
       if(p===h)place=live.length;p.finish=live.length;
       p.alive=false;live=live.filter(x=>x!==p);returnOffer(g,p);
       for(let k in p.own)release(g,p,k);
       for(let k of p.reserve||[])g.pool[k]++;
       for(let k of p.unlocked)g.open[k]--;
     }
     if(verify)check(g);
   }
   if(live.length>1){
     live.sort((a,b)=>b.hp-a.hp||b.luck-a.luck);
     live.forEach((p,i)=>p.finish=i+1);if(h.alive)place=live.indexOf(h)+1;
   }
   if(!place)place=1;
   if(league)league.close(g.players.map(p=>p.finish||1));
   if(duel)duel.result=g.players.map(p=>p.finish||1);
   if(bots)stress.result=g.players.map(p=>p.finish||1);
   return {place,reward:place===1?1:0,firstWon:+!!g.firstWon,hp:g.rootHP,g:g.rootCash,earlyHP:g.earlyHP,earlyCash:g.earlyCash,turns:g.versus,history,checks:g.checks,events:g.log||[],high:[...g.high],tiers:g.tiers}
 }


 // Resolve the public-state decision BEFORE sampling a single future shop,
 // opponent, combat result or loot event. A fresh mid-game entry has no
 // inherited hidden state. Infer a route from the visible collection.
 function guide(s,short,override){
   if(!D.trained)return null;
   const t=+s.stage.replace('-',''),b=coach.bot(D.trained),available=S.available(s);
   let route=b.open(s.encounter,s.collab),seen=s.held,own=S.counts(s);
   if(t!==11){
     let fit=-Infinity;
     for(let [i,c] of sets.entries()){
       let carry=c.carry,stock=0;
       for(let k of c.team)if(own[k])stock+=1+.35*(star(own[k])-1)+.26*(s.units.find(u=>u.id===k)?.items.length||0);
       let score=stock+.61*Math.min(6,own[carry]||0)+2.5*(carry===s.focus)-1.5*(seen[carry]||0)/D.pool[U[carry].tier]-1.2*(!available.has(carry));
       if(score>fit){fit=score;route=i}
     }
   }
   if(s.ledger?.route!=null&&t>11)route=s.ledger.route;
   const p=player(0,sets[route],s,()=>0);
   Object.assign(p,{stage:t,own,lv:s.level,g:s.gold,xp:s.xp,hp:s.hp,streak:s.streak,free:s.free,
      aug:new Set(s.augs),focus:s.focus,line:s.units.filter(k=>k.on).map(k=>k.id),eq:S.equipped(s),parts:s.parts,items:s.gear,
      shop:s.shop,unlocked:available,sona:s.sona});
   ev.init(p,{links:s.collab,t,enc:s.encounter});S.ledger.restore(p,s.ledger);refreshTraits(p);
   if(override>=0)route=override;
   else if(t>11)route=b.swap(p,t,seen);
   p.plan=sets[route];
   const k=p.plan.carry,order=b.turn(p,t,(seen[k]||0)/D.pool[U[k].tier]);
   const ids=s.offers.filter(k=>D.effects[k]),aug=ids.length?b.augment(p,t,ids,ev.rate):'';
   let ranked=ids.length?b.augment(p,t,ids,ev.rate,true):[];
   let plan=short.best;
   if(t>11){
      // Project macro choices onto the legal bundles generated from this
      // actual shop. Only a candidate prior. All bundles can lose the search.
      const a=Math.floor(t/10),sty=order.econ;
      const slow=(p.plan.slow||sty==='reroll')&&own[k]!==9;
      let target=t<21?3:t<25?4:t<32?5:t<35?6:t<42?7:t<52?8:t<63?9:10;
      if(sty==='rush'||sty==='tempo'&&t>=23&&t<53)target=Math.min(10,target+1);
      if(slow&&sty!=='rush'&&p.hp>20&&a<=4)target=Math.min(target,p.plan.slow?p.plan.lv:7);
      if(sty==='protect')target=Math.min(target,p.plan.lv);
      let floor=p.hp<=19?0:p.hp<=31?10:slow&&p.lv>=p.plan.lv?50:sty==='tempo'&&a>=3?30:p.lv>=8?40:Infinity;
      if(sty==='pressure'&&t>=21)floor=p.hp>50?23:p.hp>24?12:0;
      if(sty==='greed'&&p.hp>24)floor=Math.max(50,floor);
      if(sty==='max')floor=0;
      if(sty==='rush')floor=p.lv>=9?20:p.hp<=31?12:Infinity;
      if(sty==='stabilize')floor=p.hp<=28?0:p.streak<=-2||p.hp<=50?18:a>=4?32:46;
      if(sty==='protect')floor=50;
      if((p.hp<=14||a>=6)&&sty!=='protect')floor=0;
      let grade=-Infinity;
      for(let x of short.all){
        let gold=x.cash,roll=x.floor===null?0:gold-x.floor;
        let score=-Math.abs(roll-Math.max(0,gold-floor))*.063+Math.max(-2,(x.grade-short.best.grade)*.19);
        for(let id of x.buy){
           let n=x.q[id]||0,cost=U[id].cost;
           score+=(id===k?1:0)+.39*p.plan.team.includes(id)+.85*(n===3||n===9)+.36*(n===2&&order.shop==='pairs')+.24*x.line.includes(id);
           if(order.shop==='interest'&&gold%10+cost>=10&&gold<50)score-=.76;
        }
        if(x.lvl>p.lv)score+=(x.lvl<=target&&(p.hp<38||gold>=18||sty==='tempo')?.71:-.7)*(x.lvl-p.lv);
        if(x.dup)score+=x.dup.id===k||p.hp<24?.52:-.3;
        if(x.floor!==null&&p.free)score+=.45;
        if(score>grade){grade=score;plan=x}
      }
   }
   return {route,order,aug,plan,hold:(order.items==='bank'&&t<=42&&p.hp>25&&!!(p.parts.length+p.items.length)),
     offers:ids.map((key,i)=>[key,ranked[i]]).sort((a,b)=>b[1]-a[1]).map(x=>x[0])}
 }

 function candidates(s,short){
   let ctx=S.makeContext(s),routes=S.setup(ctx,S.counts(s)),all=short.all,base=short.best,opts=[],seen=new Set();
   let offer=short.aug.filter(a=>patchEffects[a.id]).map(a=>a.id),gearMap=new Map();
   function add(p,style='normal',hold=false,mirror=false,aug=offer[0]||'',route=null){
     if(!p)return;
     let plan=route||S.compFit(ctx,p.q)[0],ri=sets.findIndex(c=>c.name===plan.name);
     let id=[p.lvl,p.buy.join(),p.floor,p.dup?.id,style,hold,mirror,aug,ri,p.custom].join('|');
     if(seen.has(id))return;seen.add(id);
     let key=p.lvl+p.line.join('/')+p.buy.join('/')+(p.dup?.id||'');
     if(!gearMap.has(key)){
       let gear=S.equipPlan(ctx,p),grid=S.position(ctx,p,gear.eq);
       gearMap.set(key,{gear,grid})
     }
     let {gear,grid}=gearMap.get(key),positions={};
     grid.forEach((k,i)=>{if(k)positions[k]=mirror?Math.floor(i/7)*7+6-i%7:i});
     let title=(p.lvl>s.level?'升'+p.lvl:'留'+p.lvl)+'等'+(p.floor==null?'不抽':p.floor?'抽到'+p.floor+'金':'抽到底')+' · '+labels[style]+(mirror?' · 鏡像':'')+(hold?' · 留散件':'');
     if(s.stage==='1-1')title=style==='pivot'?'開局 · '+plan.name:labels[style]+'開局';
     if(p.custom&&s.trial?.route>=0&&style!=='pivot')title+=' · '+plan.name;
     if(p.buy.length)title+=' · 買'+p.buy.map(k=>U[k].name).join('、');
     if(p.dup)title+=' · 複製'+U[p.dup.id].name;
     if(aug)title+=' · '+D.augs[aug][0];
     if(p.custom)title='自選 · '+title;
     opts.push({key:opts.length,title,style,p,hold,mirror,positions,gear,route:ri,focus:short.focus,aim:short.aim,aug})
   }
   add(base);
   const t=Number(s.stage.replace('-',''));
   let idle=all.find(p=>p.lvl===s.level&&!p.buy.length&&p.floor===null&&!p.dup)||all.find(p=>p.lvl===s.level&&p.floor===null);
   add(idle,'greed',!!s.parts.length);
   if(t<=26&&s.hp>54&&s.streak<=0)add(idle,'streak',!!(s.parts.length+s.gear.length));
   let fixed=all.filter(p=>p.floor===null);
   for(let lv of unique(fixed.map(p=>p.lvl))){
     let stay=fixed.find(p=>p.lvl===lv);
     add(stay);
     if(lv===base.lvl||lv===s.level)add(all.find(p=>p.lvl===lv&&p.floor===0));
     let partial=all.find(p=>p.lvl===lv&&p.floor>0&&p.paid>3);
     if(partial&&lv===base.lvl)add(partial)
   }
   if(t<43){
     add(base,'tempo');add(base,'reroll');
     if(!s.shopOff&&t<24)add(base,'unlock');
     let det=S.deterministic(ctx),q=S.counts(s),pair=det.filter(a=>a.buy.some(k=>q[k]===1&&a.q[k]===2)).sort((x,y)=>y.grade-x.grade)[0];
     if(pair)add({...pair,floor:null,targets:[]},'pairs')
   }
   if(base.line.length&&short.gear.plan.length)add(base,'normal',true);
   if(t>=21&&base.line.length>=3)add(base,'normal',false,true);
   if(t===11){
     // Compare all opening compositions. Only the starting shopping preferences
     // are committed. Reassessment on 2-6 and later still uses observed draws.
     for(let route of sets)if(route.name!==sets[opts[0].route].name)add(base,'pivot',false,false,offer[0]||'',route)
   }else if(t<56&&routes[1])add(base,'pivot',false,false,offer[0]||'',routes[1]);
   if(t>11){
     let det=S.deterministic(ctx).sort((x,y)=>y.grade-x.grade);
     // Short-term search discards most fixed buys before rolling. Re-open
     // alternatives with and without a duplicator in the terminal comparison.
     for(let start of det.slice(0,16))add({...start,floor:null,targets:[]});
     for(let use of [false,true]){
       let alt=det.find(p=>!!p.dup===use);
       if(alt)add({...alt,floor:null,targets:[]})
     }
   }
   for(let a of offer.slice(1))add(base,'normal',false,false,a);
   if(D.policy&&t<51){
     let index=portals.indexOf(s.encounter),route=D.policy.routes[index<0?4:index];
     let source=t===11?[base]:[base,idle,all.find(p=>p.floor===0)];
     for(let move of source){
       if(!move)continue;
       let prior=opts.length;
       add(move,'learned',false,false,offer[0]||'',t===11?sets[route]:null);
       if(opts.length>prior){
          let choice=opts.at(-1);choice.net=true;
          if(t===11)choice.title='自我對弈 · '+(index<0?'依奇遇起手':sets[route].name)
       }
     }
   }
   const prior=guide(s,short);
   function attach(o,ad){
     o.rl=true;o.order=ad.order;o.fixedOpening=!!o.p.custom&&s.trial?.route>=0;
     if(t===11)o.title=(o.p.custom?'自選 · ':'')+'整局模型 · '+sets[ad.route].name;
   }
   if(prior){
     const {route,plan,aug,hold}=prior;
     function learned(p,stow=hold,a=aug,flip=false,f=prior){
        if(!p)return;
        let count=opts.length;
        add(p,'rl',stow,flip,a,sets[f.route]);
        if(opts.length>count)attach(opts.at(-1),f)
     }
     learned(plan);
     if(opts.at(-1)?.rl)opts.at(-1).anchor=true;
     if(t===11){
       // Isolate the opening preference from learned future play. An
       // alternative start constrains only 1-1. Later pivots stay enabled.
       for(let i=0;i<sets.length;i++)if(i!==route){
          let prev=opts.length;
          learned(plan,hold,aug,false,{...prior,route:i});
          if(opts.length>prev)opts.at(-1).fixedOpening=true
       }
       // Keep the same economy, shopping and combat policy while testing
       // the opportunity cost of not changing the initial route.
       for(let o of opts.filter(v=>v.rl))opts.push({...o,key:opts.length,anchor:false,fixedOpening:true,fixedPlan:true,
          title:'全程留牌方向 · '+sets[o.route].name})
     }
     if(t>11){
       for(let a of offer)if(a!==aug)learned(plan,hold,a);
       learned(base,false);learned(idle,!!s.parts.length);
       if(s.parts.length+s.gear.length)learned(plan,!hold);
       if(t>=21&&plan.line.length>2)learned(plan,hold,aug,true);
       for(let lv of unique(fixed.map(p=>p.lvl)))learned(fixed.find(p=>p.lvl===lv));
       if(!s.shopOff)learned(all.find(p=>p.floor===0));
       const alt=routes.find(r=>r.name!==sets[route].name&&r.have.length>=2);
       if(alt){let f=guide(s,short,sets.findIndex(c=>c.name===alt.name));learned(plan,f.hold,f.aug,false,f)}
     }
   }
   if(s.trial){
     let t=s.trial,q=S.counts(s),lc=S.levelCost(s,t.lv),cash=s.gold-lc.cost;
     for(let k of t.buy){q[k]=(q[k]||0)+1;cash-=U[k].cost;if(q[k]>9||s.augs.includes('DuplicatorDeal')&&q[k]===9)throw Error('此局面無法再購買同一英雄。')}
     let opt=S.lineSearch(ctx,q,lc.lvl);
     if(!opt)throw Error('自選買牌使備戰區超出上限。');
     let p={...opt,lc,q,cash,buy:t.buy,lvl:lc.lvl,custom:true,floor:t.floor<0?null:t.floor};
     p.targets=S.basket(ctx,p,short.focus,short.aim,routes).map(b=>[b.id,b.goal]);
     const learned=t.style==='learned';
     const ri=portals.indexOf(s.encounter);
     const ai=t.style==='rl'&&guide(s,short,t.route);
     const defaultRoute=learned&&s.stage==='1-1'?sets[D.policy.routes[ri<0?4:ri]]:ai?sets[ai.route]:null;
     add(p,t.style,t.hold,t.mirror,t.aug||ai?.aug||offer[0]||'',sets[t.route]||defaultRoute);
     if(ai)attach(opts.at(-1),ai);
     if(learned){
       opts.at(-1).net=true;
       opts.at(-1).fixedOpening=t.route>=0;
     }
   }
   return opts
 }
 const ci=(wins,n)=>{
   let z=1.959964,z2=z*z,x=wins/n,c=(x+.5*z2/n)/(1+z2/n),e=z*Math.sqrt((x*(1-x)+z2/(4*n))/n)/(1+z2/n);
   return [Math.max(0,c-e),Math.min(1,c+e)]
 };
 function stats(a){
   let n=a.length,w=sum(a.map(o=>o.reward));
   return {n,w,win:w/n,ci:ci(w,n),top:a.filter(o=>o.place<=4).length/n,avg:sum(a.map(o=>o.place))/n,combat:sum(a.map(o=>o.firstWon))/n,
     g:sum(a.map(o=>o.g))/n,hp:sum(a.map(o=>o.hp))/n,earlyCash:sum(a.map(o=>o.earlyCash||0))/n,earlyHP:sum(a.map(o=>o.earlyHP||0))/n,
     hist:[1,2,3,4,5,6,7,8].map(k=>a.filter(o=>o.place===k).length)}
 }
 function paired(x,y){
   let diff=x.map((a,i)=>a.reward-y[i].reward),n=x.length,delta=sum(diff)/n;
   let se=Math.sqrt(sum(diff.map(d=>(d-delta)**2))/(Math.max(1,n-1)*n));
   return {delta,lo:clamp(delta-1.96*se,-1,1),hi:clamp(delta+1.96*se,-1,1),better:diff.filter(k=>k===1).length,worse:diff.filter(k=>k===-1).length,n}
 }
 // Generate and score tasks identically on one core, in a browser worker
 // pool or using the offline CLI. The search never reads the holdout.
 function *protocol(s,options,config={}){
   const {seed=180122,N=48,full=true,holdout=N}=config;
   if(!Number.isInteger(N)||N<2||N>32768||!Number.isInteger(holdout)||holdout<2||holdout>131072||!Number.isInteger(seed))throw Error('推演次數或亂數種子無效。');
   let runs=options.map(()=>[]),valid=options.map(()=>[]),count=0;
   const anchor=options.findIndex(o=>o.anchor),custom=options.findIndex(k=>k.p.custom);
   const statsWin=j=>sum(runs[j].map(z=>z.reward))/runs[j].length;
   const rank=arr=>arr.sort((a,b)=>statsWin(b)-statsWin(a)||Number(b===anchor)-Number(a===anchor)||a-b);
   const indices=options.map((_,i)=>i),initial=config.screen??Math.max(1,Math.ceil(N/2)),left=Math.min(4,indices.length);
   if(!Number.isInteger(initial)||initial<1||initial>N)throw Error('初選預算無效。');
   const total=initial*indices.length+(N-initial)*left;
   function* batch(ids,start,end,check=false){
      const width=check?Math.max(4,Math.min(24,Math.ceil((end-start)/12))):Math.max(1,Math.min(16,Math.ceil((end-start)/6)));
      let tasks=[];
      for(let begin=start;begin<end;begin+=width)for(let j of ids)tasks.push({j,begin,end:Math.min(begin+width,end),check});
      if(!tasks.length)return;
      let result=yield {tasks,step:check?'check':'search',start:check?0:count,total:check?ids.length*holdout:total};
      for(let task of tasks){
        let rows=result[task.j+'|'+task.begin];
        if(!rows||rows.length!==task.end-task.begin)throw Error('推演結果不完整。');
        (check?valid:runs)[task.j].push(...rows);count+=rows.length
      }
   }
   yield* batch(indices,0,initial);
   let keep=rank(indices.slice()).slice(0,left);
   if(anchor>=0&&!keep.includes(anchor))keep[left-1]=anchor;
   yield* batch(keep,initial,N);
   const finalists=rank(keep),winner=finalists[0],order=finalists.concat(rank(indices.filter(j=>!keep.includes(j))));
   const auditIds=unique([winner,0,anchor,custom].filter(k=>k>=0));
   yield* batch(auditIds,0,holdout,true);
   const x=valid[winner],y=valid[0];
   const summary=j=>({choice:options[j],stats:stats(valid[j]),vsBase:paired(valid[j],y),vsChosen:paired(valid[j],x)});
   const view=order.map(j=>({j,opt:options[j],...stats(runs[j]),final:keep.includes(j)}));
   return {best:options[winner],list:view,seed,full,check:stats(x),baseline:stats(y),diff:paired(x,y),trace:x[0].history,tracePlace:x[0].place,events:x[0].events,high:x[0].high,tiers:x[0].tiers,
     ...(custom<0?{}:{trialCheck:summary(custom)}),...(anchor<0?{}:{actorCheck:summary(anchor)}),
     total:count,auditIds,screen:initial,unsupported:s.offers.filter(k=>!patchEffects[k]),unsupportedOwned:s.augs.filter(k=>!patchEffects[k])}
 }
 function execute(s,options,config,task){
    let rows=[];
    const {seed=180122,full=true,verify=false}=config;
    for(let i=task.begin;i<task.end;i++){
      let trace=task.check&&i===0;
      const value=run(s,options[task.j],(seed+Math.imul(735221,i)+(task.check?1000000001:0))|0,full,verify,trace);
      if(trace)rows.push(value);
      else{
        const {place,reward,firstWon,hp,g,earlyHP,earlyCash}=value;
        rows.push({place,reward,firstWon,hp,g,earlyHP,earlyCash})
      }
    }
    return rows
 }
 function evaluate(s,short,config={},progress=()=>{}){
   const options=candidates(s,short),series=protocol(s,options,config);
   let phase=series.next();
   while(!phase.done){
     const {tasks,step,start,total}=phase.value,results={};let n=start;
     for(let q of tasks){
       results[q.j+'|'+q.begin]=execute(s,options,config,q);n+=q.end-q.begin;progress({step,n,total})
     }
     phase=series.next(results)
   }
   return phase.value
 }
 return {ev,coach,protocol,execute,guide,trimBench,tryCode,release,arrange,placeGear,fitPieces,freeShop,purchase,returnOffer,context,agent,portals,moves,evaluate,run,candidates,battle,init,check,profile,build,labels,patchEffects,ci,paired,stats,isPvP,rounds,baseDamage};
}
if(typeof module!=='undefined'&&module.exports)module.exports=Tour;
