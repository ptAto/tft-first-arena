'use strict';
// A shared sparse contextual policy. Inputs are public state and the player's
// own board, items, offers and economy. There is no access to server state,
// opponents' shops, held-out outcomes, future drops or RNG streams.
function Coach(D){
 const evs=Object.keys(D.encounters),units=D.units,plans=D.comps,augs=Object.keys(D.effects);
 const findAug=Object.fromEntries(augs.map((a,i)=>[a,i])),routes=plans.length;
 const {min,max,floor,abs,exp}=Math;
 const maneuvers=['normal','tempo','greed','reroll','pressure','streak','pairs','unlock','max','rush','stabilize','protect'];
 const equipment=['standard','bank','maker','funnel','carry','quality'];
 const market=['standard','interest','pairs','keep','liquid','core'];
 const lineup=['standard','traits','strength','support','funnel'];
 const sides=['auto','aggressive','defend','stack','loss'];
 const heads={open:routes*(evs.length+1)+4,swap:routes*3+18,economy:maneuvers.length*36,items:equipment.length*36,shop:market.length*36,
     board:lineup.length*36,td:sides.length*36,aug:augs.length+24};
 const zeros=()=>Object.fromEntries(Object.entries(heads).map(([k,n])=>[k,new Array(n).fill(0)]));
 function init(){return {version:'19.2b-lab-1',round:0,w:zeros(),v:new Array(36).fill(0)}}
 function random(seed){
   let x=seed|0;return ()=>{x=x+0x6D2B79F5|0;let z=x;z=Math.imul(z^z>>>15,z|1);z^=z+Math.imul(z^z>>>7,z|61);return ((z^z>>>14)>>>0)/4294967296}
 }
 function features(p,t,scout=0){
   let x=new Array(36).fill(0);x[0]=1;
   if(!p){x[1]=.8;return x}
   let stage=min(6,floor(t/10)),cash=min(1,p.g/60),low=p.hp<35,slow=+p.plan.slow,carry=p.plan.carry,n=p.own[carry]||0;
   let pairs=0,stars=0,slots=0;
   for(let k in p.own){let v=p.own[k];pairs+=+(v%3===2);stars+=+(v>=3);slots+=1}
   x[stage]=1;x[7]=cash-.5;x[8]=min(1,p.hp/100)-.5;x[9]=min(1,max(-1,p.streak/4));x[10]=slow-.5;
   x[11]=+low;x[12]=+(p.g>=50);x[13]=+(p.lv>=p.plan.lv);x[14]=min(1,n/7);x[15]=min(1,pairs/3);
   x[16]=min(1,p.free/3);x[17]=min(1,(p.parts.length+p.items.length)/4);x[18]=min(1,stars/max(3,p.lv))-.5;
   x[19]=min(1,scout);x[20]=min(1,max(0,(slots-p.lv)/6));x[21]=+(n===8||n===2);x[22]=+(p.lv>=8);
   x[23]=+(p.hp<=16);x[24]=+(p.hp>=70&&p.g>=40);x[25]=+(p.hp<50&&p.g>=35);
   x[26]=+(p.streak<=-3);x[27]=+(p.streak>=3);x[28]=+(p.aug.size>=2&&p.g<=8);
   x[29]=min(1,(p.shop||[]).filter(k=>k===carry||p.own[k]===2).length*.6);
   x[30]=min(1,(p.quest.bling||0)/300);x[31]=min(1,(p.tr.TrueDamage||0)/5);
   x[32]=+(slow&&p.lv===p.plan.lv&&n<9);x[33]=+(p.own[carry]>=9);x[34]=+(t%10>=5);x[35]=+(p.lv>=9);
   return x
 }
 const dot=(w,x,start=0)=>{let v=0;for(let i=0;i<x.length;i++)v+=w[start+i]*x[i];return v};
 function bot(model,opt={}){
   if(!model?.w||model.version!=='19.2b-lab-1')throw Error('不相容的決策權重');
   const w=model.w,r=random(opt.seed||1),train=!!opt.train,temp=max(.03,opt.temp||1),hist=[],info=opt.info,log=opt.log;
   function choose(key,scores,X,vec,allowed=null,t=11){
     let best=-Infinity,b=0;
     for(let j=0;j<scores.length;j++)if((!allowed||allowed[j])&&scores[j]>best){best=scores[j];b=j}
     if(!Number.isFinite(best))throw Error('empty action mask: '+key);
     let index=b;
     if(train||opt.sample){
       let pr=scores.map((v,i)=>(!allowed||allowed[i])?exp((v-best)/temp):0),s=pr.reduce((a,b)=>a+b,0),d=r()*s;
       for(let j=0;j<pr.length;j++)if((d-=pr[j])<0){index=j;break}
       if(train){
         for(let i=0;i<pr.length;i++)pr[i]/=s;
         const val=1/(1+exp(1.945910149-dot(model.v,X)));
         hist.push({key,X,vec,index,pr,val,round:t});
       }
     }
     if(info)info.push([t,key,index]);return index
   }
   function open(enc,links=[]){
     const h=evs.indexOf(enc),x=features(null,11),m=w.open,base=routes*(evs.length+1);
     const vs=plans.map((c,i)=>{
       const v=[i,1];if(h>=0)v.push(routes*(1+h)+i,.27);
       let count=0;for(let k of links)count+=+c.team.includes(k);
       if(count)v.push(base,min(1,count/2));if(links.includes(c.carry))v.push(base+1,1);
       return v
     });
     return choose('open',vs.map(row=>sparse(m,row)),x,vs)
   }
   function sparse(v,row){let z=0;for(let j=0;j<row.length;j+=2)z+=v[row[j]]*row[j+1];return z}
   function swap(p,t,seen){
     let stage=floor(t/10),X=features(p,t,seen[p.plan.carry]/D.pool[units[p.plan.carry].tier]||0);
     let m=w.swap,F=routes*3,vs=[],scores=[];
     for(let i=0;i<routes;i++){
       let c=plans[i],k=c.carry,b=units[k],n=p.own[k]||0,gear=p.eq[k]?.length||0,fit=0,invest=0,fed=0;
       for(let u of c.team)if(p.own[u]){
         fit+=1;invest+=(p.own[u]>=3?1:0)+(p.own[u]>=9?2:0);
         fed+=p.eq[u]?.length||0
       }
       let contest=min(1,(seen[k]||0)/D.pool[b.tier]),lock=+(b.gate&&!p.unlocked.has(k)),same=+(p.plan===c);
       let behind=+(c.slow&&p.lv>c.lv+1&&n<3);
       let row=[i,1,routes*(stage>=4?2:1)+i,.45,F,same,F+1,fit/5,F+2,invest/5,F+3,min(1,n/5),F+4,contest,
         F+5,min(1,fed/6),F+6,gear/3,F+7,lock,F+8,behind,F+9,+(n>=3),F+10,+(k===p.focus),F+11,+(p.hp<35&&same),
         F+12,+(!!c.slow&&p.lv===c.lv),F+13,+(p.links.includes(k)),F+14,+(c.slow&&stage<=3)];
       vs.push(row);
       let prior=(1.05*same+.52*fit+.29*invest+.30*min(6,n)+.29*gear+.13*fed-.91*contest-.46*lock-1.85*behind+1.20*(k===p.focus));
       scores.push(sparse(m,row)+prior)
     }
     let next=choose('swap',scores,X,vs,null,t);
     if(log)log(t,'switch',next);
     return next
   }
   function block(key,X,labels,mask,prior,t){
     let scores=labels.map((_,i)=>dot(w[key],X,X.length*i)+(prior?.[i]||0));
     return labels[choose(key,scores,X,null,mask,t)]
   }
   function turn(p,t,seen){
     let X=features(p,t,seen),stage=floor(t/10);
     let econ=block('economy',X,maneuvers,[1,stage>=2,1,t>=21,t>=21,t<27&&p.hp>54&&p.streak<=0,1,t<=23,t>=25,t>=21,t>=25,t>=21],[.50,0,.08,0,0,0,0,0,-.33,0,.05,0],t);
     let shop=block('shop',X,market,null,[.27],t),board=block('board',X,lineup,null,[.15,.24],t);
     let items=block('items',X,equipment,[1,t<=42&&p.hp>25,1,1,1,1],[.12,0,.1,0,.12,.1],t);
     let td=p.tr.TrueDamage>=3||p.plan.carry==='Senna'?block('td',X,sides,[1,1,1,1,p.hp>38&&t<52],[.2],t):'auto';
     if(log)log(t,'strategy',[econ,shop,board,items,td].join('/'));
     return {econ,shop,board,items,td}
   }
   function augment(p,t,offers,rate,rank=false){
     let X=features(p,t),m=w.aug,F=augs.length,vs=[],scores=[];
     for(let k of offers){
       let id=findAug[k],a=D.effects[k],grant=a.grant||'',fit=0;
       for(let u of p.plan.team)if(grant.split(' ').includes(u))fit++;
       let hero=+k.endsWith('HeroAugment'),g=+(!!grant.match(/(^| )g\d/)),rng=+(!!grant.match(/(^| )r\d/)),stage=floor(t/10);
       let gear=+/(BFSword|Belt|artifact|anvil|choice|^p\d|complete|radiant|Bow|Gloves|Rod|Cape)/.test(grant);
       let trait=+/(19_|PrismaticTour|Augment19_)/.test(k),cost=+/Money|Income|Capital|Hedge|Invest|Gold/.test(k),xp=+/Level|Study|Upward|Knowledge|Mind|Epoch/.test(k);
       let z=min(2,max(-2,rate(p,k)));
       let row=[id,1,F,min(1,fit),F+1,hero,F+2,g,F+3,rng,F+4,gear,F+5,trait,F+6,cost,F+7,xp,F+8,z*.5,F+9,+!grant,
         F+10,+(stage===2&&g),F+11,+(stage===2&&cost),F+12,+(stage===2&&xp),F+13,+(stage===4&&gear),F+14,+(p.hp<=50&&cost),
         F+15,+(p.hp<=50&&gear),F+16,+(p.plan.slow&&xp),F+17,+(p.plan.slow&&rng),F+18,+(stage>=3&&hero),F+19,+(stage===4&&cost)];
       vs.push(row);scores.push(sparse(m,row)+z*.52)
     }
     return rank?scores:offers[choose('aug',scores,X,vs,null,t)]
   }
   // The same binary terminal reward is applied to the complete trajectory.
   // Each value estimate depends only on the state BEFORE its action.
   function learn(place,out,entropy=.006){
     const y=Number(place===1);
     out.seats++;out.wins+=y;
     for(let {key,X,vec,index,pr,val} of hist){
       let w=out.w[key],adv=y-val,H=0;
       for(let q of pr)if(q>0)H-=q*Math.log(q);
       out.count[key]++;out.entropy[key]+=H;out.loss+=(val-y)**2;out.steps++;
       for(let j=0;j<pr.length;j++){
         let q=pr[j];if(!q)continue;
         let g=(adv*((j===index?1:0)-q)-entropy*q*(H+Math.log(q)))/temp;
         if(vec){let row=vec[j];for(let u=0;u<row.length;u+=2)w[row[u]]+=g*row[u+1]}
         else{let ix=j*X.length;for(let u=0;u<X.length;u++)w[ix+u]+=g*X[u]}
       }
       for(let j=0;j<X.length;j++)out.v[j]+=adv*X[j]
     }
   }
   return {open,turn,swap,augment,learn,hist}
 }
 function sums(){
   let counts=()=>Object.fromEntries(Object.keys(heads).map(h=>[h,0]));
   return {w:zeros(),v:new Array(36).fill(0),count:counts(),entropy:counts(),seats:0,wins:0,loss:0,steps:0}
 }
 function openings(s,o,model=D.trained){
   if(s.stage!=='1-1'||!o.rl||o.fixedOpening||s.encounter!=='random'||!model)return [];
   const p=bot(model),byId=new Map();
   for(let key of evs){
     const route=p.open(key,s.collab||[]);
     if(!byId.has(route))byId.set(route,{route,name:plans[route].name,events:[]});
     byId.get(route).events.push(D.encounters[key][1])
   }
   return [...byId.values()].sort((x,y)=>y.events.length-x.events.length||x.route-y.route)
 }
 return {init,bot,sums,heads,features,random,maneuvers,market,lineup,equipment,sides,openings}
}
if(typeof module!=='undefined'&&module.exports)module.exports=Coach;
