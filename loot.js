'use strict';
// Public Set 19 reward structures, plus explicit approximations for unlisted
// within-package draws. Resource changes are applied by Events.reward.
function Loot(D,S,H){
 const {pick,choose,observed,grantUnit,parts,itemMap,defaultTiers}=H,U=D.units,I=D.items,T=D.traits;
 const {min,max,floor}=Math;
 const chaos=['g58','x64','r40','ThiefsGloves*3 remove','radiant g8 remove','l1*3 remove','sixdistinct','Spatula FryingPan choice*2','chaosegg anvil'];
 const expected=[
   ['g9','u4*2','choice*2 reforge*3','artifact','extra'],
   ['g15','s2 g5','anvil g3','p3','emblem*2'],
   ['g18','u5*2 g3','l1 g5','p2 complete','u5*3 d1']
 ];
 function dice(list,stage){
    const sum=list.reduce((t,n)=>t+n,0),triples=list[0]===list[1]&&list[1]===list[2];
    return expected[min(2,max(0,stage-2))][triples?4:sum<=8?0:sum<=11?1:sum<=15?2:3]
 }
 const beach=[
  {normal:[[75,'g1'],[10,'Taric'],[10,'Zoe'],[5,'tiny1']],special:[],cap:0},
  {normal:[[65,'g1'],[10,'Ashe'],[10,'Renekton'],[10,'g2'],[5,'s1']],special:[[100,'p1']],cap:1},
  {normal:[[50,'g1'],[20,'g2'],[15,'u2'],[5,'Syndra'],[5,'s1'],[5,'u3']],special:[[40,'p1'],[40,'Graves'],[20,'u4']],cap:2},
  {normal:[[40,'g2'],[20,'g1'],[15,'u3'],[10,'Graves'],[10,'u4'],[5,'s1']],special:[[44,'p1'],[17,'choice'],[17,'u5'],[11,'d1'],[11,'g5']],cap:2},
  {normal:[[50,'g2'],[15,'g3'],[10,'Graves'],[10,'g1'],[10,'u4'],[5,'s1']],special:[[40,'choice'],[20,'p1'],[20,'u5'],[20,'g8']],cap:2}
 ];
 function dig(p,t,hits,r){
   const a=min(6,max(2,floor(t/10))),row=beach[a-2],m=p.mem;
   if(m.beachStage!==a){m.beachStage=a;m.specialFinds=0}
   const keys=hits.details?hits.beachUnits||[]:p.line.filter(k=>U[k].traits.includes('BeachPop'));
   for(let key of new Set(keys)){
     if(r()>=.45)continue;
     let special=m.specialFinds<row.cap&&r()<(a-2)*.05;
     if(special)m.specialFinds++;
     m.clearance.push([special?'digSpecial':'dig',choose(special?row.special:row.normal,r)])
   }
 }
 const emblem=Object.fromEntries(Object.keys(I).filter(k=>I[k].trait).map(k=>[I[k].trait,k]));
 const matching={
   front:{Elise:['Frontman'],Kennen:['Bodyguard'],Kobuko:['Frontman'],Lillia:['Bodyguard'],Olaf:['Juggernaut'],Sett:['Frontman'],Taric:['Juggernaut']},
   back:{Bard:['Swiftstriker'],Briar:['Slayer'],Evelynn:['Renegade'],Malzahar:['Prodigy'],Senna:['Hitmaker'],Syndra:['Choreographer'],Viego:['Slayer']},
   star:{Gnar:['Pentakill'],Katarina:['Slayer','Classical'],Kayn:['Heartsteel','Slayer'],Neeko:['KDA','Prodigy'],Varus:['Rock'],Yunara:['IonicSpark','Swiftstriker'],Ziggs:['Arcanist','Hyperpop','Swiftstriker'],Zoe:['Arcanist','BeachPop']}
 };
 function match(g,p,r,type){
   const list=matching[type],n=type==='back'?1:3;
   const keys=Object.keys(list).filter(k=>U[k]&&g.pool[k]>=n);
   if(!keys.length){p.g+=3;return}
   const key=pick(keys,r),options=list[key].map(k=>emblem[k]).filter(Boolean);
   grantUnit(g,p,key,n);p.mem.last=key;
   if(options.length){let it=pick(options,r);p.mem.emblem=it;p.items.push(it)}
   return key
 }
 // One entry per unit. Encodings 11,12,13 indicate two stars; 21 is
 // three-star. Tables with rounding errors are normalized by choose().
 const reunion={
   10:[[8,[1,12,4]],[8,[1,1,12,3]],[1.5,[1,1,13]],[24.5,[1,2,3,4]],[13.5,[1,1,1,3,4]],[13.5,[11,3,4]],[13.5,[3,3,4]],[13.5,[2,2,3,3]],[4,[2,4,4]]],
   16:[[8,[1,1,2,13,4]],[3,[2,3,3,3,5]],[25,[1,2,2,3,4,4]],[11,[1,12,3,3,4]],[21,[1,1,3,3,4,4]],[11,[11,11,2,4,4]],[11,[1,12,3,3,4]],[10,[21,3,4]]]
 };
 const tribe={};
 for(let name of Object.keys(T))if(!T[name].unique){
    tribe[name]=defaultTiers.map(arr=>arr.filter(k=>U[k].traits.includes(name)))
 }
 function meet(g,p,v,r){
   const arr=choose(reunion[v],r);
   let eligible=Object.keys(tribe).filter(name=>arr.every(n=>tribe[name][n%10].length));
   if(!eligible.length){p.g+=v;return []}
   const name=pick(eligible,r),out=[];
   for(let n of arr){
     let opts=tribe[name][n%10],k=pick(opts,r),j=3**floor(n/10);
     out.push(k+(j>1?'*'+j:''))
   }
   observed(g,p,p.stage,'reunion',out.join(' '),r);return out
 }
 // Six consumable types. Keyed by champion; buffs disappear when sold.
 function boosts(p,r,n){
   const m=p.mem;
   if(!m.boosterPool)m.boosterPool=[0,1,2,3,4,5,0,1,2,3,4,5];
   else for(let k of p.line)if(p.eq[k]?.length){
     const role=p.aug.has(k+'19_HeroAugment')?D.hero[k]?.role||U[k].role:U[k].role;
     if(role==='Tank')m.boosterPool.push(0,2);
     else{
       if(role==='Caster')m.boosterPool.push(1);else m.boosterPool.push(5);
       if(U[k].damage!=='Attack')m.boosterPool.push(3);
       if(U[k].damage!=='Magic')m.boosterPool.push(4)
     }
   }
   const pending=m.pendingBoost??=[];
   for(let j=0;j<n;j++){
     if(!m.boosterPool.length)m.boosterPool.push(0,1,2,3,4,5);
     pending.push(m.boosterPool.splice(floor(r()*m.boosterPool.length),1)[0])
   }
 }
 function consume(p){
   let m=p.mem;
   if(m.masterwork){
     let options=[];
     for(let k of p.line)for(let [i,id] of (p.eq[k]||[]).entries())if(I['Radiant_'+id])options.push([k,i,itemMap[k][id]+.2*S.stars(p.own[k])+.25*(k===p.plan.carry)]);
     options.sort((a,b)=>b[2]-a[2]);
     for(let [k,i]of options){p.eq[k][i]='Radiant_'+p.eq[k][i];if(!--m.masterwork)break}
   }
   if(!m.pendingBoost?.length||!p.line.length)return;
   const score=(k,j)=>{
     const u=U[k],role=(p.aug.has(k+'19_HeroAugment')&&D.hero[k]?.role)||u.role;
     let v=[role==='Tank',role==='Caster',role==='Tank',u.damage==='Magic',u.damage==='Attack',role!=='Caster'&&role!=='Tank'][j];
     return +v*4+(p.eq[k]?.length||0)*.56+S.stars(p.own[k])*.5+.3*(k===p.plan.carry)
   };
   const bag=m.boosters??={};
   for(let j of m.pendingBoost){
     let k=p.line.reduce((best,k)=>score(k,j)>score(best,j)?k:best);
     (bag[k]??=[0,0,0,0,0,0])[j]++
   }
   m.pendingBoost=[]
 }
 function gift(g,p,a,r,npc=true){
   if(!p.aug.has('BonusGift')&&!p.aug.has('BonusGiftPlus'))return false;
   const m=p.mem;
   if(a!==m.giftStage){m.giftStage=a;m.consecutive=0}
   const capped=a===2&&p.aug.has('BonusGift')&&m.consecutive>=2;
   if(!capped&&((m.giftMiss||0)>=3||r()<(npc?.35:.175))){
     m.giftMiss=0;m.consecutive++;
     observed(g,p,p.stage,'gift',choose(D.orbs.s,r),r);
     return true
   }
   m.giftMiss=(m.giftMiss||0)+1;m.consecutive=0;return false
 }
 return {dice,dig,match,meet,boosts,consume,gift,chaos,expected,beach,matching,reunion}
}
if(typeof module!=='undefined'&&module.exports)module.exports=Loot;
