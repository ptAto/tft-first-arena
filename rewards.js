'use strict';
// Table-driven trait economy. Counters advance after PvP, rewards arrive in
// the next planning phase. A skipped threshold is never silently lost.
function Rewards(D,S,H){
 const {choose,observed,pick,grantUnit,mark,xp}=H;
 const U=D.units,T=D.rewards,min=Math.min,max=Math.max,floor=Math.floor;
 function start(g,s,r){
   g.links=s.collab?.length?s.collab.slice():pick(T.groups,r).slice()
 }
 function init(g,p){
   p.links=g.links;p.tiny=0;
   Object.assign(p.mem,{paidHype:0,paidScore:0,paidCollab:0,score:0,tdRounds:0,tdLosses:0,tdEarned:0,
    subscriber:0,rising:0,sparkRounds:0,recordRounds:0,mogul:0,duet:0,clearance:[],paid:[],sideHistory:[]})
 }
 function schedule(p,kind,token){
   if(token)p.mem.clearance.push([kind,token])
 }
 function pay(g,p,t,r){
   let m=p.mem;
   for(let [kind,token] of m.clearance)observed(g,p,t,kind,token,r);
   m.clearance=[]
 }
 function ladder(p,at,kind,rows,field,r){
   let m=p.mem;
   while(m[field]<rows.length&&at>=rows[m[field]][0]){
      let [limit,list]=rows[m[field]++];
      schedule(p,kind,typeof list==='string'?list:choose(list,r))
   }
 }
 function indie(p,t,r){
   const m=p.mem,a=floor(t/10);
   m.subscriber+=[0,0,1,1.5,1.5,2,2.5][min(6,a)];
   let count=Object.keys(p.own).filter(k=>p.own[k]>=9).length;
   if(count>=1&&m.rising<1)schedule(p,'indie','s1');
   if(count>=4&&m.rising<4)schedule(p,'indie','choice g5');
   m.rising=max(m.rising,count);
   let target='',debit=0;
   if(r()<(a>=5?.75:a>=4?.60:.5)){
     const need=[0,1.5,3,4,5,6],allowed=k=>U[k].cost<=5&&m.subscriber>=need[U[k].cost]&&p.own[k]<(U[k].cost<=3?7:2);
     let opts=p.line.filter(allowed);if(!opts.length)opts=Object.keys(p.own).filter(allowed);
     if(opts.length){target=pick(opts,r);debit=need[U[target].cost]}
   }
   if(!target){
     const needs=[0,1,4,6,8,10];
     let tier=pick([1,2,3,4,5].filter(n=>m.subscriber>=needs[n]),r);
     const choices=Object.keys(U).filter(k=>U[k].cost===tier&&!p.own[k]&&(!U[k].gate||p.unlocked.has(k)));
     if(choices.length){target=pick(choices,r);debit=tier}
   }
   if(target){m.subscriber-=debit;schedule(p,'subscriber',target)}
 }
 function collect(g,p,t,won,dmg,kills,hits,actualLoss,r){
   const q=p.quest,m=p.mem,ac=p.active,a=floor(t/10),full=hits?.details===true;
   if(ac.Hyperpop){
     q.casts+=full?(hits.hypeCasts||0):Math.round((hits?.casts||0)*(p.tr.Hyperpop||0)/max(1,p.line.length));
     q.kills+=kills;
     let stars=p.army.reduce((n,f)=>n+(f.q.hype?[0,3,6,12,40][f.n]:0),0);
     q.hype+=(stars+(hits?.hypeTakes??(full?0:kills)))*[0,1,1.5,2.5,3][ac.Hyperpop]+(hits?.hypeBonus||0);
     ladder(p,q.hype,'hype',T.hype,'paidHype',r)
   }
   if(ac.IonicSpark){
     q.fans+=full?(hits.gifts||0):4*p.tr.IonicSpark;
     if(ac.IonicSpark>=3&&++m.sparkRounds%2===0)schedule(p,'ionic','g3 '+(r()<.5?'reforge':'remove'))
   }
   if(ac.Classical)q.capture+=full?(hits.captivated||0):p.tr.Classical*10;
   if(ac.Collab){
     q.stacks+=full?(hits.inspirations||0):Math.floor(p.tr.Collab*1.3);
     while(q.stacks>=(m.paidCollab+1)*7){
       schedule(p,'inspiration',choose(T.collab[min(5,max(2,a))-2],r));m.paidCollab++
     }
   }
   if(ac.TrueDamage){
     let inv=p.feature.sideB,tier=ac.TrueDamage,before=q.bling,prism=p.prism.includes('TrueDamage');
     if(inv){
       if(won){m.tdLosses=0;q.bling=floor(.9*q.bling)}
       else{q.bling+=22+4*m.tdLosses;m.tdLosses++}
       if(tier>=2&&p.hp>0){p.hp+=2;xp(p,2)}
     }else{
       m.tdLosses=0;q.bling+=(tier===1?2:4)*kills+(won?(tier===1?15:20):0)
     }
     if(prism)q.bling+=max(0,q.bling-before);
     m.tdEarned+=max(0,q.bling-before);m.tdRounds++;
     if(m.tdRounds%4===0){
       let use=p.cashAt??(p.style==='greed'?400:p.style==='tempo'?100:225);
       let claim=q.bling>=use||p.hp<=max(22,actualLoss+8)||t>=55;
       if(g.log&&p.i===0)g.log.push({round:t,orb:'record',reward:[inv?'B':'A',q.bling,claim?'cash':'hold'].join('/')});
       if(claim){
         let tier=T.td.findLast(row=>q.bling>=row[0]);schedule(p,'bling',choose(tier[1],r));p.tf+=q.bling;q.bling=0
       }
     }
   }
   if(p.line.includes('MissFortune')){
     m.score+=dmg+2*(hits?.mf||0);
     ladder(p,m.score,'bit',T.score,'paidScore',r)
   }
   if(p.line.includes('DrMundo')){m.recordRounds++;m.mogul+=25*(hits?.contractKills||0)}
   if(p.line.includes('Seraphine'))indie(p,t,r);
   if(p.line.includes('Xayah')){
     q.xayah+=dmg;q.damage+=won?actualLoss:0
   }
   if(p.line.includes('Malzahar'))q.malz+=full?(hits.malz||0):dmg/max(1,p.line.length);
   if(hits?.rose)for(let id of hits.rose)schedule(p,'rose',id)
 }
 return {start,init,pay,collect,ladder,indie}
}
if(typeof module!=='undefined'&&module.exports)module.exports=Rewards;
