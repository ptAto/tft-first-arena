'use strict';
// Stats used by the offline estimator. Flat values and trigger amounts are kept
// separate. No terminal placement data enters the combat math.
function Stats(D,S,ev,R){
 const U=D.units,I=D.items,max=Math.max,min=Math.min;
 const pool=Object.keys(I).filter(k=>I[k].parts&&!I[k].trait&&I[k].parts.every(j=>D.parts.indexOf(j)<8)&&k!=='ThiefsGloves');
 const byLevel=[0,0,.05,.10,.20,.30,.30,.30,.30];
 const tdMember=(p,k,t)=>U[k].traits.includes(t)||(p.eq[k]||[]).some(i=>I[i]?.trait===t)||(t==='Collab'&&p.links.includes(k))||(k==='Sona'&&p.sona===t);
 function prepare(p){
   const rank=k=>(p.eq[k]?.length||0)*100+S.stars(p.own[k])*10+U[k].cost;
   const ordered=p.line.slice().sort((k,j)=>rank(j)-rank(k));
   const ac=p.active;
   p.feature={bias:[],star:ordered[0],hit:[],contract:[],spot:ordered[0],dance:'',sideB:false,bands:ordered};
   const a=p.feature;
   if(p.aug.has('KDA19_RunningWild'))a.outfit=ordered.filter(k=>tdMember(p,k,'KDA')&&(p.eq[k]?.length||0)<3&&!(p.eq[k]||[]).some(z=>z.endsWith('ThiefsGloves'))).slice(0,2);
   if(ac.Heartsteel>=2)a.bias=ordered.filter(k=>U[k].traits.includes('Heartsteel')).slice(0,min(2,ac.Heartsteel-1));
   if(ac.Hitmaker)a.hit=ordered.filter(k=>tdMember(p,k,'Hitmaker')).slice(0,ac.Hitmaker);
   if(p.line.includes('DrMundo'))a.contract=ordered.slice(0,1+Math.floor((p.mem.recordRounds||0)/4));
   if(ac.TrueDamage)a.sideB=p.planSide==='B'||(p.planSide!=='A'&&(p.aimLoss||p.streak<=-2&&p.hp>50&&p.stage<42));
   if(p.aug.has('Augment19_Manager_StakeholderMeeting')||p.aug.has('Augment19_Manager_StakeholderMeetingLate'))a.mgr=ordered.filter(k=>tdMember(p,k,'Manager')).slice(0,ac.Manager?3:2);
   if(ac.Manager&&p.spot!==undefined)a.spot=p.line.find(k=>p.positions[k]===p.spot)||'';
   if(p.bias?.length)a.bias=p.bias.filter(k=>p.line.includes(k)&&U[k].traits.includes('Heartsteel')).slice(0,max(0,min(2,ac.Heartsteel-1)||0));
 }
 function profile(p,k,index,twin=null){
   const hero=D.hero?.[k]&&p.aug.has(k+'19_HeroAugment')?D.hero[k]:null;
   let u=U[k],role=hero?.role||u.role,n=twin?.star||S.stars(p.own[k]),[hp,ad,as,ar,mr,range,mana,maxMana]=hero?.base||u.base;
   let [spell,hits,heal,stun,onhit]=u.spell;
   let st=n===3&&u.cost>=4?(u.cost>=5?11:6.3):[0,1,1.5,2.34][n];
   let tank=role==='Tank',caster=role==='Caster',fighter=role==='Fighter',magic=u.damage==='Magic',melee=range<=2;
   const baseH=hp*[0,1,1.8,3.24][n],baseAD=ad*[0,1,1.5,2.25][n];
   let h=baseH,speed=as,regen=caster?2:0,ap=1,phys=1,amp=1,vamp=0,shield=0,dur=0,crit=.25,critMult=1.40,immune=0;
   let haste=fighter?byLevel[min(8,Math.floor(p.stage/10))]||0:0,hpPct=0,precision=p.buff?.critSpell?1:0;
   let defense=1,adMult=1,apMult=1,manaMult=1,manaOnAttack=tank?5:caster?7:role==='Specialist'?0:10;
   const tr=p.tr,ac=p.active,eq=twin?[]:p.eq[k]||[],feat=p.feature;
   let pos=twin?.cell??p.positions[k];
   if(p.twins?.[k]){ar+=30;mr+=30;phys+=.30;ap+=.30}
   if(pos===undefined)pos=(tank?0:melee?7:21)+[3,5,1,6,0,4,2][index%7];
   let x=pos%7+.5*(Math.floor(pos/7)%2),y=Math.floor(pos/7);
   const traits=u.traits.slice();
   for(let it of eq)if(I[it]?.trait&&!traits.includes(I[it].trait))traits.push(I[it].trait);
   if(p.links.includes(k)&&!traits.includes('Collab'))traits.push('Collab');
   if(k==='Sona'&&p.sona)traits.push(p.sona);
   const inn=t=>traits.includes(t);
   const q={bramble:0,crown:0,dragon:0,stone:0,vow:0,fixed:0,sterak:0,sun:0,spark:0,even:0,titan:0,spirit:0,
    whisper:0,voidStaff:0,burn:0,fire:0,haste:0,kraken:0,nash:0,arch:0,slay:0,edge:0,justice:0,sustain:0,bt:0,gun:0,flail:0,
    swift:0,front:0,jugg:0,slayer:0,manager:0,kda:0,hype:0,ionic:0,collab:0,bounce:0,td:0,song:0,echo:0,
    beach:0,prodigy:0,guard:false,classical:0,rock:false,contract:false,qualifies:false,mask:0,flight:0,over:0,art:null,mgr:0,heart:false,renegade:false,penta:false,swiftMember:false};
   q.heart=ac.Heartsteel===4&&inn('Heartsteel');
   q.penta=ac.Pentakill===3&&inn('Pentakill');
   q.renegade=inn('Renegade')&&p.aug.has('Renegade19_HighRolling');
   q.swiftMember=inn('Swiftstriker');
   if(ac.Bodyguard){q.guard=inn('Bodyguard');let v=15+(q.guard?[0,22,55,105][ac.Bodyguard]:0);ar+=v;mr+=v}
   if(ac.Frontman){h+=100;if(inn('Frontman')){hpPct+=[0,.15,.22,.35][ac.Frontman];q.front=[0,.10,.18,.25][ac.Frontman]}}
   if(ac.Juggernaut&&inn('Juggernaut')){dur+=[0,.18,.28,.35][ac.Juggernaut];q.jugg=[0,.07,.07,.13][ac.Juggernaut]}
   if(ac.Arcanist)ap+=(inn('Arcanist')?[0,.25,.5,.8]:[0,.12,.18,.35])[ac.Arcanist];
   if(ac.Prodigy){q.prodigy=inn('Prodigy')?ac.Prodigy:0;regen+=1+[0,2,3,5,6][q.prodigy]}
   if(ac.Choreographer){let b=inn('Choreographer')?2:1;if(y<2)shield+=[0,150,225,375,550][ac.Choreographer]*b;else amp+=[0,.06,.09,.13,.18][ac.Choreographer]*b}
   if(ac.Jazz){let j=(ac.Jazz===1?.01:.015)*p.ntraits*(ac.Jazz===3&&inn('Jazz')?1.5:1);if(inn('Jazz')&&p.aug.has('Jazz19_DigOnThis'))j*=3.2;amp+=j;hpPct+=j}
   if(ac.Swiftstriker){haste+=.10;if(inn('Swiftstriker'))q.swift=[0,.05,.08,.15,.22][ac.Swiftstriker]}
   if(ac.Heartsteel){
     let m=ac.Heartsteel>=4&&inn('Heartsteel')?2.4:1;
     if(p.aug.has('Augment19_Heartsteel_BigSolo')&&feat.bias.includes(k))m+=1.5;
     if(p.aug.has('Augment19_Heartsteel_SmallSquad')&&tr.Heartsteel<=3)m+=1.40;
     if(p.line.includes('Sett'))h+=75*m;
     if(p.line.includes('Kayn'))phys+=.07*m;
     if(p.line.includes('Ezreal'))crit+=.1*m;
     if(p.line.includes('KSante')){ar+=8*m;mr+=8*m}
     if(p.line.includes('Alune'))ap+=.07*m;
     if(p.line.includes('Yone'))vamp+=.05*m;
     if(p.line.includes('Aphelios'))haste+=.06*m;
     if(p.sona==='Heartsteel'&&p.line.includes('Sona'))defense+=.05*m;
     let emblem=tr.Heartsteel-p.line.filter(j=>U[j].traits.includes('Heartsteel')||j==='Sona'&&p.sona==='Heartsteel').length;
     dur+=max(0,emblem)*.03*m;
   }
   if(ac.Manager&&feat.spot===k||feat.mgr?.includes(k)){
     q.manager=ac.Manager||1;
     if(feat.mgr&&inn('Manager')){hpPct+=.10;q.mgr=.5}
   }
   if(ac.Illbeats){let b=[0,10,16,27][ac.Illbeats]*(inn('Illbeats')?1:.5);
     // Default mix is split between effective health and damage. Adjustable in imported notes.
     let mix=p.mix??.5;phys+=b*mix*.01;ap+=b*mix*.01;hpPct+=b*(1-mix)*.01}
   if(ac.KDA&&inn('KDA')){q.kda=tr.KDA;maxMana*=tr.KDA>=10?.90:.92}
   if(ac.GuFeng&&inn('GuFeng')){phys+=.02*p.lv;ap+=.02*p.lv;ar+=2*p.lv;mr+=2*p.lv;if(ac.GuFeng>=2)hpPct+=.02*p.lv}
   if(ac.Hyperpop&&inn('Hyperpop')){q.hype=ac.Hyperpop;h+=[0,100,150,200,350][q.hype];haste+=[0,.10,.15,.20,.33][q.hype]}
   q.sparkMember=inn('IonicSpark');
   if(ac.IonicSpark&&q.sparkMember){q.ionic=ac.IonicSpark;h+=[0,100,225,400][q.ionic]}
   if(ac.Slayer&&inn('Slayer')){q.slayer=[0,.08,.10,.12][ac.Slayer];vamp+=q.slayer;haste+=[0,.2,.35,.55][ac.Slayer]}
   if(ac.Renegade&&inn('Renegade')){precision++;crit+=[0,.15,.2,.25,.35][ac.Renegade];critMult+=[0,.12,.16,.2,.22][ac.Renegade];if(ac.Renegade===4)dur+=.1}
   if(ac.Pentakill&&inn('Pentakill')){let b=[0,.15,.35,.40][ac.Pentakill];phys+=b;ap+=b}
   if(ac.Hitmaker&&inn('Hitmaker'))phys+=.12+(feat.hit.includes(k)?[0,.20,.45][ac.Hitmaker]:0);
   if(ac.Encore&&inn('Encore'))q.echo=.25*ac.Encore;
   if(ac.Trickshot&&inn('Trickshot'))q.bounce=ac.Trickshot;
   if(ac.TrueDamage&&inn('TrueDamage')&&!feat.sideB)q.td=[0,.18,.30][ac.TrueDamage];
   if(ac.Classical&&inn('Classical')){q.classical=ac.Classical;amp+=[0,.08,.20,.38][q.classical]}
   if(ac.BeachPop&&inn('BeachPop'))q.beach=ac.BeachPop;
   if(ac.Collab&&inn('Collab'))q.collab=[0,.12,.25][ac.Collab];
   if(ac.Rock&&inn('Rock'))q.rock=true;
   if(feat.contract.includes(k)){amp+=.05;q.contract=true}
   if(p.line.includes('Malzahar'))ap+=.03*p.quest.instruments*(k==='Malzahar'?2:1);
   if(k==='DrMundo')h+=p.mem.mogul||0;
   for(let z of p.prism)if((tr[z]||0)>=({KDA:21,IonicSpark:7,TrueDamage:5,Pentakill:7,Heartsteel:7}[z])){
     if(z==='TrueDamage'){if(inn(z))q.td=.99}
     else if(z==='KDA'){if(inn(z)){hpPct+=.8;ap+=.6;phys+=.6}}
     else {amp+=.46;hpPct+=.28}
   }
   if(p.aug.has('LateGameScaling')&&u.cost===5){haste+=.12;hpPct+=.12}
   h+=p.stackHealth;
   let gear=eq.slice(),extra=[];
   if(feat.outfit?.includes(k)){
     let temp=Object.keys(u.gear).find(j=>I[j]?.parts&&!eq.includes(j)&&j!=='ThiefsGloves');
     if(temp){h+=30;gear.push(temp);extra.push(temp)}
   }
   if(p.mem.cook?.[k])h+=p.mem.cook[k];
   if(p.aug.has('TheGoldenDragon')&&eq.includes('Artifact_MogulsMail')){h+=600;dur+=.15}
   if(p.aug.has('DemonVision19_Deathbringer')&&inn('Rock')){
     let n=Math.floor((p.mem.rock?.[k]||0)/2);h+=15*n;ap+=.02*n;phys+=.02*n
   }
   if(p.aug.has('DemonVision19_RockAllNite')&&inn('Rock')){ap+=.1;phys+=.1}
   if(p.aug.has('DeadlierCaps')&&eq.includes('RabadonsDeathcap')){ap+=.01*(p.mem.capKills||0);regen++}
   if(p.aug.has('DeadlierBlades')&&eq.includes('Deathblade'))phys+=.01*(p.mem.bladeKills||0);
   if(p.aug.has('HeartOfSteel')&&eq.includes('SteadfastHeart'))h+=18*(p.mem.steel||0);
   if(p.aug.has('PromisedProtection')&&eq.includes('ProtectorsVow')){h+=175;manaMult+=.15}
   if(p.aug.has('VerticalityI')||p.aug.has('VerticalityII')||p.aug.has('VerticalityIII')){
     let v=p.aug.has('VerticalityIII')?3:p.aug.has('VerticalityII')?2:1,
        count=p.line.filter(j=>j!==k&&traits.some(t=>tdMember(p,j,t))).length;
     let atk=count*[0,.01,.02,.035][v],def=count*[0,1.5,2,3][v];
     phys+=atk;ap+=atk;ar+=def;mr+=def
   }
   if(p.aug.has('EarlyLearnings')){let v=(.03+.01*p.mem.played)*(u.cost===1?2:1);phys+=v;ap+=v}
   if(p.aug.has('NoScoutNoPivot')){let v=.01*(p.mem['NoScoutNoPivot#']||0);phys+=v;ap+=v;hpPct+=v}
   if(eq.includes('ThiefsGloves')||eq.includes('Radiant_ThiefsGloves')){
     const ri=R(p.randomKey+661*p.stage+1777*index+13*p.i);
     for(let z=0;z<2;z++){
       let it=pool[Math.floor(ri()*pool.length)];
       if(p.aug.has('LuckyGloves')||p.aug.has('LuckyGlovesPlus')){
         let first=Object.keys(u.gear).filter(j=>pool.includes(j)&&!gear.includes(j)).slice(0,5);
         if(first.length)it=first[Math.floor(ri()*first.length)]
       }
       if(eq.includes('Radiant_ThiefsGloves'))it='Radiant_'+it;
       extra.push(it);gear.push(it)
     }
   }
   for(let id of gear){
     if(I[id]?.art){
       const t=I[id],s=t.stats,e=q.art??={};
       e[t.art]=(e[t.art]||0)+1;
       ar+=s.ar||0;mr+=s.mr||0;h+=s.h||0;range+=s.r||0;regen+=s.mp||0;
       phys+=(s.ad||0)/100;ap+=(s.ap||0)/100;haste+=(s.as||0)/100;dur+=(s.dur||0)/100;
       vamp+=(s.v||0)/100;crit+=(s.crit||0)/100;hpPct+=(s.hp||0)/100;amp+=(s.amp||0)/100;
       if(t.art==='gamble')haste+=min(30,p.g)/100;
       if(t.art==='core'&&maxMana>15)maxMana=max(15,maxMana-10);
       if(t.art==='cappa'){let hats=p.mem.hats||0;phys+=.01*hats;ap+=.01*hats}
       if(t.art==='silver'||t.art==='indomitable')immune=99;
       continue
     }
     let rad=id.startsWith('Radiant_'),it=rad?id.slice(8):id,b=rad?2:1;
     switch(it){
       case 'BFSword':phys+=.1;break;
       case 'RecurveBow':haste+=.1;break;
       case 'NeedlesslyLargeRod':ap+=.1;break;
       case 'TearOfTheGoddess':regen++;break;
       case 'ChainVest':ar+=20;break;
       case 'NegatronCloak':mr+=20;break;
       case 'GiantsBelt':h+=150;break;
       case 'SparringGloves':crit+=.2;break;
       case 'AdaptiveHelm':mr+=20*b;regen+=3*b;manaMult+=.15*b;if(tank||fighter){ar+=rad?85:35;mr+=rad?85:35}else{phys+=rad?.35:.10;ap+=rad?.35:.10}break;
       case 'ArchangelsStaff':ap+=.30*b;regen+=b;q.arch+=.2*b;break;
       case 'Bloodthirster':phys+=.15*b;ap+=.15*b;mr+=20*b;vamp+=.2*b;q.bt+=b;break;
       case 'BlueBuff':phys+=rad?.4:.15;ap+=rad?.4:.15;regen+=6*b;mana+=10*b;break;
       case 'BrambleVest':ar+=50*b;hpPct+=.06*b;q.bramble+=b;break;
       case 'Crownguard':h+=rad?200:150;ap+=.1;ar+=rad?0:20;q.crown+=rad?.3:.2;defense+=rad?.5:.2;break;
       case 'Deathblade':phys+=rad?1:.6;adMult+=.15*b;break;
       case 'DragonsClaw':mr+=60*b;hpPct+=rad?.28:.09;q.dragon+=.025*b;break;
       case 'EdgeOfNight':phys+=rad?.3:.1;ap+=rad?.3:.1;ar+=20*b;haste+=.15*b;q.edge=rad?1:.15;break;
       case 'Evenshroud':h+=250*b;mr+=20*b;q.even=max(q.even,b);break;
       case 'GargoyleStoneplate':h+=rad?400:100;ar+=25*b;mr+=25*b;q.stone+=10*b;break;
       case 'GiantSlayer':phys+=.15*b;ap+=.15*b;haste+=.15*b;amp+=.15*b;q.slay+=.15*b;break;
       case 'GuinsoosRageblade':ap+=.1*b;haste+=rad?.25:.1;q.haste+=rad?.16:.07;break;
       case 'HandOfJustice':crit+=.2*b;regen+=b;q.justice+=rad?.35:.18;q.sustain+=rad?.25:.12;phys+=rad?.35:.18;ap+=rad?.35:.18;vamp+=rad?.25:.12;break;
       case 'HextechGunblade':phys+=.2*b;ap+=.2*b;regen+=b;vamp+=.15*b;q.gun+=.2*b;break;
       case 'InfinityEdge':crit+=rad?.75:.35;phys+=rad?.75:.35;precision++;break;
       case 'IonicSpark':h+=350*b;mr+=35*b;ap+=.15*b;q.spark+=1.5*b;break;
       case 'JeweledGauntlet':crit+=rad?.75:.35;ap+=rad?.75:.35;precision++;break;
       case 'KrakensFury':phys+=.1*b;mr+=20*b;haste+=.1*b;q.kraken+=.035*b;break;
       case 'LastWhisper':phys+=rad?.45:.15;haste+=.2*b;crit+=.2*b;q.whisper=max(q.whisper,rad?60:3);break;
       case 'Morellonomicon':h+=150*b;ap+=rad?.35:.2;regen+=b;q.burn=max(q.burn,.01*b);q.fire=10;break;
       case 'NashorsTooth':h+=150*b;ap+=.15*b;haste+=rad?.20:.15;crit+=.2*b;q.nash+=2*b;break;
       case 'ProtectorsVow':ar+=25*b;mr+=25*b;regen+=b;mana+=20*b;q.vow+=b;break;
       case 'Quicksilver':mr+=20*b;haste+=rad?.40:.15;crit+=.2*b;immune=max(immune,rad?45:18);q.haste+=.03*b;break;
       case 'RabadonsDeathcap':ap+=rad?1.15:.6;apMult+=.15*b;break;
       case 'RedBuff':haste+=rad?.8:.45;amp+=.03*b;q.burn=max(q.burn,.01*b);q.fire=max(q.fire,5);break;
       case 'SpearOfShojin':phys+=rad?.35:.18;ap+=rad?.35:.18;regen+=b;manaOnAttack+=5*b;break;
       case 'SpiritVisage':h+=rad?700:300;dur+=rad?.18:.10;regen+=2*b;q.spirit+=.02*b;break;
       case 'SteadfastHeart':h+=rad?500:300;ar+=20*b;crit+=.2*b;dur+=.05*b;q.fixed+=.10*b;break;
       case 'SteraksGage':h+=300*b;phys+=.45*b;q.sterak+=.40*b;break;
       case 'StrikersFlail':h+=150*b;haste+=.1*b;crit+=.2*b;amp+=.10*b;q.flail+=.05*b;break;
       case 'SunfireCape':h+=150*b;ar+=20*b;hpPct+=.08*b;q.sun=max(q.sun,.01*b);break;
       case 'ThiefsGloves':h+=150;crit+=.2;break;
       case 'TitansResolve':ar+=20*b;haste+=.10*b;q.titan+=.02*b;break;
       case 'VoidStaff':ap+=rad?.75:.35;haste+=.15*b;regen+=b;q.voidStaff=max(q.voidStaff,rad?60:5);break;
       case 'WarmogsArmor':h+=rad?1300:550;hpPct+=.18*b;break;
       default:if(I[it]?.trait)h+=100;
     }
   }
   const boosters=twin?null:p.mem.boosters?.[k];
   if(boosters){h+=100*boosters[0];regen+=boosters[1];ar+=10*boosters[2];mr+=10*boosters[2];ap+=.08*boosters[3];phys+=.08*boosters[4];haste+=.08*boosters[5]}
   h*=1+hpPct;
   if(k==='Alistar'&&h-baseH>450)dur+=.15;
   if(hero&&k==='Lillia')vamp+=.18;
   if(k==='Sona'){ap+=max(0,phys-1)+haste;haste=0;phys=1}
   if(k==='Jhin'){phys+=.80*haste;haste=0}
   let horn=k==='Bard'&&(p.bardMode==='horn'||p.bardMode!=='damage'&&p.lv<8&&p.hp>50&&p.plan.carry!==k&&['greed','streak','unlock'].includes(p.style))&&eq.length<3;
   if(horn){maxMana+=130;manaOnAttack+=5}
   if(k==='TwistedFate'&&p.mem.tfFour){h*=1.8;ap*=1.7}
   speed=as*(1+haste);phys*=adMult;ap*=apMult;
   let scale=magic?ap:phys;
   amp*=1+p.power;
   let f={k,horn,hero,role,twin:!!twin,h,n,ap,phys,amp,baseAD,baseH,baseAS:as,adMult,apMult,scale,items:eq.length,ar,mr,x,y,range,speed,mana,maxMana,regen,magic,
     attack:baseAD*phys,onhit:onhit*scale*st,spell:spell*st*scale,hits,heal:heal*st*ap,stun,vamp,immune,shield,crit,critMult,precision,
     dur:min(.75,dur),tank,reaper:role==='Assassin',manaOnAttack,manaMult,defense,q,extra,bias:feat.bias.includes(k)};
   ev.modify(p,f,k);
   f.scale=f.magic?f.ap:f.phys;f.spell*=f.scale/scale;f.onhit*=f.scale/scale;f.heal*=f.ap/ap;
   f.critMult+=.1*max(0,precision-1)+max(0,f.crit-1);f.crit=min(1,f.crit);
   return f
 }
 return {profile,prepare,pool}
}
if(typeof module!=='undefined'&&module.exports)module.exports=Stats;
