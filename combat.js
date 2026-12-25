'use strict';
// Discrete combat model for offline decision analysis. At each step: expiration,
// periodic effects, queued activations, attack/cast decisions, then damage.
// A death in a step never erases damage already launched in that step.
function Combat(D){
 const min=Math.min,max=Math.max,abs=Math.abs,round=Math.round;
 const dist=(f,u)=>max(abs(f.y-u.y),abs(f.x-u.x)+abs(f.y-u.y)*.5);
 // Coordinates use half-column offsets, y step sqrt(3)/2. Project the
 // actual combat positions onto a ray, sorting by distance along the ray.
 const spell=D.spells;
 function ray(origin,aim,enemies,reach=14,width=.56,angle=-1){
   let dx=aim.x-origin.x,dy=aim.y-origin.y,h2=dx*dx+.75*dy*dy,out=[];
   if(h2<.0001)return enemies.includes(aim)?[aim]:[];
   for(let o of enemies){
     if(dist(origin,o)>reach+.01&&o!==aim)continue;
     let x=o.x-origin.x,y=o.y-origin.y,front=x*dx+.75*y*dy;
     if(front<-.001)continue;
     let cross=x*dy-y*dx;
     if(angle<0?.75*cross*cross<=width*width*h2:front+.00001>=angle*Math.sqrt(h2*(x*x+.75*y*y)))out.push(o)
   }
   return out.sort((a,b)=>dx*(a.x-b.x)+.75*dy*(a.y-b.y)||a.i-b.i)
 }
 function bestRay(origin,aim,enemies,width=.58,allowPainted=true){
   let high=-1,out=[];
   for(let u of enemies){
      let row=ray(origin,u,enemies,14,width),score=row.includes(aim)?.10:0;
      for(let q of row)score+=allowPainted||!q.paint?1:.06;
      if(score>high){out=row;high=score}
   }
   return out
 }
 // The model stores base values at 100% AD and AP. Below, a number array
 // is just the AP term (by star). True means AP only, null means AD only.
 const mix={
   Gnar:[null],Kayn:[[15,25,45]],Varus:[[30,45,70],[15,22.5,35]],Yunara:[[3,5,7]],Camille:[null,[60,90,135]],
   Ezreal:[[30,45,70],[9.9,14.85,23.1]],Lucian:[[8,12,18]],Qiyana:[[30,45,70],[15,22.5,35]],
   Renekton:[true,null],Samira:[[4,6,9]],Tristana:[[15,20,30],[30,40,60]],Briar:[null,true,null],
   Draven:[null,[15,25,35]],KSante:[true,null,null],Kaisa:[[6,9,15]],Senna:[[25,35,60],[37.5,52.5,90]],
   Viego:[[3,5,7]],Garen:[true,null],Graves:[[5,7,35]],Jhin:[null,[14,21,104]],Jinx:[[6,9,30]],
   Wukong:[true,null],Xayah:[false,[3,5,16]],Yasuo:[null,null,[30,45,200]],AkaliKDA:[[10,15,999],[32.5,48.75,3246.75]],
   Aphelios:[null,[60,90,300],[9,13.5,300]],BaronNashor:[null,true,null],LeeSin:[[15,20,660],[20.25,27,891],[33.75,45,1485]],
   MissFortune:[[15,25,908]],Smeech:[true,null,null,null],Vi:[true,true,null,null],Zeri:[[30,45,500]],
   Sett:[true],Olaf:[true],Tibbers:[true,true],Vayne:[null,false],Amumu:[true,true,false],Ahri:[true,false,true],
   Alistar:[true,true,false],Leona:[true,false,true],Mel:[false,true],TwistedFate:[true,true,false]
 };
 function value(f,j){
   const num=f.v[j]||0;
   if(!num)return 0;
   if(f.k==='Yone')return num*max(f.ap,f.phys);
   if(f.k==='Kennen'&&!j)return 7+(num-7)*f.ap;
   if(f.k==='Rell'&&j>0)return (f.ar+f.mr)*[[.80,1.20,15],[.96,1.44,300],[1.44,2.16,300]][j-1][f.n-1];
   const m=mix[f.k]?.[j];
   if(m===false)return num;
   if(Array.isArray(m)){const ap=m[f.n-1];return ap*f.ap+(num-ap)*f.phys}
   return num*((m===true||m===undefined&&f.magic)?f.ap:f.phys)
 }
 function update(f){
   f.A=value(f,0);f.B=value(f,1);f.C=value(f,2);f.E=value(f,3);
   if(f.k==='Neeko')f.A*=1+.01*(f.p.petals||0);
   
 }
 function boost(f,ad=0,ap=0,haste=0){
   if(f.k==='Sona'){ap+=haste+ad;haste=ad=0}
   if(f.k==='Jhin'){ad+=.8*haste;haste=0}
   if(ad){ad*=f.adMult;f.attack+=f.baseAD*ad;f.phys+=ad}
   if(ap)f.ap+=ap*f.apMult;
   if(ad||ap)update(f);
   if(haste)f.speed+=f.baseAS*haste
 }
 function battle(a,b,r,log=null,opt=null){
  const x=[],m=a.army.length,L=m+b.army.length;
  if(!m||m===L)return [m?1:L?-1:r()<.5?1:-1,max(1,L),0,0,0,0,{},{}];
  const teams=[a,b],state=teams.map(p=>({spent:0,guards:0,shred:[],sunder:[],sun:[],pent:p.active.Pentakill?1+p.active.Pentakill:0,
       classical:0,disco:false,mist:null,link:null,rock:null,rockDmg:0,bonus:0,guardGone:false}));
  let living=[m,L-m],damage=[0,0],casts=[0,0],extra=[{details:true},{details:true}],events=[],t=0,tick=0;
  const summonScale=opt?.summonScale??1,RATE=opt?.rate||4,dt=1/RATE,limit=opt?.limit??45;
  let overtime=1,recovery=1;
  for(let i=0;i<L;i++){
    const z=i<m?0:1,p=z?b:a,u=p.army[i-(z?m:0)],k=u.k,team=state[z];
    const data=spell[k].values[u.n-1];
    let f={k,horn:u.horn,art:u.q.art,hero:u.hero,role:u.role,h:u.h,n:u.n,ap:u.ap,phys:u.phys,amp:u.amp,baseAD:u.baseAD,baseH:u.baseH,baseAS:u.baseAS,adMult:u.adMult,apMult:u.apMult,items:u.items,range:u.range,speed:u.speed,mana:u.mana,maxMana:u.maxMana,regen:u.regen,magic:u.magic,attack:u.attack,vamp:u.vamp,immune:u.immune,crit:u.crit,critMult:u.critMult,precision:u.precision,dur:u.dur,tank:u.tank,reaper:u.reaper,manaOnAttack:u.manaOnAttack,manaMult:u.manaMult,defense:u.defense,q:u.q,extra:u.extra,bias:u.bias,
      i,z,p,x:z?6.5-u.x:u.x,y:z?4+u.y:3-u.y,
      hp:u.h,bar:u.shield*u.defense,charge:.38+r()*.26,to:null,v:data,ar:u.ar,mr:u.mr,A:0,B:0,C:0,E:0,
      stunEnd:0,slow:0,weak:0,wound:0,reduced:0,shred:0,sunder:0,hidden:0,exposed:0,dec:0,aura:0,rate:0,haste:0,boost:0,
      reserve:0,pending:0,dot:0,total:0,seq:0,at:0,emp:0,form:0,passive:0,stacks:0,lock:0,marked:-1,bleed:0,
      rebound:0,miss:0,grav:0,arrows:0,paint:false,disc:0,discBase:0,blues:0,virus:0,heals:0,shields:[],buff:0,
      taken:0,shielded:u.shield*u.defense,blocked:0,spent:0,autoMana:0,regenMana:0,hitMana:0,wastedMana:0,
      lockEnd:0,busy:0,channel:0,heroA:0,heroB:0,timing:u.hero?.timing||D.timing[k],eclipsed:0,itemsUsed:0,storm:0,song:0,
      flail:0,flailEnd:0,thorn:0,nails:0,titan:0,stone:0,dotRate:.01,shieldLock:false,stacksC:0,aggro:0,lastDot:0,
      prevHits:0,zone:false,justice:false,contributed:0,deathBy:null,takedowns:0,onTarget:0,firstTick:0,killTags:0,
      pulse:0,lastHit:0,team,move:0,fromX:-10,fromY:-10,received:0,plot:false,clone:false,summon:0,captivating:0,rush:0,spire:0,join:0,rootY:u.y,scales:0,regained:0};
    if(k==='Sett'&&!f.hero)f.h*=1.30;
    if(k==='Kobuko')f.h+=p.quest.hype*.75;

    if(k==='Sona'||k==='BaronNashor')f.immune=99;
    if(k==='Nunu')f.regen+=f.n===3?40:10;
    if(k==='DrMundo'&&f.h>=3000){f.h*=f.n===3?4:1.25;f.form=1}
    if(k==='Vladimir')f.vamp+=f.n===3?1:.30;
    if(k==='Evelynn')f.hidden=15;
    if(k==='KSante'&&f.bias){f.ar+=25;f.mr+=25}
    if(k==='Aphelios'&&f.bias)f.stacks=5;
    if(k==='Illaoi'&&p.fame>=175)f.dur=min(.75,f.dur+.15);
    if(k==='Gragas')f.stacks=p.line.filter(j=>p.own[j]>=9&&D.units[j].traits.includes('KDA')).length;
    if(f.hero&&k==='Renekton'){f.rush=1;f.hidden=99}
    if(f.art?.pact)(team.pact??=[]).push(f);
    if(f.q.guard)team.guards++;
    if(f.q.spark)team.shred.push(f);if(f.q.even)team.sunder.push(f);if(f.q.sun)team.sun.push(f);
    if(k==='Gwen')team.mist=f;if(k==='Rell')team.link=f;
    if(f.q.justice){f.justice=true;boost(f,f.q.justice,f.q.justice)}
    f.hp=f.h*(u.q.fragile?.8:1);update(f);x.push(f)
  }
  function record(f,type,v){if(log)log.push({uid:f.i,second:round(t*100)/100,k:f.k,side:f.z,type,v})}
  function obtain(f,key,amount=1){let e=extra[f.z];e[key]=(e[key]||0)+amount}
  function units(f,ally=false){
    let list=[];for(let u of x)if(u.hp>0&&((f.z===u.z)===ally))list.push(u);return list
  }
  function closest(f,n,origin=f,radius=99){
    let list=units(f).filter(u=>dist(u,origin)<=radius+.49);
    list.sort((u,v)=>dist(u,origin)-dist(v,origin)||u.i-v.i);return list.slice(0,n)
  }
  function friends(f,n,other=false){return units(f,true).filter(o=>o!==f||!other).sort((u,v)=>u.hp/u.h-v.hp/v.h||dist(u,f)-dist(v,f)).slice(0,n)}
  function mainThreat(f){return units(f).sort((u,v)=>v.total-u.total)[0]}
  function far(f,range=99){return units(f).filter(o=>dist(f,o)<=range+.49).sort((u,v)=>dist(f,v)-dist(f,u))[0]}
  function target(f){
    let best=null,d=999,priority=-1;
    for(let u of x){
      if(u.hp<=0||u.z===f.z||u.hidden>t&&living[u.z]>=(u.k==='Evelynn'?4:2))continue;
      let a=dist(f,u),w=u.tank?2:u.reaper?0:1;
      if(a<d||a===d&&w>priority){best=u;d=a;priority=w}
    }
    return best||units(f)[0]
  }
  function later(delay,fn){(events[tick+max(1,round(delay*RATE))]??=[]).push(fn)}
  function repeat(n,fn,interval=1){fn();for(let w=1;w<n;w++)later(w*interval,fn)}
  function heal(f,h){
    if(!f||f.hp<=0||h<=0)return;
    let amount=h*f.defense*(f.wound>t?.67:1)*recovery,gain=min(f.h-f.hp,amount);
    f.hp+=gain;f.heals+=gain;
    if(f.q.over&&amount>gain){
      let s=f.shields.find(v=>v[4]),delta=min(amount-gain,max(0,f.q.over-(s?.[1]||0)));
      if(delta>0){if(!s){s=[60,0,0,false,true];f.shields.push(s)}s[1]+=delta;f.bar+=delta;f.shielded+=delta}
    }
  }
  function grow(f,h){if(f.hp>0){f.h+=h;f.hp+=h}}
  function shield(f,h,time=4,decay=false,lock=false){
    if(!f||f.hp<=0||h<=0)return;
    h*=f.defense*recovery;
    if(f.art?.idol){h*=.50;grow(f,h)}
    f.bar+=h;f.shielded+=h;f.shields.push([t+time,h,decay?h/time:0,lock]);
    record(f,'shield',h)
  }
  function expire(f){
    for(let i=f.shields.length-1;i>=0;i--){
      let s=f.shields[i];
      if(s[0]<=t||s[1]<=0){f.bar=max(0,f.bar-s[1]);f.shields.splice(i,1)}
      else if(s[2]){let z=min(s[1],s[2]*dt);s[1]-=z;f.bar=max(0,f.bar-z)}
    }
    if(f.shieldLock&&!f.shields.some(s=>s[3]&&s[1]>0)){f.shieldLock=false;f.lockEnd=min(f.busy,f.lockEnd)}
  }
  function stun(u,v,source=null){if(u&&u.immune<=t&&t<38){
    u.stunEnd=max(u.stunEnd,t+v);record(u,'stun',v);
    if(source?.art?.horizon)hit(source,u,.30*u.h*source.art.horizon,true,0,false,2)
  }}
  // Damage mana is granted per packet and capped before the item multiplier.
  function mana(f,v,source=0){
    if(f.maxMana<=5||v<=0||f.hp<=0)return;
    v*=f.manaMult;
    if(f.lockEnd>t&&source!==4){f.wastedMana+=v;return}
    f.mana+=v;
    if(source===1)f.autoMana+=v;else if(source===2)f.regenMana+=v;else if(source===3)f.hitMana+=v;
  }
  function trigger(f,k){if(log)record(f,'item',k)}
  function titan(f){
    if(!f.q.titan||f.titan>=25)return;
    f.titan++;boost(f,f.q.titan,f.q.titan);
    if(f.titan===25){grow(f,f.h*f.q.titan*7.5);f.immune=99;trigger(f,'TitansResolve')}
  }
  function inspiration(f){
    if(f.q.collab&&++f.stacksC===8){obtain(f,'inspirations');boost(f,f.q.collab,f.q.collab);record(f,'inspired',1)}
  }
  function burn(u,rate,duration){if(u.art?.mittens)return;u.wound=max(u.wound,t+duration);if(u.dot<=t||u.dotRate<=rate){u.dotRate=rate;u.dot=max(u.dot,t+duration)}}
  function fired(f,crit){
    if(!crit)return;
    if(f.q.flail){f.flail=min(4,f.flail+1);f.flailEnd=t+5}
    if(f.k==='Samira'&&f.to)f.to.exposed=t+7
  }
  function loss(f,u,v){
    const actual=min(v,max(0,u.hp+u.bar-u.pending));
    if(actual<=0)return 0;
    if(u.art?.death){
      v*=.50;const part=v/8;
      for(let j=1;j<=8;j++)later(j*.5,()=>{if(u.hp>0)u.hp=max(1,u.hp-part)})
    }
    if(u.art?.mogul&&(u.mail||0)<35){
      u.mail=(u.mail||0)+1;u.ar++;u.mr++;grow(u,3);
      if(u.mail===35){obtain(u,'gold');u.nextCoin=t+11}
    }
    u.pending+=v;u.taken+=actual;damage[f.z]+=actual;f.total+=actual;
    u.contributed|=1<<f.i;u.deathBy=f;
    if(u.k==='Ekko')u.rebound+=.35*actual;
    if(u.tank)mana(u,min(42.5,.01*u.lastHit+.03*actual),3);
    if(u.q.titan)titan(u);
    if(u.q.collab)inspiration(u);
    if(f.q.collab)inspiration(f);
    if(f.q.rock){f.team.rockDmg+=actual;if(f.p.active.Rock>=2&&f.team.rock)heal(f.team.rock,.10*actual)}
    if(f.k==='Mel'&&f.p.active.RB===2&&f.team.link)heal(f.team.link,.25*actual);
    if(f.q.prodigy===4&&f.firstTick!==1)heal(friends(f,1)[0],.1*actual);
    return actual
  }
  // mode 0 ability, 1 normal or empowered attack, 2 item/trait, 3 ricochet.
  function hit(f,u,v,magic=f.magic,pen=0,real=false,mode=0,critOverride=false){
    if(!u||u.hp<=0||v<=0||u.hp+u.bar<=u.pending||u.eclipsed>t)return 0;
    let q=f.q,rq=u.q,basic=mode===1,primary=mode<2;
    let resist=magic?u.mr:u.ar;
    if(rq.stone)resist+=u.aggro*rq.stone;
    if(rq.even&&t<(rq.even===1?15:20))resist+=rq.even===1?15:50;
    let cut=magic?u.shred>t:u.sunder>t;
    if(!cut&&!real){
      let src=magic?f.team.shred:f.team.sunder;
      for(let e of src)if(e.hp>0&&dist(e,u)<=(magic?2.49:1.49+e.q.even)){cut=true;break}
    }
    if(cut)resist*=.7;
    let critical=basic?critOverride:mode===0&&f.precision&&r()<f.crit;
    let bonus=f.amp+(u.tank?q.slay:0)+(f.flailEnd>t?f.flail*q.flail:0)+(q.classical?f.team.classical:0);
    if(f.p.buff?.ascend&&t>=12)bonus+=f.p.buff.ascend;
    if(f.p.buff?.execute&&u.hp<u.h*.35)bonus+=f.p.buff.execute;
    let base=v*bonus*(critical?f.critMult:1)*(f.weak>t?.90:1)*(f.exposed>t&&u.p.active.Classical?.90:1)*(u.paint||f.team.paint?.has(2*u.x+16*u.y)?1.08:1)*overtime;
    if(f.k==='Locke'&&u.marked===f.i)base*=1+.15*u.bleed;
    let reduction=u.dur+(u.hp>u.h*.5?rq.fixed:0)+rq.jugg*(1-u.hp/u.h);
    if(u.reaper&&u.to!==f)reduction+=.15;
    if(u.team.mist&&u.team.mist.hp>0&&t<12&&dist(u,u.team.mist)<1.5)reduction+=.10;
    let dealt=real?base:base*(1-min(.90,reduction))/(1+max(0,resist)*.01*(1-pen));
    if(!real){
      if(basic&&rq.bramble)dealt*=max(.4,1-.05*rq.bramble);
      if(mode===0&&u.p.active.RB)dealt*=.94;
      if(u.k==='Kennen'&&!u.hero)dealt=max(0,dealt-u.A);
      if(u.k==='Evelynn'&&u.hidden>t&&living[u.z]>=4)dealt*=.5;
      if(u.k==='Vayne'&&u.lock<=t){u.reduced=t+2;u.lock=t+4}
      if(u.reduced>t)dealt*=1-(u.k==='Vayne'?min(.85,.40*u.ap):u.k==='AkaliTD'?.3:u.k==='Mordekaiser'?.4:u.k==='Zac'&&u.n===3?.5:.15);
    }
    if(primary&&q.td&&!real)dealt+=q.td*base;
    if(primary&&!real&&f.awakened)dealt+=.10*base;
    if(primary&&f.k==='Kayn'&&f.form&&!real)dealt+=.35*base/(1+max(0,u.mr)*.01);
    if(primary&&q.burn)burn(u,q.burn,q.fire);
    if(primary&&q.whisper)u.sunder=max(u.sunder,t+q.whisper);
    if(primary&&q.voidStaff)u.shred=max(u.shred,t+q.voidStaff);
    if(u.k==='Mel'&&u.p.active.RB===2&&u.team.link?.hp>0){
      let other=u.team.link;other.lastHit=.7*base;loss(f,other,.7*dealt);dealt*=.30
    }
    if(critical){fired(f,true);if(f.k==='Samira')u.exposed=t+7}
    if(f.k==='Zeri'&&!(u.killTags&1)){u.killTags|=1;boost(u,-.08);boost(f,.08)}
    if(u.team.omen&&u.team.omen!==u&&u.team.omen.hp>0&&u.team.omen.hp+u.team.omen.bar>u.team.omen.pending){
      let d=u.team.omen;d.lastHit=base;return loss(f,d,.4*dealt)
    }
    f.firstTick=mode;u.lastHit=base;
    if(f.q.penta)credit(f,u);
    let done=loss(f,u,dealt);
    if(done&&!real&&!magic)obtain(f,'physical',done);
    if(done&&q.heart&&!real){let a=extra[f.z].heart??=[0,0,0,0];a[magic?1:0]+=done}
    if(done&&rq.heart){let a=extra[u.z].heart??=[0,0,0,0];a[2]+=max(0,base-dealt)}
    if(f.art&&done){
      const art=f.art;
      if(magic&&art.wit)heal(f,done*.25*art.wit);
      if(magic&&art.blight){if(u.mr<=0)mana(f,2*art.blight);else u.mr=max(0,u.mr-2*art.blight)}
      if(primary&&art.collector&&u.hp+u.bar>u.pending&&u.hp+u.bar-u.pending<.12*u.h){
        loss(f,u,u.h*2+u.bar);if(!u.summon&&r()<.25)obtain(f,'gold')
      }
      if(mode!==2&&art.luden&&u.pending>=u.hp+u.bar){
        const excess=max(0,u.pending-u.hp-u.bar);
        for(let w of closest(f,3,u).filter(w=>w!==u).slice(0,2))hit(f,w,(excess+130)*art.luden,true,0,false,2)
      }
    }
    if(done&&f.k==='Evelynn'&&f.crit>=1&&u.hp+u.bar-u.pending<.12*u.h&&f.p.aug.has('19_HundredPercentChanceOfSlay'))loss(f,u,u.h+u.bar);
    if(done&&primary&&f.hp>0){
      let vamp=f.vamp+q.slayer*(1-f.hp/f.h)+(f.hp<f.h*.50?q.sustain:0);
      if(vamp>0)heal(f,done*vamp);
      if(q.gun){let targets=friends(f,2,true);heal(targets[0],done*q.gun);if(f.p.aug.has('ArmedAndGenerous'))heal(targets[1],done*q.gun*.75)}
      if(q.echo&&!basic&&!real){let o=closest(f,2,u).find(w=>w!==u)||u;hit(f,o,v*q.echo,magic,pen,false,3)}
      if(q.bounce&&!real&&living[u.z]>1){
        const arr=closest(f,q.bounce===3?3:2,u).filter(w=>w!==u);
        let factor=q.bounce===1?.22:.30;for(let j=0;j<arr.length;j++)hit(f,arr[j],v*factor**(j+1),magic,pen,false,3)
      }
    }
    return done
  }
  function split(f,arr,v,mag=f.magic){for(let u of arr)hit(f,u,v/arr.length,mag)}
  function linear(f,u,v,near,reach,mag,width=.56){
    const row=ray(f,u,units(f),reach,width);
    for(let q of row)hit(f,q,q===u?v:near,mag);return row
  }
  function cone(f,u,v,near,reach,mag,cosine=.50){
    const row=ray(f,u,units(f),reach,0,cosine);
    for(let q of row)hit(f,q,q===u?v:near,mag);return row
  }
  function strike(f,u,v,near,range=1,n=6,mag=f.magic){
    let arr=closest(f,n,u,range);for(let o of arr)hit(f,o,o===u?v:near,mag);return arr
  }
  function poison(f,u,v){
    repeat(15,()=>{if(u.hp>0)hit(f,u,v/15,true)})
  }
  function artifactStart(f,all){
    const art=f.art;
    if(art.hull&&!all.some(o=>o!==f&&dist(f,o)<=1.01)){grow(f,500*art.hull);boost(f,.15*art.hull,.15*art.hull)}
    if(art.pact)f.partner=all.filter(o=>o!==f).sort((a,b)=>b.h-a.h)[0];
    if(art.silver)f.speed=.5;
    if(art.dawn||art.dusk)f.nextAegis=art.dawn&&art.dusk?1.25:2.5;
    if(art.cappa)f.hats=f.p.mem.hats||0;
    if(art.idol&&f.bar>0){grow(f,f.bar*.5);f.bar*=.5;f.shielded=f.bar}
  }
  function artifactTick(f){
    const art=f.art;
    if((art.dawn||art.dusk)&&t>=f.nextAegis){
      const arr=closest(f,6,f,1);
      // Public descriptions specify stage scaling without listing each step.
      const scale=1+.10*max(0,Math.floor(f.p.stage/10)-2);
      if(art.dawn){
        for(let u of arr){let v=max(0,min(u.ar,3*art.dawn));u.ar-=v;f.ar+=v}
        heal(f,.2*max(0,f.ar)*scale*art.dawn)
      }
      if(art.dusk){
        for(let u of arr){let v=max(0,min(u.mr,3*art.dusk));u.mr-=v;f.mr+=v}
        for(let u of arr)hit(f,u,.18*max(0,f.mr)*scale*art.dusk,true,0,false,2)
      }
      f.nextAegis+=art.dawn&&art.dusk?1.25:2.5
    }
    if(art.pact&&f.partner?.hp<=0){f.partner=null;f.regen+=10*art.pact;boost(f,0,.4*art.pact)}
    if(art.mittens)f.dot=f.slow=f.wound=0;
    if(art.mogul&&t>=f.nextCoin){obtain(f,'gold');f.nextCoin+=11}
    if(t<=0||tick%RATE)return;
    if(art.pact&&f.partner&&t%6===0)shield(f.partner,200*f.ap*art.pact);
    if(art.light&&t%3===0)shield(friends(f,1)[0],.70*(f.ar+f.mr)*art.light,5);
    if(art.ascend&&t===22){grow(f,f.h*art.ascend);f.regen+=12*art.ascend;f.amp+=1.2*art.ascend;trigger(f,'Artifact_TalismanofAscension')}
  }
  function artifactAttack(f,u){
    const art=f.art,a=max(1,min(6,Math.floor(f.p.stage/10)));
    if(art.flicker){let v=f.at%3?0:.02*art.flicker;boost(f,v,v,.04*art.flicker)}
    if(art.gamble&&r()<.06)obtain(f,'gold');
    if(art.hatchet)hit(f,u,.03*f.h*art.hatchet,false,0,false,2);
    if(art.lich&&f.enchanted){hit(f,u,[0,175,275,375,475,575,575][a]*art.lich,true,0,false,2);f.enchanted=false}
    if(art.silver)stun(u,.8,f);
    if(art.shiv&&f.at%3===0)for(let o of closest(f,6,u))hit(f,o,art.shiv*(15+35*f.ap),true,0,false,2);
    if(art.hydra)for(let o of closest(f,7,u,1))hit(f,o,art.hydra*(.02*f.h+.04*f.attack),false,0,false,2);
    if(art.wit)hit(f,u,[0,25,45,65,85,100,100][a]*art.wit,true,0,false,2)
  }
  function artifactCast(f,c){
    const art=f.art;
    if(art?.core&&f.maxMana>15)f.maxMana=max(15,f.maxMana*(1-.05*art.core));
    if(art?.lich)f.enchanted=true;
    if(art?.manazane&&c===1)for(let j=1;j<=10;j++)later(j/2,()=>mana(f,11*art.manazane,4));
    if(f.team.pact)for(let o of f.team.pact)if(o.partner===f)mana(o,10*o.art.pact)
  }
  function artifactDeath(f){
    const art=f.art;
    if(art.light)for(let u of units(f,true))shield(u,.70*(f.ar+f.mr)*art.light,5);
    if(art.void){
      let arr=closest(f,20,f,4);
      for(let u of arr)hit(f,u,f.h*(.3+.025*Math.floor(t))/arr.length,true,0,false,2)
    }
    if(art.cappa)extra[f.z].hats=Math.floor((f.hats||0)*.8)
  }
  function attack(f,u){
   if(f.art?.fish){let list=units(f);u=list[Math.floor(r()*list.length)]||u}
   let {A,B,C,E,k,q}=f;f.at++;obtain(f,'attacks');
   let basic=f.attack,mag=false,bonus=0,emp=f.emp>0,parts=1,bullet=null;
   if(emp)f.emp--;
   switch(k){
    case 'Gnar':if(f.at%3===0){basic=A;boost(f,0,0,.09*f.ap);record(f,'rock',A)}break;
    case 'Olaf':if(f.hero){if(emp)basic=f.hero.a[f.n-1]*f.phys}else heal(f,A+.01*f.h);break;
    case 'Yunara':for(let j=0;j<f.seq;j++)hit(f,u,A,false);break;
    case 'Ziggs':hit(f,u,A,true);break;
    case 'Ashe':if(emp){basic=A;parts=3;record(f,'flurry',3)}break;
    case 'Gragas':if(f.buff>t)hit(f,u,(B+.06*f.h)*(1+.12*f.stacks),true);break;
    case 'Briar':if(emp)basic=C;break;
    case 'Kaisa':if(f.at%3===0)for(let j=0;j<3;j++)hit(f,u,A,false);break;
    case 'KSante':if(f.bias)bonus=C;break;
    case 'Graves':if(emp){basic=A;bullet=closest(f,3,u,1);parts=5}break;
    case 'Jhin':{let v=f.at>=13?4:1+(f.at-1)%4;u.exposed=t+4;for(let j=0;j<v;j++)hit(f,u,A,false);
       if(f.at%4===0)basic=B;
       if(f.at>=13){f.range=12;let d=basic+v*A;for(let o of closest(f,3,u,3).slice(1))hit(f,o,d*=.4,false)}break}
    case 'Kayle':hit(f,u,A,true);if(f.buff>t)f.arrows++;break;
    case 'Locke':hit(f,u,A,true);break;
    case 'Shyvana':if(f.form&&f.at%3===0)strike(f,u,B,B,1,6,true);break;
    case 'Vayne':if(emp){basic=A;hit(f,u,u.h*f.v[1],false,0,true)}break;
    case 'Yone':basic=A;break;
    case 'Aphelios':if(f.at%4===0&&f.stacks<15){f.stacks++;if(f.stacks===15){boost(f,f.n===3?5:.30);f.range=12}}bonus=A*f.stacks;break;
    case 'DrMundo':if(f.form)hit(f,u,A+f.h*(f.n===3?1:.03),true);break;
    case 'Gwen':cone(f,u,A,B,2,true,.5);break;
    case 'Mordekaiser':if(f.form){basic=0;strike(f,u,B,C,2,6,true)}break;
    case 'Teemo':poison(f,u,A);u.virus=f.i+1;break;
    case 'TwistedFate':if(emp){basic=0;strike(f,u,A,B,6,3,true)}break;
    case 'Smeech':f.stacks+=f.n===3?4+Math.floor(7*r()):1+Math.floor(4*r());break;
    case 'Rell':if(f.form===2&&f.at%3===0){let v=(f.ar+f.mr)*[0,.7,1.05,5][f.n];linear(f,u,v,v,5,true)}break
   }
   u.received=(u.received||0)+1;
   if(u.received%4===0&&(!u.electro||u.electro<=t)&&(u.p.aug.has('ElectrochargeI')||u.p.aug.has('ElectrochargeII'))){u.electro=t+1;for(let e of closest(u,5,u,1))hit(u,e,min(80,25+11*max(0,Math.floor(u.p.stage/10)-2))+(u.p.aug.has('ElectrochargeII')?30:0),true,0,false,2)}
   if(u.q.bramble&&u.thorn<=t){u.thorn=t+2;trigger(u,'BrambleVest');for(let o of closest(u,7,u,1))hit(u,o,u.q.bramble*100,true,0,false,2)}
   let crit=r()<f.crit;
   for(let j=0;j<parts;j++)hit(f,bullet?bullet[j%bullet.length]:u,basic+bonus,mag,0,false,1,crit);
   if(f.boost>t){let scale=parts>1?(k==='Ashe'?.45:k==='Graves'?.40:1):1;for(let j=0;j<parts;j++)hit(f,bullet?bullet[j%bullet.length]:u,f.grav*scale,true)}
   if(f.k==='Kaisa'&&f.p.aug.has('19_HundredPercentChanceOfSlay')){
     for(let e of x)if(e.z===f.z&&(e===f||e.k==='Evelynn'))e.crit=min(1,e.crit+.03)
   }
   if(!emp||!['Ashe','Vayne','Briar','TwistedFate','Graves','Olaf'].includes(k))mana(f,f.manaOnAttack+(q.nash?q.nash+(crit?2:0):0),1);
   if(f.art)artifactAttack(f,u);
   if(q.titan)titan(f);
   if(q.kraken&&f.at<=15){boost(f,q.kraken,0,f.at===15?q.kraken/.035*.15:0);if(f.at===15)trigger(f,'KrakensFury')}
   if(f.p.buff?.perHit)hit(f,u,f.p.buff.perHit,true,0,false,2)
  }
  function begin(f,u,free=false){
    let c=++f.seq;
    let [lock,busy,delay,protect]=f.timing;
    if(f.k==='Zac'){delay=0;busy=lock=f.n===3?1:2}
    if(f.k==='Rell'&&f.form===2){lock=busy=1;delay=.5}
    
    if(f.k==='Mordekaiser')f.reduced=t+1.5;
    if(f.k==='AkaliTD')f.hidden=f.reduced=t+1;
    let spent=free||f.maxMana<=5?0:f.maxMana;
    f.mana=max(0,f.mana-spent);f.spent+=spent;f.team.spent+=spent;
    casts[f.z]++;record(f,'cast',c);obtain(f,'mana',spent);
    if(spent&&f.q.sparkMember&&!f.summon&&f.p.aug.has('IonicSpark19_OurHeartsAligned')){
      const m=f.team;m.ionicMana=(m.ionicMana||0)+spent;
      while(m.ionicMana>=650){m.ionicMana-=650;obtain(f,'sparkProcs');for(let q of units(f,true))if(q.q.sparkMember&&!q.summon)shield(q,.10*q.h,6)}
    }
    if(f.art||f.team.pact)artifactCast(f,c);
    if(f.q.hype)obtain(f,'hypeCasts');
    if(c===1&&f.q.front)grow(f,f.baseH*f.q.front);
    if(f.p.buff?.castPower)f.amp+=f.p.buff.castPower;
    f.busy=t+max(dt,busy);f.lockEnd=t+max(dt,lock);f.channel=c;
    for(let item of state[1-f.z].shred)if(item.hp>0&&dist(f,item)<2.5)hit(item,f,spent*item.q.spark,true,0,false,2);
    function resolve(){
      if(f.hp<=0||f.channel!==c)return;
      if(!(u?.hp>0))u=target(f);if(!u)return;
      let off=f.shields.length;
      activate(f,u,c);
      if(protect&&f.shields.length>off){f.shieldLock=true;for(let j=off;j<f.shields.length;j++)f.shields[j][3]=true;f.lockEnd=max(f.lockEnd,f.shields[off][0])}
    }
    if(delay>dt/2)later(delay,resolve);else resolve()
  }
  function heroCast(f,u,c){
    const {hero:h,k,n}=f,primary=h.a[n-1],second=h.b?.[n-1]||0;
    if(k==='Olaf'){f.emp=2+c;return}
    if(k==='Annie'){strike(f,u,primary*f.ap,second*f.ap,2,3,true);return}
    if(k==='Renekton'){for(let j=0;j<6;j++)hit(f,u,primary*f.phys,false);return}
    if(k==='Elise'){
      function bite(q,ratio,left){
        if(!q||q.hp<=0||f.hp<=0||left===0)return;
        hit(f,q,primary*f.ap*ratio*(q.tank?1.4:1),true);
        if(q.pending>=q.hp+q.bar){
          f.hidden=f.busy=max(f.busy,t+.5);
          later(.50,()=>{if(f.hp<=0)return;let next=closest(f,16,f,4).sort((a,b)=>a.hp-b.hp)[0];if(next){leap(f,next);record(f,'recast',.70);bite(next,.70,left-1)}})
        }
      }
      bite(u,1,12);return
    }
    if(k==='Kennen'){
      let end=far(f,3)||u;leap(f,end);let line=closest(f,7,f,1);
      if(!line.includes(end))line.push(end);
      for(let q of line)hit(f,q,primary*f.ap,true);
      later(.25,()=>{for(let q of line){hit(f,q,second*f.ap,true);hit(f,q,2*((f.p.mem.kenKills||0)+(extra[f.z].kenKills||0)),false,0,true)}});
      return
    }
    if(k==='Lillia'){
      let a=closest(f,12,f,3).sort((u,v)=>(u.dust||0)-(v.dust||0)||dist(f,v)-dist(f,u));
      leap(f,a[0]||u);
      for(let q of closest(f,7,f,1)){
        hit(f,q,primary*f.ap,true);q.dust=(q.dust||0)+1;
        let each=second*f.ap/16;
        for(let j=1;j<=16;j++)later(j,()=>{if(q.hp>0)hit(f,q,each,true);if(j===16)q.dust--})
      }
      return
    }
    if(k==='Sett'){
      const ratio=q=>f.phys+(q.tank&&f.bias?.45:0);
      hit(f,u,primary*ratio(u),false);
      let list=[u,...closest(f,5,u,3).filter(q=>q!==u).sort((a,b)=>dist(f,a)-dist(f,b))];
      let chain=0;
      for(let q of list){
        if(q!==u){if(!chain)break;hit(f,q,second*ratio(q)*chain,false)}
        if(q.hp+q.bar-q.pending<q.h*.14){hit(f,q,2*q.h+q.bar,false,0,true);record(f,'execute',++chain)}
      }
    }
  }
  function activate(f,u,c){
   if(f.hero){heroCast(f,u,c);return}
   if(f.k==='Rell')update(f);
   let {A,B,C,E,k,n,v}=f,team=f.p.active,own=f.p;
   let arr,val,o;
   switch(k){
    case 'Elise':if(c===1)grow(f,B);else heal(f,C);o=mainThreat(f);o=ray(f,o,units(f),14,.44)[0]||o;stun(o,1.5,f);hit(f,o,A,true);break;
    case 'Katarina':for(let q of strike(f,u,A,A,1,6,true))q.exposed=t+8;hit(f,u,B,true);break;
    case 'Kayn':linear(f,u,A,A,2,false);leap(f,u);break;
    case 'Kobuko':repeat(8,()=>heal(f,A+.01*f.h));break;
    case 'Lillia':heal(f,B);for(let q of strike(f,u,A,A,1,7,true))q.weak=t+5;break;
    case 'Neeko':for(let j=0;j<3;j++)hit(f,u,A,true);break;
    case 'Sett':heal(f,A+.04*f.h);for(let j=0;j<2;j++)hit(f,u,.07*f.h,false);break;
    case 'Taric':shield(f,A);shield(f,f.p.aug.has('GroupHugII')?A*.25:0);o=friends(f,5,true).filter(q=>q.hp<q.h).sort((i,j)=>dist(i,f)-dist(j,f))[0];shield(o,A);break;
    case 'Varus':for(let q of strike(f,u,A,B,1,7,false))q.slow=t+4;break;
    case 'Yunara':break;
    case 'Ziggs':strike(f,u,B,C,1,7,true);break;
    case 'Zoe':o=far(f);val=max(0,A-(o.hp+o.bar)*(1+.01*o.mr));hit(f,o,A,true);if(val)hit(f,closest(f,2,o)[1],val,true);break;
    case 'Annie':shield(f,B);for(let q of cone(f,u,A,A,2,true))burn(q,.01,4);break;
    case 'Ashe':f.emp=6;break;
    case 'Camille':strike(f,u,B,B,1,3,false);break;
    case 'Ezreal':val=f.bias?1.25:1;strike(f,u,A*val,B*val,f.bias&&c%3===0?2:1,6,false);break;
    case 'Gragas':f.buff=t+5;break;
    case 'Illaoi':heal(f,B);linear(f,u,A,A,2,true);if((own.fame||0)>=175)obtain(f,'gold');else obtain(f,'fame',3+min(7,Math.floor(own.g/10)));break;
    case 'Jax':val=hit(f,u,A,true);heal(f,.2*val);boost(f,0,0,.15);if(team.EDM)for(let q of closest(f,2))ray(f,q,units(f),14,.43).forEach((e,j)=>hit(f,e,B*.6**j,true));break;
    case 'Karthus':hit(f,u,A,true);if(u.pending>=u.hp+u.bar)later(.5,()=>{let h=target(f);if(h)hit(f,h,A*.7,true)});break;
    case 'Lucian':for(let j=0;j<2;j++)hit(f,u,A,false);f.x=min(6.5,max(0,f.x+(r()<.5?1:-1)));break;
    case 'Lulu':o=friends(f,1,true)[0]||f;if(c%2){o.boost=t+5;o.rate=(v[0]-.35)*f.ap;o.grav=B}else{grow(o,C);later(5,()=>{o.h=max(1,o.h-C);o.hp=min(o.hp,o.h)});repeat(5,()=>{if(o.hp>0)for(let q of closest(f,5,o,1))hit(f,q,B,true)})}break;
    case 'Lux':strike(f,u,A,B,6,2,true);break;
    case 'Nasus':repeat(5,()=>{if(f.hp<=0)return;heal(f,A);for(let q of units(f,true))if(q!==f&&dist(q,f)<=2.5)heal(q,B);for(let q of closest(f,7,f,2)){hit(f,q,C,true);if(q.h<f.h)q.exposed=t+2}});break;
    case 'Qiyana':{let chance=opt?.ringChance??.25,z=r();if(z>=1-chance){obtain(f,'gold');obtain(f,'rings');val=Math.floor(r()*3)}else val=Math.floor(3*z/(1-chance))}{let d=f.total,m=val===0?1.2:1;linear(f,u,A*m,B*m,3,false);if(val===1)heal(f,(f.total-d)*.2);if(val===2)mana(f,10,4)}leap(f,u);break;
    case 'RenataGlasc':for(let q of closest(f,3,u)){poison(f,q,A*(q===u?2:1));q.exposed=t+(q.n<n?6:3)}break;
    case 'Renekton':grow(f,A);strike(f,u,B+.08*f.h,B+.08*f.h,1,6,false);break;
    case 'Samira':for(let j=0;j<10;j++)hit(f,u,A,false);break;
    case 'Seraphine':strike(f,u,A,A*.23,10,own.mem.rising>=4?10:own.mem.rising?3:1,true);break;
    case 'Tristana':arr=closest(f,3,u);arr.forEach((q,j)=>hit(f,q,j===arr.length-1?B:A,false));break;
    case 'Amumu':heal(f,B);for(let q of closest(f,4)){hit(f,q,A,true);stun(q,v[2],f)}break;
    case 'Bard':if(f.horn){obtain(f,'meeps');record(f,'meep',1);if(t>=30)f.horn=false}else ray(f,u,units(f),14,.82).forEach((q,j)=>hit(f,q,A*max(.25,.7**j),true));break;
    case 'Braum':shield(f,B+.1*f.h);for(let q of strike(f,u,A,A,1,6,true))stun(q,1,f);break;
    case 'Briar':heal(f,B);o=far(f,3)||u;leap(f,o);strike(f,o,A,A,1,6,false);f.emp=3;break;
    case 'Draven':hit(f,u,A,false);repeat(3,()=>split(f,closest(f,6,u,1),B,false));break;
    case 'Ekko':heal(f,B+f.rebound);f.rebound=0;hit(f,u,A,true);break;
    case 'Evelynn':for(let q of ray(f,u,units(f),1,0,0))hit(f,q,q===u?A:B,true,.35);break;
    case 'Galio':shield(f,B+.1*f.h);o=mainThreat(f);stun(o,1,f);hit(f,o,A,true);break;
    case 'Kaisa':boost(f,0,0,.15);break;
    case 'KSante':shield(f,A);for(let q of closest(f,4,u,1)){hit(f,q,B,false);stun(q,1.25,f);q.to=f}break;
    case 'Malzahar':repeat(4,()=>{if(f.hp<=0)return;let h=u.hp>0?u:target(f);if(h){hit(f,h,A/4,true);for(let q of closest(f,7,h,1)){q.shred=t+4;hit(f,q,B,true)}}},.5);break;
    case 'Senna':if(u.marked===f.i){hit(f,u,B,false);u.marked=-1;f.amp+=.08}else{hit(f,u,A,false);u.marked=f.i}break;
    case 'Swain':if(c===1)grow(f,A);else heal(f,C);f.aura=B+(c-1)*E;break;
    case 'Syndra':hit(f,u,A,true);hit(f,units(f).filter(q=>q!==u).sort((i,j)=>i.items-j.items||dist(f,j)-dist(f,i))[0],B,true);break;
    case 'Tibbers':shield(f,A);if(f.form)f.haste=t+6;break;
    case 'Viego':for(let j=0;j<10+Math.floor((own.takedowns||0)/8);j++)hit(f,u,A,false);break;
    case 'Ahri':val=min(14,6+(c-1)*v[1]);if(val<14){for(let j=0;j<val;j++)hit(f,u,A,true)}else{hit(f,u,C,true);arr=closest(f,10,u,2);for(let j=0;j<14;j++)hit(f,arr[j%arr.length],A,true)}break;
    case 'Alistar':heal(f,A*(2-f.hp/f.h));for(let q of strike(f,u,B,B,3,8,true))stun(q,v[2],f);break;
    case 'Alune':arr=closest(f,9,u,2);hit(f,u,A,true);split(f,arr,B,true);if(f.bias)for(let j=0;j<5;j++)hit(f,u,C,true);if(u.pending>u.hp+u.bar)split(f,arr.slice(1,3),u.pending-u.hp-u.bar,true);break;
    case 'Aurora':arr=bestRay(f,u,units(f),.69).sort((i,j)=>j.hp-i.hp);arr.forEach((q,j)=>hit(f,q,j<2?A:B,true));break;
    case 'Garen':heal(f,A+.12*f.h);for(let q of strike(f,u,B,B,3,5,false))q.weak=t+4;break;
    case 'Graves':f.emp+=2;leap(f,u);break;
    case 'Jinx':val=16+Math.floor(max(0,f.speed/f.baseAS-1)/.35);arr=closest(f,4,u,2);for(let j=0;j<val;j++)hit(f,arr[j%arr.length],A,false);break;
    case 'Kayle':f.buff=t+4.5;f.arrows=0;f.range=15;later(4.5,()=>{if(f.hp>0){let q=target(f);if(q)strike(f,q,B+C*f.arrows,B,2,6,true);f.range=D.units[k].base[5]}});break;
    case 'Leona':shield(f,A);arr=closest(f,4);for(let j=0;j<v[1];j++){o=arr[j%arr.length];hit(f,o,C,true);o.mr-=4}break;
    case 'Locke':o=far(f,4)||u;for(let j=0;j<3;j++){hit(f,o,B,true);o.marked=f.i;o.bleed++}leap(f,o);hit(f,o,C,true);break;
    case 'Mel':arr=closest(f,3);for(let j=0;j<v[0];j++){o=arr[j%arr.length];hit(f,o,B*(1+.05*Math.floor(o.blues++/3)),true)}break;
    case 'Shyvana':shield(f,C+.10*f.h);break;
    case 'Thresh':heal(f,A);f.reduced=t+3;for(let q of closest(f,3)){hit(f,q,B,true);grow(f,B);q.h=max(1,q.h-B);q.hp=min(q.hp,q.h)}break;
    case 'Vayne':f.emp=3;if(f.lock<=t){f.reduced=t+2;f.lock=t+4}break;
    case 'Wukong':heal(f,A+.08*f.h);arr=closest(f,6,f,2);if(!arr.length)arr=[u];for(let j=0;j<6;j++){o=arr[j%arr.length];hit(f,o,B,false);o.ar-=5;o.mr-=5;f.ar+=5;f.mr+=5}break;
    case 'Xayah':for(let j=0;j<v[0];j++){hit(f,u,B,false);u.ar-=1}break;
    case 'Yasuo':if(c%3===0){hit(f,u,B,false);stun(u,1,f);strike(f,u,C,C,n===3?2:1,6,false)}else linear(f,u,A,A,3,false);leap(f,u);break;
    case 'Yone':arr=closest(f,3,u,2);for(let j=0;j<v[1]+(f.bias?2:0);j++)hit(f,arr[j%arr.length],C,false,f.bias?.3:0);hit(f,u,E,false,f.bias?.3:0);break;
    case 'Yorick':heal(f,A+.08*f.h);repeat(3,()=>{for(let q of closest(f,5,f,2))hit(f,q,B,true)});later(3,()=>{for(let q of closest(f,5,f,2)){hit(f,q,C,true);q.slow=t+4}});break;
    case 'Yuumi':hit(f,u,A,true);u.disc++;u.discBase+=A;if(u.disc>=5){hit(f,u,.45*u.discBase,true);split(f,closest(f,5,u).slice(1),.45*u.discBase,true);u.disc=u.discBase=0}break;
    case 'Zac':val=n===3?1:2;f.reduced=t+val;heal(f,A+.12*f.h);later(val,()=>{if(f.hp>0){leap(f,u);for(let q of closest(f,6,u,1)){hit(f,q,B,true);stun(q,.75,f)}}});break;
    case 'AkaliTD':f.hidden=f.reduced=t+1;hit(f,u,A*(u.tank?1.5:1),true);split(f,closest(f,12,u,n===3?8:2),B,true);leap(f,u);break;
    case 'AkaliKDA':{
      arr=bestRay(f,u,units(f),.62,false);const path=f.team.paint??=new Set();
      if(arr.length){
        let cells=[];for(let y=0;y<8;y++)for(let c=0;c<7;c++)cells.push({x:c+(y%2?0:.5),y});
        let end=arr.at(-1);for(let cell of ray(f,end,cells,dist(f,end),.63))path.add(2*cell.x+16*cell.y);
        for(let q of arr){hit(f,q,A,false);q.paint=true}
        leap(f,end)
      }
      if(c%3===0)for(let q of units(f))if(q.paint||path.has(2*q.x+16*q.y))hit(f,q,B,false);break
    }
    case 'Aphelios':arr=closest(f,3);for(let q of arr)hit(f,q,B,false);arr=units(f);for(let j=0;j<16;j++)hit(f,arr[j%arr.length],C,false);f.haste=t+4;break;
    case 'DrMundo':repeat(n===3?4:5,()=>{heal(f,(B+(n===3?1:.12)*f.h)/(n===3?4:5));for(let q of closest(f,7,f,n===3?5:2))hit(f,q,C+f.h*(n===3?.04:.01),true)});break;
    case 'Gwen':arr=units(f).filter(q=>abs(q.y-u.y)<.60);for(let q of arr)hit(f,q,C+E/arr.length,true);if(arr.length===1)mana(f,n===3?200:50,4);break;
    case 'Janna':for(let q of closest(f,3))hit(f,q,A,true);if(c===(n===3?1:4))repeat(45,()=>{for(let q of units(f))hit(f,q,B/45,true)});break;
    case 'LeeSin':for(let j=0;j<min(9,c+1+(n===3?6:0));j++)switch(j%3){case 0:strike(f,u,A,A*.4,2,5,false);break;case 1:strike(f,u,B,B*.5,1,5,false);stun(u,n===3?10:1,f);break;default:hit(f,u,C,false);if(u.marked===f.i)hit(f,u,C*4,false,0,true);u.marked=f.i}break;
    case 'MissFortune':arr=closest(f,6,u);for(let j=0;j<12;j++)hit(f,arr[j%arr.length],A*max(.2,.7**j),false);break;
    case 'Mordekaiser':f.reduced=t+1;ray(f,u,units(f),14,1.35).forEach((q,j)=>{hit(f,q,A*(j<4?1.25:1),true);if(j<4)leap(q,f)});if(!f.form){f.vamp+=.2;f.range++;f.form=1}break;
    case 'Nidalee':if(f.hp>f.h*.75)f.form=1;if(f.form){arr=closest(f,4);for(let j=0;j<(n===3?99:4);j++)hit(f,arr[j%arr.length],A*(1+j*(n===3?.75:.4)),true);leap(f,u)}else{heal(f,B);hit(f,u,C,true);later(.5,()=>{for(let j=0;j<3;j++)strike(f,u,E,E,1,4,true)})}break;
    case 'Nunu':f.form++;if(f.form===5){f.team.disco=true;for(let q of units(f,true))boost(q,0,0,1.25)}break;
    case 'Pyke':for(let q of strike(f,u,A,B,2,5,false))if(q.hp-q.pending+q.bar<=q.h*(.08+(n===3?.85:.02)*f.ap))hit(f,q,q.hp+q.bar+999,false,0,true);break;
    case 'Rell':if(f.form!==2){shield(f,A);repeat(4,()=>{if(f.hp>0)for(let q of closest(f,3))hit(f,q,B,true)})}else{hit(f,u,C,true);split(f,closest(f,5,u,2),E,true);leap(f,u)}break;
    case 'Taliyah':if(n===3||c%3===0){for(let q of bestRay(f,u,units(f),.76)){hit(f,q,B+q.h*[0,.03,.04,.5][n]*f.ap,true);stun(q,.75,f)}}else for(let j=0;j<3;j++)hit(f,u,A,true);break;
    case 'Teemo':for(let q of closest(f,12,u,3)){hit(f,q,C*max(.25,1-.2*dist(q,u)),true);poison(f,q,A);q.virus=f.i+1}break;
    case 'TwistedFate':f.emp=5;break;
    case 'Vi':shield(f,A,2);for(let q of friends(f,n===3?10:2,true))shield(q,B,2);val=f.total;arr=closest(f,7,u,2);for(let j=0;j<(n===3?40:5)+!!team.EDM;j++)for(let q of arr)hit(f,q,q===u?C:E,false);if(team.EDM)heal(f,.15*(f.total-val));break;
    case 'Vladimir':if(n===3||c%5===0){for(let q of units(f))hit(f,q,B*max(.1,1-.1*dist(u,q)),true)}else for(let q of closest(f,3)){hit(f,q,A,true);q.exposed=t+3}break;
    case 'Zeri':{
      const from=[{x:0,y:1},{x:6.5,y:2},{x:0,y:5},{x:6.5,y:6},{x:2,y:7},{x:4.5,y:0}];
      from.forEach((o,j)=>{
        const shot=()=>{if(f.hp<=0)return;let aim=u.hp>0?u:target(f);if(aim)for(let q of ray(o,aim,units(f),14,.48))hit(f,q,A,false,.35)};
        if(j)later(j*.16,shot);else shot()
      });break
    }
    case 'BaronNashor':arr=units(f);for(let q of arr){stun(q,1,f);hit(f,q,A,false);hit(f,q,B/arr.length,true);if(c===1){let z=n===1?.05:.3;boost(q,-z,-z,-z);q.crit=max(0,q.crit-z);boost(f,z,z,z);f.crit=min(1,f.crit+z)}}for(let j=0;j<32;j++)hit(f,arr[j%arr.length],C,false);break;
    case 'Rakan':arr=closest(f,12,u,f.clone?1:2);for(let j=0;j<(n===3?32:8);j++)hit(f,arr[j%arr.length],A,true);if(!f.clone)for(let q of arr)stun(q,.75,f);leap(f,u);break;
    case 'Smeech':shield(f,A,n===3?10:3);strike(f,u,B,B,2,6,false);for(let j=0;j<4;j++)hit(f,u,C+E*f.stacks,false);obtain(f,'beats',f.stacks);f.stacks=0;break;
    case 'Sona':arr=units(f);split(f,arr,C,true);for(let q of arr)stun(q,n===3?30:2,f);arr=units(f,true);for(let q of arr)shield(q,E/arr.length,n===3?10:5);break;
    default:throw Error('Missing cast '+k)
   }
  }
  const DIR=[[1,0],[-1,0],[.5,1],[-.5,1],[.5,-1],[-.5,-1]];
  function empty(x0,y0,except){
    if(x0<0||x0>6.5||y0<0||y0>7)return false;
    for(let q of x)if(q!==except&&q.hp>0&&q.x===x0&&q.y===y0)return false;
    return true
  }
  function step(f,u){
    if(f.move>t)return false;
    let dir=null,best=999;
    for(let [dx,dy] of DIR){
      let x0=f.x+dx,y0=f.y+dy;
      if(!empty(x0,y0,f))continue;
      let next=max(abs(y0-u.y),abs(x0-u.x)+abs(y0-u.y)*.5);
      if(f.fromX===x0&&f.fromY===y0)next+=2;
      if(next<best){best=next;dir=[x0,y0]}
    }
    if(dir){f.fromX=f.x;f.fromY=f.y;f.x=dir[0];f.y=dir[1]}
    f.move=t+(f.art?.mittens?.20:f.art?.indomitable?1.5:t>=30?.25:f.q.flight?(f.hp<f.h*.5?.20:.33):.5);
    if(!dir||best>dist(f,u)+.5)f.to=null;
    return !!dir
  }
  function leap(f,u,behind=false){
    if(!u)return;
    let pick=null,best=99;
    for(let [dx,dy]of DIR)if(empty(u.x+dx,u.y+dy,f)){let d=dist(f,{x:u.x+dx,y:u.y+dy});if(behind)d+=4*(f.z?dy:-dy);if(d<best){pick=[u.x+dx,u.y+dy];best=d}}
    if(pick){f.x=pick[0];f.y=pick[1];f.move=t+.25}
  }
  function threshold(f){
    let q=f.q,h=f.hp/f.h;
    if(q.justice&&f.justice!==(h>.50)){let n=q.justice*(h>.5?1:-1);f.justice=h>.5;boost(f,n,n);trigger(f,'HandOfJustice')}
    if(h<=.60&&q.sterak&&!(f.itemsUsed&1)){f.itemsUsed|=1;shield(f,q.sterak*f.h,q.sterak>=.8?6:4,true);trigger(f,'SteraksGage')}
    if(h<=.50&&q.bt&&!(f.itemsUsed&2)){f.itemsUsed|=2;shield(f,.25*q.bt*f.h,60);f.vamp+=.15*q.bt;trigger(f,'Bloodthirster')}
    if(h<=.40&&q.vow&&!(f.itemsUsed&4)){f.itemsUsed|=4;shield(f,(q.vow===2?.5:q.vow*.2)*f.h,60);mana(f,q.vow*15,4);trigger(f,'ProtectorsVow')}
    if(h<=.40&&f.art?.zhonya&&!(f.itemsUsed&16)){
      f.itemsUsed|=16;f.hidden=f.eclipsed=t+3;f.immune=max(f.immune,t+3);trigger(f,'Artifact_ZhonyasParadox')
    }
    if(h<=.40&&q.edge&&!(f.itemsUsed&8)){
      f.itemsUsed|=8;f.hidden=f.eclipsed=t+1;f.stunEnd=f.dot=f.wound=f.slow=f.weak=f.shred=f.sunder=f.exposed=0;
      f.paint=false;heal(f,q.edge*(f.h-f.hp));trigger(f,'EdgeOfNight')
    }
    if(f.k==='Shyvana'&&!f.form&&h<=(f.n===3?.95:.7)){f.form=1;grow(f,f.v[0]);boost(f,0,0,f.n===3?2.5:1.5);record(f,'form',1)}
    if(f.k==='Kayn'&&!f.form&&h<=.7&&f.bias){f.form=1;f.hidden=t+1;record(f,'form',1)}
    if(f.k==='Tibbers'&&!f.form&&(h<=.30||x.some(o=>o.z===f.z&&o.k==='Annie'&&o.hp<=0))){f.form=1;grow(f,f.v[1]);boost(f,1);f.haste=t+6;record(f,'form',1)}
    if(f.k==='Garen'&&h<=.35&&!f.form){f.form=1;shield(f,.4*(f.heals+f.shielded))}
    if(f.k==='Rell'&&!f.form&&h<=.5){
      f.form=1;f.busy=t+1.5;record(f,'form',1);
      for(let j=1;j<=6;j++)later(.25*j,()=>{if(f.hp>0){heal(f,f.h/6);if(j===6){f.form=2;f.maxMana=max(10,f.maxMana-45);record(f,'form',2)}}})
    }
    if(f.k==='Nidalee'&&f.form&&h<.50){f.form=0;f.y=f.z?7:0;f.x=f.z?round(f.x):min(6.5,Math.floor(f.x)+.5);f.to=null}
    if(h<.5&&f.p.aug.has('PlotArmor')&&!f.plot){f.ar+=30;f.mr+=30;f.plot=true}
  }
  function effect(f){
    if(f.q.kda>=5){let v=f.q.kda>=10?1.25:1;shield(f,f.h*.12*v,8)}
    if(f.q.kda>=7)f.song=t+8;
  }
  function spotlight(f){
    let a=f.q.manager;if(!a)return;
    const v=1+(f.q.mgr||0);boost(f,.06*v,.06*v);if(a>=2)mana(f,8*v);
    let paid=a>=3?1:0;
    if((f.p.aug.has('Augment19_Manager_ManagementTrack')||f.p.aug.has('Augment19_Manager_ManagementTrackPlus'))&&r()<.50)paid++;
    if(paid){obtain(f,'gold',paid);obtain(f,'managerG',paid)}
  }
  function addCopy(f,summon=0,at=null){
    const j=x.length;
    let g={...f,i:j,h:f.h*.5,hp:f.h*.5,bar:f.bar*.5,amp:f.amp*.3,charge:.38+r()*.26,clone:true,shields:[],to:null,summon};
    if(summon){
      const idol=summon===1,large=summon===3;
      g.art=null;g.hero=null;g.ride=null;g.rush=0;g.k=idol?'InfernalIdol':large?'IronMaiden':summon===4?'TrainingDummy':summon===5?'Statue':'Ghoul';
      // Unpublished summon stat curves. Explicitly scoped to the model.
      const stars=f.p.line.reduce((s,k)=>s+(D.units[k].traits.includes(idol?'Rock':'Pentakill')?(f.p.own[k]>=9?3:f.p.own[k]>=3?2:1):0),0);
      g.h=g.hp=idol?500+stars*145:large?1800:350+40*stars;
      g.h=g.hp=g.h*summonScale;g.attack=(idol?42+stars*6:large?120:28+stars*4)*summonScale;g.amp=1;g.bar=g.shielded=0;g.speed=.75;
      g.tank=idol;g.reaper=false;g.vamp=0;g.zone=false;g.firstTick=0;g.move=0;g.dot=0;g.buff=0;g.dotRate=.01;g.marked=-1;g.disc=g.virus=g.emp=g.dur=g.deathBy=g.reduced=g.stunEnd=g.slow=g.vamp=0;g.ar=g.mr=idol?45:25;g.range=1;g.crit=.25;g.critMult=1.4;
      g.q={...f.q};for(let k in g.q)g.q[k]=0;
      g.defense=1;g.dur=0;g.precision=0;g.immune=0;g.mana=g.maxMana=0;g.hidden=0;
      g.taken=g.total=g.at=g.seq=g.busy=g.lockEnd=g.pending=g.spent=g.heals=g.hitMana=g.regenMana=g.autoMana=g.blocked=g.contributed=g.takedowns=0;
      g.deathBy=null;g.x=at?.x??(g.z?3.5:3);g.y=at?.y??(g.z?4:3)
    }
    if(!empty(g.x,g.y,g))leap(g,g);
    x.push(g);living[g.z]++;record(g,'summon',g.h);return g
  }
  function support(all,p,team){
    const aug=p.aug;
    if(!aug.size)return;
    // Select a support holder for each aura by weighted coverage.
    for(let [id,radius] of [['ChaliceOfPowerAugment',2],['ZekesHeraldAugment',2],['RanduinsOmenAugment',1]]){
      if(!aug.has(id))continue;
      let chosen=[],maxScore=0;
      for(let h of all){
        let group=all.filter(f=>radius===1?dist(f,h)<1.01:f.y===h.y&&abs(f.x-h.x)<=2);
        let score=group.reduce((s,f)=>s+(radius===1?f.tank?2:1:f.magic===(id==='ChaliceOfPowerAugment')?2:1)+.33*f.items,0);
        if(score>maxScore){chosen=group;maxScore=score}
      }
      for(let f of chosen){
        if(radius===1){f.ar+=40;f.mr+=40}
        else if(id==='ZekesHeraldAugment')boost(f,0,0,.33);
        else{f.regen++;boost(f,0,.25)}
      }
    }
    let tier=aug.has('DangerousDuetIII')?3:aug.has('DangerousDuetII')?2:aug.has('DangerousDuet')?1:0;
    if(tier){
      let adj=f=>all.filter(o=>o!==f&&dist(o,f)<=1.01);
      for(let f of all){let v=adj(f);if(v.length===1&&adj(v[0]).length===1){f.dur+=[0,.03,.05,.08][tier];f.amp+=[0,.05,.08,.14][tier]}}
    }
    let stage=Math.floor(p.stage/10),base=(550+stage*210)*summonScale;
    for(let token of ['Dummify','ArmorStand','Pinata','TheTower','Omelas','ZZRotAugment'])if(aug.has(token)){
      let f=addCopy(all[0],4);
      f.k=token;f.tank=true;f.ar=f.mr=30;f.speed=f.attack=0;f.still=true;f.crit=0;
      f.h=f.hp=token==='Dummify'?p.mem.dummy||base:base;
      if(token==='ArmorStand'){
        let names=['BrambleVest','DragonsClaw','WarmogsArmor','GargoyleStoneplate','SunfireCape','SteadfastHeart'];
        for(let j=0;j<2;j++){
          let it=names[Math.floor(r()*names.length)];
          if(it==='BrambleVest'){f.ar+=50;f.h*=1.06;f.q.bramble++}
          if(it==='DragonsClaw'){f.mr+=60;f.h*=1.09;f.q.dragon+=.025}
          if(it==='WarmogsArmor')f.h=(f.h+550)*1.18;
          if(it==='GargoyleStoneplate'){f.h+=100;f.ar+=25;f.mr+=25;f.q.stone+=10}
          if(it==='SunfireCape'){f.h+=150;f.ar+=20;f.q.sun=.01;team.sun.push(f)}
          if(it==='SteadfastHeart'){f.h+=300;f.ar+=20;f.dur+=.05;f.q.fixed=.10}
        }
      }
      if(token==='Pinata')f.h+=450;
      if(token==='TheTower')f.h*=1.4;
      if(token==='Omelas'){f.dur=.6;team.omen=f}
      if(token==='ZZRotAugment'){f.attack=45+10*stage;f.speed=.75;f.still=false;f.h*=1.6}
      f.hp=f.h;
    }
  }
  function credit(f,u){
    if(!f.q.penta)return;
    (u.pentaHits??={})[f.k]=t
  }
  function countTakes(f,killer){
    const e=extra[killer.z];
    if(f.pentaHits){
      let arr=Object.entries(f.pentaHits).filter(([,tm])=>t-tm<=.8);
      for(let [k,tm]of arr){
        e.lastEight??={};e.lastEight[k]=(e.lastEight[k]||0)+1
      }
      let rank=k=>killer.p.feature.bands.indexOf(k);
      let k=arr.filter(([,tm])=>t-tm<=.5).map(([k])=>k).sort((i,j)=>rank(i)-rank(j))[0];
      if(k){e.lastFive??={};e.lastFive[k]=(e.lastFive[k]||0)+1}
    }
  }
  function band(z){
    let p=teams[z],team=state[z],all=x.filter(f=>f.z===z&&!f.summon),enemy=x.filter(f=>f.z!==z);
    let members=all.filter(f=>f.q.beach);
    if(members.length){
      // Place instruments on vacant team hexes by maximizing weighted coverage.
      for(let j=0;j<(p.active.BeachPop>=2?2:1);j++){
        let best=0,origin=null;
        for(let y=z?4:0;y<(z?8:4);y++)for(let col=0;col<7;col++){
          let o={x:col+(y%2?0:.5),y};if(!empty(o.x,o.y))continue;
          let val=0;for(let f of all)if(!f.zone&&dist(f,o)<=1.01)val+=f.q.beach?(4+f.items*1.5):1;
          if(val>best){best=val;origin=o}
        }
        if(!origin)break;
        for(let f of all)if(!f.zone&&dist(f,origin)<=1.01){
          f.zone=true;if(f.q.beach)boost(f,0,0,f.q.beach===1?.25:.45)
        }
      }
    }
    support(all,p,team);
    if(p.active.Rock){let f=all.find(g=>g.q.rock);if(f)team.rock=addCopy(f,1)}
    if(p.tr.KDA>=13)for(let f of enemy)stun(f,.8);
    if(p.tr.KDA>=15)team.song=all.find(f=>f.q.kda);
    for(let f of all){
      let q=f.q;
      if(f.k==='Evelynn'){let o=target(f);if(o){f.to=o;leap(f,o,true)}}
      if(f.k==='Rakan')for(let j=0;j<(f.n===3?9:2);j++)addCopy(f);
      if(f.k==='Amumu'&&!all.some(u=>f!==u&&dist(f,u)<=1.01)){let v=[0,25,40,55][f.n];f.ar+=v;f.mr+=v}
      if(f.k==='Gwen')f.hidden=12;
      if(f.k==='Annie'&&f.hero){f.ride=all.find(o=>o.k==='Tibbers');if(f.ride){f.hidden=f.eclipsed=99;f.x=f.ride.x;f.y=f.ride.y;record(f,'ride',1)}}
      if(f.k==='Janna')for(let u of enemy)if(abs(u.x-f.x)<=.75)stun(u,[0,1.25,1.75,99][f.n],f);
      if(f.k==='TwistedFate'){
        let ally=all.filter(e=>e!==f).sort((a,b)=>dist(f,a)-dist(f,b))[0];
        for(let u of [f,ally])if(u){boost(u,0,0,.15);u.q={...u.q,burn:max(.01,u.q.burn),fire:max(3,u.q.fire)}}
      }
      if(f.art)artifactStart(f,all);
      if(q.kda)effect(f);
      if(q.crown)shield(f,f.h*q.crown,8);
      if(q.manager)spotlight(f)
    }
  }
  function pulse(z){
    const team=state[z],p=teams[z],a=p.active;
    if(t%3===0&&p.aug.has('IonicSpark19_LightUpTheSky')){
      let src=x.find(q=>q.z===z&&q.hp>0&&!q.summon)||teamClass(z);
      for(let q of units(src).sort((x,y)=>y.hp-x.hp).slice(0,3))hit(src,q,q.h*(.05+.01*(p.tr.IonicSpark||0)),true,0,false,2)
    }
    if(t===8&&p.tr.KDA>=13)for(let f of x)if(f.z!==z&&f.hp>0)stun(f,.8);
    if(team.song&&t<=16)for(let u of x)if(u.z!==z&&u.hp>0)hit(team.song,u,.01*u.h,true,0,false,2);
    if(a.Classical)for(let u of x)if(u.z!==z&&u.hp>0&&u.exposed>t){obtain(teamClass(z),'captivated');team.bonus++;if(team.bonus%6===0)team.classical+=.01}
    if(team.rock?.hp>0){
      const idol=team.rock;
      if(t%2===0&&p.aug.has('DemonVision19_RockAllNite'))for(let o of x)if(o.z===z&&o.hp>0&&o.q.rock)boost(o,.01,.01);
      if(a.Rock>=3&&t%6===0)for(let u of closest(idol,4))hit(idol,u,2.4*idol.attack,true,0,false,2);
      if(a.Rock>=4&&t%3===0){
        for(let u of closest(idol,2))hit(idol,u,.18*team.rockDmg,true,0,false,2);team.rockDmg=0
      }
    }
    if(p.line.includes('Nunu'))for(let f of x)if(f.z===z&&f.hp>0)heal(f,.008*f.h);
    if(team.guards===0&&a.Bodyguard&&!team.guardGone){team.guardGone=true;for(let f of x)if(f.z===z){f.ar-=15;f.mr-=15}}
    if(t%2===0)for(let e of team.sun)if(e.hp>0){let u=closest(e,8,e,2).sort((a,b)=>a.dot-b.dot)[0];if(u){burn(u,e.q.sun,10);trigger(e,'SunfireCape')}}
  }
  function teamClass(z){return x.find(f=>f.z===z)}
  function second(f){
    const q=f.q;
    if(f.summon){
      if(f.k==='TheTower'&&t%4===0)for(let o of closest(f,3))hit(f,o,o.h*.05,false,0,true,2);
      if(f.q.dragon&&t%2===0)heal(f,f.q.dragon*f.h);
      return
    }
    if(f.p.aug.has('HeartOfSteel')&&t%10===0&&f.p.eq[f.k]?.includes('SteadfastHeart'))obtain(f,'steel');
    if(f.ride?.hp>0)boost(f,0,.04);if(f.rush)boost(f,.09);
    if(q.dragon&&t%2===0)heal(f,q.dragon*f.h);
    if(q.spirit)heal(f,q.spirit*(f.h-f.hp));
    if(q.arch&&t%5===0){boost(f,0,q.arch);trigger(f,'ArchangelsStaff')}
    if(q.haste)boost(f,0,0,q.haste);
    if(q.swift&&t%2===0&&t<=10)boost(f,0,0,q.swift);
    if(q.manager&&t%5===0)spotlight(f);
    if(q.kda&&t===8)effect(f);
    if(q.ionic&&t%4===0){
      heal(f,.02*f.h);boost(f,0,0,.07);obtain(f,'gifts');
      if(q.ionic>=2){if(f.magic)boost(f,0,.25);else boost(f,.25)}
    }
    if(f.zone&&t%3===0){heal(f,.02*f.h);if(q.beach)mana(f,q.beach===1?5:9)}
    if(q.beach>=3&&t%10===0){heal(f,.2*f.h);mana(f,30)}
    if(f.disc)f.mr-=f.disc;
    const aug=f.p.aug;
    if((t===8||t===18)&&(f.z? a:b).aug.has('ArcaneViktory'))stun(f,1.5);
    if(t%2===0&&(f.z?a:b).aug.has('Corrosion')&&f.y>=2&&f.y<=5){f.mr-=3;f.ar-=3}
    if(t%5===0){
      if(aug.has('FocusedFire'))boost(f,.04);
      if(aug.has('SpiritOfRedemption')&&f.p.eq[f.k]?.includes('SpiritVisage'))for(let q of units(f,true))if(dist(f,q)<=1.01)heal(q,.08*(q.h-q.hp))
    }
    if(t===12){
      if(aug.has('TheDrop')||aug.has('TheDropGold'))heal(f,f.h*(aug.has('TheDropGold')?.16:.12));
      let other=(f.z?a:b).aug;if(other.has('TheDrop')||other.has('TheDropGold'))f.pending+=f.h*(other.has('TheDropGold')?.12:.08);
      if(aug.has('CryMeARiver'))f.regen+=2;
      if(aug.has('ThatsThatEspresso'))boost(f,0,0,.20)
    }
    if(t<=10&&aug.has('SoulAwakening')){boost(f,.015,.015);if(t===10)f.awakened=true}
    if(f.y>=2&&f.y<=5&&aug.has('SubmitToThePit'))boost(f,.025,.025);
    if(aug.has('BaronsLair')&&t>=8)f.amp+=.04;
 
    if(f.dot>=t)f.pending+=f.dotRate*f.h;
    if(f.k==='Olaf'&&f.form)f.pending+=.22*f.h;
    if(f.k==='Sett'&&!f.hero&&f.bias&&t%4===0)heal(f,.04*f.h*(2-f.hp/f.h));
    if(f.k==='Ekko'){let h=f.rebound*.25;heal(f,h);f.rebound-=h}
    if(f.k==='Gragas'&&f.buff>t)heal(f,(f.A+.02*f.h)*(1+.12*f.stacks));
    if(f.k==='Kennen'&&!f.hero||f.aura)for(let q of closest(f,6,f,f.k==='Kennen'?f.range:1))hit(f,q,f.k==='Kennen'?f.B:f.aura,true);
    if(f.k==='Nunu')for(let q of closest(f,min(6,1+f.form)))hit(f,q,f.A*(1+f.form*(f.n===3?2:.3)),true);
    if(f.k==='Thresh'&&t%6===0){let o=far(f);if(o)o.exposed=t+12}
    if(f.k==='Sona'&&t%3===0){mana(f,(f.n===3?100:30)+f.manaOnAttack);for(let q of closest(f,f.n===3?10:3))hit(f,q,f.A,true);for(let q of friends(f,f.n===3?5:2))shield(q,f.B,f.n===3?10:3)}
    if(f.p.buff?.regen)heal(f,f.h*f.p.buff.regen);
   }
  function ready(f){
    if(f.hp<=0)return;
    if(f.art)artifactTick(f);
    if(f.ride){if(f.ride.hp<=0){f.ride=null;f.hidden=f.eclipsed=0;f.y=f.z?7:0;record(f,'ride',0)}else{f.x=f.ride.x;f.y=f.ride.y}}
    if(f.rush){
      let ally=x.find(o=>o!==f&&o.z===f.z&&o.hp>0&&o.hp<.6*o.h);
      if(ally||living[f.z]===1){
        let ref=ally||f;f.rush=0;f.hidden=0;leap(f,ref);shield(ref,f.hero.b[f.n-1]*f.ap,6);record(f,'dive',1);
        for(let o of closest(f,9,ref,3))hit(f,o,f.hero.c[f.n-1]*f.phys,false)
      }
    }
    if(f.shields.length)expire(f);
    if(f.q.stone){
      f.aggro=0;for(let u of x)if(u.hp>0&&u.to===f)f.aggro++
    }
    if(t>0&&f.regen)mana(f,f.regen*dt,2);
    if(t>0&&tick%RATE===0)second(f)
  }
  function act(f){
    if(f.hp<=0||f.stunEnd>t&&t<38||f.busy>t||f.rush||f.still)return;
    let u=f.to;
    if(!u||u.hp<=0||u.hidden>t&&living[u.z]>=(u.k==='Evelynn'?4:2)||f.miss>5){
      let prev=u;f.to=u=target(f);f.miss=0;
      if(f.k==='Camille'&&prev&&u&&prev.hp<=0){leap(f,u);hit(f,u,f.A,false)}
      if(f.k==='Gwen'&&prev&&prev.hp<=0&&u)leap(f,u)
    }
    if(!u)return;
    if(f.k==='Pyke'){let q=x.find(q=>q.z!==f.z&&q.hp>0&&q.hp/q.h<=.08+(f.n===3?.85:.02)*f.ap);if(q){begin(f,q,true);return}}
    if(f.k==='Smeech'&&t>=4*(f.seq+1)){begin(f,u,true);return}
    if(f.k==='Sona'){if(f.mana>=f.maxMana&&f.lockEnd<=t)begin(f,u);return}
    let d=dist(f,u);
    if(f.art?.indomitable&&d>1.49&&u.immune<=t){leap(u,f);d=dist(f,u)}
    if(d>f.range+.49){step(f,u);f.miss++;return}
    f.miss=0;
    if(f.maxMana>5&&f.mana>=f.maxMana&&f.lockEnd<=t&&f.buff<=t&&!f.emp){begin(f,u);return}
    if(f.k==='Nunu')return;
    let rate=(f.q.flight&&f.hp<f.h*.5?f.q.flight:0)+(f.boost>t?f.rate+.35*(f.boost-t)/5:0)+(f.haste>t?(f.k==='Tibbers'?2*(f.haste-t)/6:.75):0);
    if(f.song>t)rate+=.45*(f.song-t)/8*(f.q.kda>=10?1.25:1);
    if(f.emp)rate+=f.k==='Ashe'?.3+.20*f.ap:f.k==='Briar'?2:f.k==='Graves'?1.25:f.k==='TwistedFate'?1:0;
    if(f.k==='Kayle'&&f.buff>t)rate+=.8;
    if(f.art?.hatchet)rate+=1.5*(1-f.hp/f.h)*f.art.hatchet;
    f.charge+=(f.art?.silver?.5:min(5,(f.speed+f.baseAS*rate)*overtime*(f.slow>t?.80:1)))*dt;
    while(f.charge>=1&&u.hp+u.bar>u.pending){
      attack(f,u);f.charge--;
      if(f.maxMana>5&&f.mana>=f.maxMana&&f.lockEnd<=t&&f.buff<=t&&!f.emp){begin(f,u);break}
    }
    f.charge=min(1,f.charge)
  }
  function flush(f){
    if(f.hp<=0)return;
    let d=f.pending;f.pending=0;
    if(d>0){
      let absorbed=min(d,f.bar);f.bar-=absorbed;f.hp-=d-absorbed;f.blocked+=absorbed;
      for(let s of f.shields){if(!absorbed)break;let take=min(s[1],absorbed);s[1]-=take;absorbed-=take}
      if(f.hp>0)threshold(f)
    }
    const enemy=state[1-f.z];
    if(f.hp<f.h*.10&&enemy.pent>0&&!f.summon){
      enemy.pent--;f.hp=0;
      let p=teams[1-f.z],o=x.find(v=>v.z!==f.z&&!v.summon&&D.units[v.k]?.traits.includes('Pentakill'));
      if(o){obtain(o,'executes');if(!f.deathBy)f.deathBy=o;addCopy(o,p.active.Pentakill===3&&enemy.pent===3?3:2,f)}
    }
    if(f.hp<=0&&f.k==='Olaf'&&!f.hero&&!f.form){f.hp=f.h;f.form=1;boost(f,0,0,1);record(f,'revive',f.h);return}
    if(f.hp<=0){
      living[f.z]--;record(f,'death',f.hp);if(!f.items&&!f.clone)obtain(f,'emptyDeaths');
      if(f.art)artifactDeath(f);
      if(!f.clone&&f.p.aug.has('Classical19_CombatAugment')&&(f.team.statues||0)<3){
        f.team.statues=(f.team.statues||0)+1;
        let statue=addCopy(f,5,f);statue.hp=statue.h=300+60*Math.floor(f.p.stage/10);statue.still=true;statue.to=null
      }
      if(f.k==='Statue')for(let q of closest(f,6,f,1))q.exposed=t+4;
      if(f.q.guard)f.team.guards--;
      let killer=f.deathBy;
      if(killer&&!f.summon){
        obtain(killer,'kills');if(!f.clone)extra[killer.z].firstKill??=f.k;countTakes(f,killer);
        if(killer.k==='Neeko')obtain(killer,'petals');
        if(killer.k==='Lux')mana(killer,8,4);
        if(killer.k==='Graves')killer.emp++;
        if(killer.k==='Senna'&&f.marked===killer.i)killer.amp+=.08;
        if(killer.k==='Kennen'&&killer.hero)obtain(killer,'kenKills');
        if(killer.q.contract)obtain(killer,'contractKills');
        if(killer.art?.rapid)killer.range+=killer.art.rapid;
        if(killer.p.buff?.orbHeal){let nearby=units(killer,true).filter(o=>o.hp<o.h).sort((a,b)=>dist(a,f)-dist(b,f))[0];if(nearby)heal(nearby,killer.p.buff.orbHeal)}
        for(let o of x)if(o.z!==f.z&&(f.contributed&1<<o.i)&&!o.summon){
          o.takedowns++;if(o.q.spotlight)obtain(o,'spotKills');
          if(o.q.renegade)(extra[o.z].renegade??=[]).push([o.crit,o.critMult]);
          if(o.q.rock&&o.p.aug.has('DemonVision19_Deathbringer')){let a=extra[o.z].rock??={};a[o.k]=(a[o.k]||0)+1}
          if(o.p.aug.has('DeadlierBlades')&&o.p.eq[o.k]?.includes('Deathblade'))obtain(o,'bladeKills');
          if(o.p.aug.has('DeadlierCaps')&&o.p.eq[o.k]?.includes('RabadonsDeathcap'))obtain(o,'capKills');
          if(o.art?.seek){let n=o.art.seek;o.ar+=20*n;o.mr+=20*n;boost(o,0,.20*n)}
          if(o.art?.cappa){o.hats=(o.hats||0)+1;boost(o,.01*o.art.cappa,.01*o.art.cappa);extra[o.z].hats=o.hats}
          if(o.q.hype)obtain(o,'hypeTakes');
          if(o.k==='Viego')obtain(o,'swords');
          if(o.k==='AkaliTD')obtain(o,'akali');
        }
        if(f.exposed>t&&killer.p.active.Classical>=2){
          let list=friends(killer,10).filter(g=>g.q.classical);if(list.length)heal(list[0],list[0].h*.08);
          if(killer.p.active.Classical>=3&&r()<.15)(extra[killer.z].rose??=[]).push(f.k)
        }
      }
      if(f.disc){let o=x.find(o=>o.z===f.z&&o.hp>0);if(o){o.disc+=f.disc;o.discBase+=f.discBase}}
      if(f.virus){let g=x[f.virus-1];later(1,()=>{let center=closest(g,10,f).find(q=>!q.virus)||f;for(let q of closest(g,5,center,1)){hit(g,q,g.B,true);if(!q.virus){q.virus=f.virus;poison(g,q,g.A)}}})}
    }
  }
  band(0);band(1);
  for(tick=0;tick<limit*RATE&&living[0]&&living[1];tick++){
    t=tick/RATE;
    if(t>=30){let sec=Math.floor(t)-29;overtime=1.1**sec;recovery=max(.30,1-.10*sec)}
    if(t>0&&!(tick%RATE)){pulse(0);pulse(1)}
    for(let i=0;i<x.length;i++){let f=x[i];if(f.hp>0&&(f.shields.length||f.q.stone||f.regen||f.art||f.ride||f.rush||!(tick%RATE)))ready(f)}
    if(events[tick])for(let fn of events[tick])fn();
    const length=x.length;
    for(let offset=0;offset<length;offset++){let f=x[(offset+tick)%length];if(f.hp>0)act(f)}
    for(let i=0;i<length;i++){let f=x[i];if(f.pending>0)flush(f)}
  }
  const alive=[0,0];
  for(let f of x){
    if(f.hp>0&&!f.clone)alive[f.z]++;
    if(f.k==='Malzahar')obtain(f,'malz',f.total);
    if(f.k==='Xayah')obtain(f,'xayah',f.total);
    if(f.k==='MissFortune')obtain(f,'mf',f.total);
    if(f.k==='Bard')obtain(f,'bard',f.seq);
    if(f.q.swiftMember)obtain(f,'swift',f.at);
    if(f.k==='Pinata')obtain(f,'pinata',f.taken);
    if(f.q.heart){let a=extra[f.z].heart??=[0,0,0,0];a[3]+=f.heals;a[2]+=f.blocked}
    if(f.zone&&f.q.beach&&!f.clone)(extra[f.z].beachUnits??=[]).push(f.k);
    if(f.zone&&!f.clone)extra[f.z].beachMask=(extra[f.z].beachMask||0)|(1<<D.units[f.k].tier);
    if(f.q.hype&&f.p.line.includes('Teemo'))obtain(f,'hypeBonus',Math.floor(f.total/2500)+Math.floor(f.taken/2500));
  }
  extra[0].survivors=alive[0];extra[1].survivors=alive[1];
  if(log){
    log.summary=x.map(f=>({k:f.k,uid:f.i,star:f.n,side:f.z,clone:f.clone,damage:round(f.total),casts:f.seq,health:Math.ceil(max(0,f.hp)),healed:round(f.heals),taken:round(f.taken),
      mana:round(f.mana),spent:round(f.spent),attacks:f.at,aaMana:round(f.autoMana),regenMana:round(f.regenMana),hitMana:round(f.hitMana),wasted:round(f.wastedMana),blocked:round(f.blocked),
      shield:round(f.shielded),ad:round(f.attack),ap:round(f.ap*100),speed:round(f.speed*100)/100,items:f.extra}));
    log.seconds=tick/RATE;
  }
  let sign=living[0]===living[1]?(r()<.5?1:-1):living[0]>living[1]?1:-1;
  return [sign,max(1,alive[sign===1?0:1]),damage[0],damage[1],casts[0],casts[1],extra[0],extra[1]]
 }
 battle.ray=ray;battle.bestRay=bestRay;
 return battle
}
if(typeof module!=='undefined'&&module.exports)module.exports=Combat;
