'use strict';
/* Offline scenario solver for TFT set 19.2b. No client or network dependencies. */
function Solver(D) {
  const U=D.units,I=D.items,T=D.traits,A=D.augs, IDS=Object.keys(U), gated=IDS.filter(id=>U[id].gate);
  const clamp=(v,a,b)=>Math.min(b,Math.max(a,v)), sum=a=>a.reduce((n,x)=>n+x,0), mod=a=>[...new Set(a)];
  const stars=n=>n>=9?3:n>=3?2:n>=1?1:0, copies=n=>n>=9?1:Math.floor(n/3)+n%3;
  const pieceCount=q=>sum(Object.values(q).map(copies)), space=id=>id==='BaronNashor'?2:1;
  const ask=(s,id)=>s.augs.includes(id), stage=s=>Number(s.stage.split('-')[0]);
  const has=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const uniqArr=(a,o,max,key,dups=false)=>{
    if(!Array.isArray(a)||a.length>max||(!dups&&new Set(a).size!==a.length)||a.some(id=>typeof id!=='string'||!has(o,id)))throw Error('請檢查'+key+'，可能有重複或不支援的項目。');
  };
  const ledger=(typeof Ledger==='function'?Ledger:require('./ledger'))(D);
  const base=()=>({patch:D.patch,ledger:{},positions:{},title:'自訂局面',stage:'4-2',level:7,xp:0,gold:50,hp:70,alive:8,streak:0,goal:'win',
    pressure:0,loss:0,extra:0,free:0,bench:9,rivalHP:[],encounter:'ordinary',trial:null,units:[],shop:[],parts:[],gear:[],augs:[],offers:[],
    collab:[],quest:[],sona:'',unlocked:[],pending:'',held:{},outside:{},skipped:[],popular:[],penalty:50,
    focus:'',aim:0,side:'right',notes:'',dupes:0,small:0,cap:10,shopOff:false,rollPrice:2,interestOverride:-1});
  const limits={level:[1,11],xp:[0,100],gold:[0,300],hp:[1,250],alive:[2,8],streak:[-50,50],pressure:[-2,2],loss:[0,60],extra:[-3,5],free:[0,60],bench:[9,12],penalty:[1,100],aim:[0,3],dupes:[0,9],small:[0,9],cap:[10,11],rollPrice:[1,4],interestOverride:[-1,15]};
  function benchUse(s,q,line,lv=s.level){
    let used=pieceCount(q)-line.length;
    if(!ask(s,'DoubleTrouble'))return used;
    const eq=equipped(s),open=Math.max(0,slots(s,lv)-sum(line.map(id=>space(id)+Number(ask(s,'TheGoldenDragon')&&!!eq[id]?.includes('Artifact_MogulsMail')))));
    return used-Math.min(open,line.filter(id=>space(id)===1&&copies(q[id])>1).length)
  }
  function checked(s){
    if(!s||s.patch!==D.patch)throw Error('僅接受標示 19.2b 的復盤資料。');
    for(let [k,range] of Object.entries(limits))if(!Number.isInteger(s[k])||s[k]<range[0]||s[k]>range[1])throw Error('數值超出範圍 '+k+'（'+range.join('–')+'）。');
    if(typeof s.stage!=='string'||!/^([1-8])-([1-7])$/.test(s.stage)||(/^1-[567]$/.test(s.stage)))throw Error('請使用有效的回合，例如 4-2。');
    ledger.check(s);
    if(!['win','top'].includes(s.goal)||!['left','right'].includes(s.side)||typeof s.shopOff!=='boolean')throw Error('偏好值有誤。');
    if(s.level>s.cap||s.xp>=Math.max(1,xpTo(s,s.level)))throw Error('請校正等級與目前經驗。10、11 等的經驗填 0。');
    if(typeof s.title!=='string'||s.title.length>80||typeof s.notes!=='string'||s.notes.length>1500)throw Error('標題最多 80 字，筆記最多 1500 字。');
    if(!Array.isArray(s.units)||!s.units.every(u=>u&&typeof u==='object'))throw Error('持有英雄格式有誤。');
    uniqArr(s.units.map(u=>u.id),U,26,'持有英雄');
    for(let k of ['unlocked','skipped','popular','collab'])uniqArr(s[k],U,94,k);
    for(let k of ['pending','focus'])if(s[k]!==''&&(typeof s[k]!=='string'||!has(U,s[k])))throw Error('請檢查目標英雄。');
    uniqArr(s.shop,U,5,'商店',true);uniqArr(s.parts,I,14,'散件',true);uniqArr(s.gear,I,10,'完整道具',true);
    uniqArr(s.augs,A,5,'已有增幅');uniqArr(s.offers,A,5,'候選增幅');uniqArr(s.quest,T,5,'已完成任務');
    if(s.offers.some(k=>s.augs.includes(k)))throw Error('相同增幅同時出現在已有與候選名單。');
    if(s.quest.some(k=>!['KDA','Heartsteel','TrueDamage','IonicSpark','Pentakill'].includes(k)))throw Error('稜鏡任務名稱有誤。');
    if(s.sona!==''&&(!has(T,s.sona)||T[s.sona].unique||typeof s.sona!=='string'))throw Error('索娜樂團設定有誤。');
    if(s.parts.some(k=>!D.parts.includes(k))||s.gear.some(k=>D.parts.includes(k)))throw Error('請將散件和完整道具分開填寫。');
    for(let u of s.units){
      if(!Number.isInteger(u.n)||u.n<1||u.n>9||typeof u.on!=='boolean')throw Error('每位英雄持有 1–9 張，含已合星的張數。');
      uniqArr(u.items,I,3,'英雄裝備',true);
      if(u.items.some(it=>I[it]?.single&&u.items.indexOf(it)!==u.items.lastIndexOf(it)))throw Error('這件神器同一英雄只能裝備一件。');
      if(u.items.some(it=>it.endsWith('ThiefsGloves'))&&u.items.length>1)throw Error('竊賊手套需獨佔裝備欄。');
      let ts=u.items.map(x=>I[x].trait).filter(Boolean);
      if(new Set(ts).size<ts.length||ts.some(t=>U[u.id].traits.includes(t)))throw Error(U[u.id].name+' 的徽章特性重複。');
    }
    if(!['ordinary','random',...Object.keys(D.encounters)].includes(s.encounter||'ordinary'))throw Error('奇遇名稱有誤。');
    if(s.openRivals!=null){
      const o=s.openRivals;
      if(s.stage!=='1-1'||!Number.isInteger(o.route)||o.route<0||o.route>=D.comps.length||!Number.isInteger(o.count)||o.count<0||o.count>=s.alive)throw Error('請在 1-1 輸入有效的同行人數與陣容。');
    }
    if(s.trial!==null&&s.trial!==undefined){
      const t=s.trial;
      if(!t||!['normal','greed','tempo','reroll','streak','pairs','pivot','unlock','learned','rl'].includes(t.style)||!Number.isInteger(t.lv)||t.lv<s.level||t.lv>Math.max(10,s.level)||!Number.isInteger(t.floor)||t.floor< -1||t.floor>300||typeof t.mirror!=='boolean'||typeof t.hold!=='boolean')throw Error('請校正自選走法或將它關閉。');
      if(t.style==='rl'&&!D.trained)throw Error('缺少整局自我對弈權重。');
      if(t.style==='learned'&&(!D.policy||Number(s.stage.replace('-',''))>=51))throw Error('自我對弈策略需要至少一個尚未到達的決策回合。');
      if(t.aug!=null&&t.aug!==''&&(!s.offers.includes(t.aug)||!D.effects[t.aug]))throw Error('自選增幅須在此局面的候選清單內。');
      if(t.route!=null&&(!Number.isInteger(t.route)||t.route< -1||t.route>=D.comps.length))throw Error('請重新選擇起始陣容。');
      uniqArr(t.buy,U,5,'自選購牌',true);
      const copy=[...s.shop];
      let gold=s.gold-(levelCost(s,t.lv)?.cost||0);
      for(let id of t.buy){let ix=copy.indexOf(id);if(ix<0)throw Error('自選走法要買的英雄不在商店。');copy.splice(ix,1);gold-=U[id].cost}
      if(gold<0||gold<t.floor||s.shopOff&&t.floor>=0)throw Error('自選走法的金錢或商店條件不符。');
    }
    if(s.rivalHP&&(!Array.isArray(s.rivalHP)||s.rivalHP.length>7||s.rivalHP.some(v=>!Number.isInteger(v)||v<0||v>250)))throw Error('其他玩家血量需在 0～250。');
    for(let k of ['held','outside'])if(!s[k]||typeof s[k]!=='object'||Array.isArray(s[k])||Object.entries(s[k]).some(([id,v])=>!Number.isInteger(v)||v<0||(k==='held'?(!has(U,id)||v>30):(!/^[1-5]$/.test(id)||v>450))))throw Error('牌庫數值有誤。');
    let q=counts(s),avail=available(s);
    if(avail.has('AkaliKDA')&&avail.has('AkaliTD'))throw Error('兩位阿卡莉的解鎖條件互斥，請擇一。');
    if(s.unlocked.concat(s.pending||[]).some(id=>!U[id].gate))throw Error('只有任務英雄能設定解鎖。');
    if(s.pending&&s.shop.includes(s.pending))throw Error('保底格代表下一次刷新，請勿在當前商店重複填寫。');
    if(s.shopOff&&s.shop.length)throw Error('商店關閉時請清空商店。');
    for(let id of IDS){
      let n=(q[id]||0)+s.shop.filter(k=>k===id).length;
      if((s.held[id]||0)+n>D.pool[U[id].tier]||n>9&&(q[id]||0)>=9)throw Error(U[id].name+' 的持有、商店及場外數量衝突。請檢查張數。');
      if(s.pending===id&&(n+(s.held[id]||0)>=D.pool[U[id].tier]||n>=9))throw Error('無足夠張數填入保底格。');
    }
    for(let t=1;t<=5;t++)if(s.outside[t]){
      let a=IDS.filter(id=>U[id].tier===t&&avail.has(id)&&q[id]!==9);
      let n=sum(a.map(id=>D.pool[t]-(q[id]||0)-(s.held[id]||0)-s.shop.filter(k=>k===id).length));
      if(s.outside[t]>=n)throw Error('額外場外 '+t+' 費張數超過可抽牌庫。');
    }
    let on=s.units.filter(u=>u.on);
    if(sum(on.map(u=>space(u.id)+Number(ask(s,'TheGoldenDragon')&&u.items.includes('Artifact_MogulsMail'))))>slots(s,s.level))throw Error('場上超過人口。請移至備戰區，或在進階設定補入額外人口。');
    if(benchUse(s,q,on.map(u=>u.id))>s.bench)throw Error('備戰區已滿。合星後仍占格的多餘張數也要計入。');
    return s;
  }
  function counts(s){return Object.fromEntries(s.units.map(u=>[u.id,u.n]))}
  function available(s){return new Set(IDS.filter(id=>!U[id].gate).concat(s.unlocked,s.units.map(x=>x.id),s.shop,s.pending?[s.pending]:[]))}
  function slots(s,l){return Math.max(1,l+s.extra+(ask(s,'CursedCrown')?2:0))}
  function icap(s){return s.interestOverride>=0?s.interestOverride:ask(s,'Hustler')?0:(ask(s,'HedgeFund')?10:5)+(ask(s,'InvestmentStrategy')?2:0)}
  const interest=(s,g)=>Math.min(icap(s),Math.floor(Math.max(0,g)/10));
  const streakGold=k=>Math.abs(k)>=6?3:Math.abs(k)>=5?2:Math.abs(k)>=2?1:0;
  function income(s,g,win){
    let streak=win?Math.max(s.streak,0)+1:Math.min(s.streak,0)-1;
    return 5+(win?1:0)+interest(s,g+(win?1:0))+streakGold(streak)+(ask(s,'Hustler')?3:0)+(!win&&ask(s,'CalculatedLoss')?2:0);
  }
  const xpTo=(s,lvl)=>s.encounter==='cheap'&&lvl<10?Math.max(2,D.xp[lvl]-2):D.xp[lvl];
  function levelCost(s,to){
    if(to===s.level)return {lvl:to,cost:0,xp:s.xp,free:s.free,heal:0};
    if(to< s.level||to>10)return null;
    let need=sum(D.xp.slice(s.level,to).map((v,i)=>xpTo(s,s.level+i)))-s.xp,step=ask(s,'LevelUp')?6:4,fee=ask(s,'UpwardMobility')?3:4;
    let clicks=Math.ceil(need/step),xp=clicks*step-need,free=s.free,heal=0,lvl=to;
    while(lvl<10&&xp>=xpTo(s,lvl)){xp-=xpTo(s,lvl);lvl++}
    for(let x=s.level+1;x<=lvl;x++){
      if(ask(s,'ShoppingSpree'))free+=x+1;
      if(ask(s,'UpwardMobility')){free+=2;heal+=2}
      if(ask(s,'EpicRolldown')&&x===8)free+=20;
      if(ask(s,'MaxBuild')&&x===9)free+=3;
    }
    return {lvl,cost:clicks*fee,xp:lvl===10?0:xp,free,heal}
  }
  function risk(s){
    const loss=(s.loss||[0,2,5,9,11,15,19,24,150][stage(s)])*(ask(s,'CursedCrown')&&!s.loss?2:1);
    const lives=Math.ceil(s.hp/loss);
    const urgency=clamp(.06+.68*Math.exp(-(lives-1)/2.4)+s.pressure*.125+Math.max(0,stage(s)-3)*.051+(s.alive<=3?.19:0)+(s.goal==='top'&&s.alive>4?.085:0)+(s.streak>=3?.065:0),.03,1);
    return {loss,lives,urgency:lives===1?1:urgency}
  }
  function traitOf(s,id,eq){
    let ts=[...U[id].traits];
    if(s.collab.includes(id))ts.push('Collab');
    if(id==='Sona'&&s.sona)ts.push(s.sona);
    for(let item of eq[id]||[])if(I[item].trait)ts.push(I[item].trait);
    return mod(ts);
  }
  function traits(s,line,q,eq){
    let r={};
    for(let id of line)for(let t of traitOf(s,id,eq))r[t]=(r[t]||0)+(t==='KDA'?stars(q[id]):1);
    return Object.entries(r).map(([t,n])=>{
      let bp=T[t].bp.filter(b=>b<=n),prism=s.quest.includes(t)&&n>=({KDA:21,Heartsteel:7,TrueDamage:5,Pentakill:7,IonicSpark:7}[t]||Infinity);
      return {t,n,tier:bp.length,active:bp.at(-1)||0,next:T[t].bp.find(b=>b>n)||null,prism};
    }).sort((a,b)=>+b.prism-+a.prism||b.tier-a.tier||b.n-a.n);
  }
  const equipped=s=>Object.fromEntries(s.units.map(u=>[u.id,[...u.items]]));
  function itemFit(id,k,list=[],hero=false){
    const unit=hero&&D.hero?.[id]?{...U[id],...D.hero[id],gear:{},sets:[]}:U[id];
    if(I[k]?.art){
       let a=I[k],u=unit,preferred=a.fit==='tank'?u.role==='Tank':a.fit==='fighter'?['Fighter','Assassin'].includes(u.role):a.fit==='caster'?u.role==='Caster':a.fit==='magic'?u.damage==='Magic':a.fit==='attack'?u.damage==='Attack':u.role!=='Tank';
       return (preferred?1.8:.64)*(list.includes(k)?.53:1)
    }
    if(I[k]?.base)return 1.50*itemFit(id,I[k].base,list,hero);
    if(k.startsWith('Tacticians'))return .75;
    if(I[k].trait)return .6;
    if(D.parts.includes(k))return .27;
    let u=unit,v=u.gear[k],match=0;
    const tank=['WarmogsArmor','DragonsClaw','SteadfastHeart','BrambleVest','Evenshroud','GargoyleStoneplate','Crownguard','SteraksGage','SunfireCape','SpiritVisage','IonicSpark','ProtectorsVow','TitansResolve'];
    const magic=['BlueBuff','ArchangelsStaff','JeweledGauntlet','Morellonomicon','VoidStaff','RabadonsDeathcap','AdaptiveHelm'];
    const ad=['InfinityEdge','LastWhisper','KrakensFury','Deathblade','StrikersFlail'];
    if(u.role==='Tank')match=tank.includes(k)?.62:.15;
    else if(tank.includes(k))match=['Fighter','Assassin'].includes(u.role)?.31:.09;
    else if(magic.includes(k))match=u.damage==='Magic'?.59:.14;
    else if(ad.includes(k))match=u.damage==='Attack'?.59:.14;
    else match=.42;
    if(k==='ThiefsGloves')match=1.38;
    if(v){
      let [n,delta,rate]=v;
      let q=clamp(rate/38,0,1)*.59+clamp(.17-delta,-.15,.5)*.73;
      match+=q*n/(n+360);
    }
    if(list.includes(k))match*=.48;
    if(u.sets.some(([arr])=>arr.includes(k)&&list.every(e=>arr.includes(e))))match+=.14;
    return Math.max(.04,match)
  }
  function makeContext(s){
    const eq=equipped(s),goal=s.goal==='win',env=risk(s),avail=available(s),stats={},aff={},bonds={},meta={};
    for(let id of IDS){
      let u=U[id],ts=traitOf(s,id,eq),items=eq[id]||[],qual=clamp(goal?u.wonDiff/6:u.top4Diff/10,-1,1);
      let power=1.85+u.cost*.69+(u.cost>=4?.4:0)+.29*qual;
      let gear=sum(items.map((it,i)=>.47*itemFit(id,it,items.slice(0,i))+.25))+.04*items.length;
      let front=u.role==='Tank'?1:['Fighter','Assassin'].includes(u.role)?.46:0;
      stats[id]={ts,power,gear,front};
      bonds[id]={};aff[id]=0;meta[id]=0;
    }
    for(let i of IDS)for(let j of IDS)if(i<j){
      let pair=D.pairs[i+'/'+j];
      bonds[i][j]=bonds[j][i]=pair?pair[0]*.42:0;
    }
    return {s,eq,env,avail,stats,aff,bonds,meta};
  }
  function power(ctx,q,id){
    let {power:p,gear:g}=ctx.stats[id];
    let st=stars(q[id]);
    return (p+g)*[0,1,1.54,2.43][st]+(st===3&&U[id].cost>=4?U[id].cost*2:0)
  }
  function teamScore(ctx,line,q){
    const {s,stats,bonds}=ctx;
    let total=0,front=0,carry=0,tc={},synergy=0,active=0;
    for(let i=0;i<line.length;i++){
      let id=line[i],m=stats[id],p=power(ctx,q,id);
      total+=p;front+=m.front;carry=Math.max(carry,p*(1-m.front*.7));
      for(let t of m.ts)tc[t]=(tc[t]||0)+(t==='KDA'?stars(q[id]):1);
      for(let j=0;j<i;j++)synergy+=bonds[id][line[j]]||0;
    }
    for(let t in tc){
      let b=T[t],n=tc[t];if(b.unique)continue;
      let ix=0;
      for(let v of b.bp){if(n>=v)ix++;else break}
      if(!ix)continue;
      active++;
      let val=(.65+Math.min(b.bp[ix-1],7)*.28)*(.93+Math.min(10,line.length)*.038);
      if(t==='KDA')val=.87*ix+.25;
      if(t==='Heartsteel'&&n===1)val=.55;
      if(t==='Collab'||t==='Rock')val+=.42;
      if(t==='EDM')val=1.55;
      if(s.quest.includes(t)&&n>=({KDA:21,Heartsteel:7,TrueDamage:5,Pentakill:7,IonicSpark:7}[t]||Infinity))val+=14;
      total+=val+.36*(ix-1);
    }
    if(tc.Jazz>=2)total+=active*.16;
    let short=Math.max(0,(line.length*.36)-front);
    total+=carry*.17+synergy*(line.length>5?1:.68)-short*1.6-Math.max(0,front-line.length*.74)*.92;
    return total
  }
  // Enumerate small line-ups, then bounded beam search for unusually wide benches.
  function lineSearch(ctx,q,lvl){
    let cap=slots(ctx.s,lvl),all=Object.keys(q).filter(id=>q[id]>0).sort((a,b)=>power(ctx,q,b)-power(ctx,q,a)),pieces=pieceCount(q);
    if(pieces>ctx.s.bench+cap)return null;
    const use=id=>space(id)+Number(ask(ctx.s,'TheGoldenDragon')&&!!ctx.eq[id]?.includes('Artifact_MogulsMail'));
    if(sum(all.map(use))<=cap)return benchUse(ctx.s,q,all,lvl)<=ctx.s.bench?{line:all,score:teamScore(ctx,all,q)}:null;
    let best=null;
    function visit(a){
      if(pieces-a.length>ctx.s.bench&&benchUse(ctx.s,q,a,lvl)>ctx.s.bench)return;
      let score=teamScore(ctx,a,q);
      if(!best||best.score<score)best={line:[...a],score};
    }
    if(all.length<=12){
      let chosen=[];
      function rec(i,left){
        if(!left||i===all.length){visit(chosen);return}
        if(all.length-i<left-(all.includes('BaronNashor')?1:0)&&!ask(ctx.s,'TheGoldenDragon'))return;
        let id=all[i],cost=space(id)+Number(ask(ctx.s,'TheGoldenDragon')&&!!ctx.eq[id]?.includes('Artifact_MogulsMail'));
        if(left>=cost){chosen.push(id);rec(i+1,left-cost);chosen.pop()}
        rec(i+1,left);
      }
      rec(0,cap);
    }else{
      let beam=[{line:[],pos:0,left:cap,merit:0}];
      for(let j=0;j<cap;j++){
        let next=[];
        for(let b of beam)for(let i=b.pos;i<all.length;i++){
          let id=all[i],n=b.left-space(id)-Number(ask(ctx.s,'TheGoldenDragon')&&!!ctx.eq[id]?.includes('Artifact_MogulsMail'));if(n<0)continue;
          if(all.length-i-1<n-1)break;
          let line=b.line.concat(id);
          if(!n||i===all.length-1)visit(line);
          else next.push({line,pos:i+1,left:n,merit:teamScore(ctx,line,q)-n*4});
        }
        beam=next.sort((x,y)=>y.merit-x.merit).slice(0,12);if(!beam.length)break;
      }
    }
    return best;
  }
  function compFit(ctx,q){
    const {s,avail}=ctx,gear=s.gear.concat(s.units.flatMap(u=>u.items));
    let result=[];
    for(let c of D.comps){
      let have=c.team.filter(id=>q[id]),locked=c.team.filter(id=>!avail.has(id)),main=c.carry;
      if(c.team.some(id=>(id==='AkaliKDA'&&avail.has('AkaliTD'))||(id==='AkaliTD'&&avail.has('AkaliKDA'))))continue;
      let conflict=(s.held[main]||0)/D.pool[U[main].tier];
      let strength=(s.goal==='win'?(c.win-12.5)/6:(c.top-50)/8)*c.count/(c.count+1800);
      let match=sum(have.map(id=>1+.22*(stars(q[id])-1)))+Math.min(q[main]||0,c.slow?9:3)*.32;
      let fitItems=sum(gear.map(i=>Math.max(0,itemFit(main,i)-.52)))+sum(s.parts.map(i=>Object.keys(U[main].gear).some(k=>I[k].parts.includes(i)&&itemFit(main,k)>1.12)?.13:0));
      let merit=1.55*match+Math.min(fitItems,3)*.56+strength-.57*locked.length-(avail.has(main)?0:1.25)-2.4*conflict;
      if(c.slow&&s.level>c.lv&&!q[main])merit-=2.5;
      if(s.focus&&main===s.focus)merit+=1.8;
      result.push({...c,merit,have,locked,conflict});
    }
    return result.sort((a,b)=>b.merit-a.merit);
  }
  function setup(ctx,q){
    const {s}=ctx;
    let routes=compFit(ctx,q);
    for(let [i,c]of routes.slice(0,3).entries())for(let id of c.team)
      ctx.meta[id]+=clamp(c.have.length/4,.08,1)*(c.carry===id?1.4:.48)*[1,.56,.32][i];
    for(let id of IDS){
      let copies=q[id]||0;
      ctx.aff[id]=(id===s.focus?2:0)+ctx.meta[id]+Math.min(3,(ctx.eq[id]||[]).length)*.46+.04*U[id].tier+(copies>=5?.54:0);
    }
    return routes;
  }
  function goalCount(s,id,n){
    if(s.focus===id&&s.aim)return [0,1,3,9][s.aim];
    return n<1?1:n<3?3:9;
  }
  function poolWeight(s,id,n,penalty=s.penalty){
    if(!U[id].gate)return 1;
    if(n===0&&s.skipped.includes(id))return .2;
    if(U[id].tier>=4&&n>=3&&!s.popular.includes(id))return penalty/100;
    return 1;
  }
  function pool(ctx,q,id,penalty=ctx.s.penalty){
    let s=ctx.s,t=U[id].tier,p=D.pool[t],target=ctx.avail.has(id)&&q[id]!==9?Math.max(0,p-(q[id]||0)-(s.held[id]||0)):0,rest=0;
    for(let k of ctx.avail)if(k!==id&&U[k].tier===t&&q[k]!==9){
      let n=q[k]||0;
      rest+=Math.max(0,p-n-(s.held[k]||0))*poolWeight(s,k,n,penalty)
    }
    return {target,rest:Math.max(0,rest-(s.outside[t]||0))};
  }
  // Distribution of target copies in one fresh shop. Branch on tier first,
  // then remove each seen card until the five slots are filled. Weights are
  // frozen within one shop. Another tier does not change the tier's pool.
  function shopLaw(rate,target,rest,weight=1,slots=5){
    let dp=[[1]];
    for(let step=0;step<slots;step++){
      let next=Array.from({length:step+2},()=>Array(step+2).fill(0));
      for(let hit=0;hit<=step;hit++)for(let miss=0;miss<=step-hit;miss++){
        let mass=dp[hit][miss];if(!mass)continue;
        let a=Math.max(0,target-hit)*weight,b=Math.max(0,rest-miss);
        let chance=a+b?rate:0,yes=a+b?a/(a+b):0;
        next[hit][miss]+=mass*(1-chance);
        next[hit+1][miss]+=mass*chance*yes;
        next[hit][miss+1]+=mass*chance*(1-yes);
      }
      dp=next;
    }
    return dp.map(sum);
  }
  // Exact absorbing DP for the specified one-unit, fixed-pool model.
  // Reserve every purchase in the success event. Other purchases are forbidden.
  function focusOdds(ctx,q,id,lvl,budget,free=0,goal=0,penalty=ctx.s.penalty){
    const {s}=ctx,u=U[id],have=q[id]||0,need=(goal||goalCount(s,id,have))-have;
    let {target,rest}=pool(ctx,q,id,penalty);
    const guaranteed=s.pending===id?1:0;
    let price=u.cost*need,rolls=Math.max(0,Math.floor((budget-price)/s.rollPrice)+free);
    let result={have,need,price:Math.max(0,price),target,rest,rolls,prob:0,one:0,reason:''};
    if(need<=0)return {...result,reason:'目標已達成',prob:1,need:0,rolls:0};
    if(!ctx.avail.has(id))return {...result,reason:'尚未解鎖',rolls:0};
    if(s.shopOff)return {...result,reason:'商店關閉',rolls:0};
    if(need>target)return {...result,reason:'牌庫不足',rolls:0};
    if(price>budget)return {...result,reason:'購牌金不足',rolls:0};
    if(rolls===0)return {...result,reason:'沒有刷新預算'};
    const rate=D.odds[lvl][u.tier-1]/100;
    if(!rate&&!guaranteed)return {...result,reason:'此等級抽不到'};
    let law=[];
    for(let hit=0;hit<need;hit++)law.push(shopLaw(rate,target-hit,rest,poolWeight(s,id,have+hit,penalty)));
    const first=s.pending?shopLaw(rate,target-guaranteed,Math.max(0,rest-(s.pending!==id&&U[s.pending].tier===u.tier?1:0)),poolWeight(s,id,have,penalty),4):law[0];
    result.one=guaranteed?1:1-first[0];
    let mass=Array(need+1).fill(0);mass[0]=1;
    let ticket=ask(s,'PrismaticTicket'),max= ticket?Math.ceil(rolls/.55)+65:rolls;
    let trials=Array(rolls+1).fill(0);trials[0]=1;
    for(let r=0;r<max;r++){
      let next=Array(need+1).fill(0);
      for(let x=0;x<need;x++)if(mass[x]){
        let l=r===0?first:law[x];
        for(let k=0;k<l.length;k++)if(l[k])next[Math.min(need,x+k+(r===0?guaranteed:0))]+=l[k]*mass[x];
      }
      let live=ticket?1-trials[rolls]:1;
      result.prob+=live*next[need];next[need]=0;mass=next;
      if(ticket){
        trials[rolls]+=trials[rolls-1]*.55;
        for(let j=rolls-1;j>0;j--)trials[j]=.45*trials[j]+.55*trials[j-1];
        trials[0]*=.45;
      }
      if(live<1e-12||sum(mass)<1e-12)break;
    }
    result.prob=clamp(result.prob,0,1);return result
  }
  function chooseFocus(ctx,q,line){
    if(ctx.s.focus)return ctx.s.focus;
    let a=Object.keys(q).filter(k=>q[k]<9);
    let merit=id=>{
      let n=q[id],missing=goalCount(ctx.s,id,n)-n;
      return ctx.aff[id]*1.6+(line.includes(id)?.8:0)+3.2/missing+U[id].tier*.19-(n>=3&&n<=4&&U[id].tier>=4?4:0)
    };
    return a.sort((a,b)=>merit(b)-merit(a))[0]||ctx.s.pending||'';
  }
  function economy(ctx,g,urgency=ctx.env.urgency){
    let s=ctx.s,preserve=Math.max(0,1-urgency);
    let rate=.21+.055*(s.goal==='win')+.05*(stage(s)<4);
    let future=(Math.min(g,icap(s)*10)*rate+Math.max(0,g-icap(s)*10)*rate*.56+interest(s,g)*1.05);
    if(ask(s,'InvestedPlus')||ask(s,'InvestedPlusPlus'))future+=.7*clamp(Math.floor((g-50)/10),0,3);
    return future*preserve+.014*g;
  }
  function holdValue(ctx,q,line){
    let v=0,late=ctx.env.urgency;
    for(let id in q){
      let n=q[id],inLine=line.includes(id),sc=ctx.aff[id];
      let saved=U[id].cost*(n-(inLine?(n>=9?9:n>=3?3:1):0));
      v+=Math.min(8,saved)*.079+(n===2?.46:n>=5&&n<9?.42*(n-4):0)*(.46+Math.min(1.4,sc));
      if(!inLine)v+=Math.min(.95,sc*.49);
      if(inLine)v+=Math.min(.85,sc*.3);
    }
    return v*(1-late)**1.25;
  }
  function deterministic(ctx){
    const {s}=ctx,q0=counts(s),baseGold=s.gold,plans=[],seen=new Set();
    let maxLv=Math.min(10,s.level+2);
    for(let to=s.level;to<=Math.max(s.level,maxLv);to++){
      let lc=levelCost(s,to);if(!lc||lc.cost>baseGold)continue;
      let lvl=lc.lvl;
      for(let mask=0;mask<1<<s.shop.length;mask++){
        let q={...q0},buy=[],cash=baseGold-lc.cost;
        for(let j=0;j<s.shop.length;j++)if(mask>>j&1){
          let id=s.shop[j];buy.push(id);cash-=U[id].cost;q[id]=(q[id]||0)+1;
        }
        let key=lvl+'-'+[...buy].sort().join('.');
        if(cash<0||buy.some(id=>q[id]>9||ask(s,'DuplicatorDeal')&&q[id]===9)||seen.has(key))continue;
        seen.add(key);
        let opt=lineSearch(ctx,q,lvl);if(!opt)continue;
        let {line,score}=opt,stock=holdValue(ctx,q,line);
        // Never pay for an unused singleton with no appreciable future synergy.
        if(buy.some(id=>!line.includes(id)&&q[id]===1&&ctx.aff[id]<.79))continue;
        buy.sort((a,b)=>(copies(q[a])-copies(q0[a]||0))-(copies(q[b])-copies(q0[b]||0)));
        let asset=(lc.cost*.072+Math.min(2,lvl-s.level)*.65+lc.heal*.12)*(1-ctx.env.urgency);
        let grade=score+stock+asset+economy(ctx,cash);
        plans.push({q,buy,cash,lc,lvl,line,score,stock,asset,grade});
        // Compare keeping duplicators with completing one immediate upgrade.
        if(s.dupes+s.small)for(let id of Object.keys(q)){
          let n=q[id],add=(n>=3?9:3)-n,small=U[id].cost<=3?Math.min(add,s.small):0,big=add-small;
          if(add<=0||big>s.dupes||ask(s,'DuplicatorDeal')&&n+add>=9||(s.held[id]||0)+n+add+s.shop.filter(j=>j===id).length-buy.filter(j=>j===id).length>D.pool[U[id].tier])continue;
          let q2={...q,[id]:n+add},opt2=lineSearch(ctx,q2,lvl);
          if(!opt2||!opt2.line.includes(id))continue;
          let penalty=(small*1.4+big*3.7)*(1-ctx.env.urgency),hold=holdValue(ctx,q2,opt2.line);
          plans.push({q:q2,buy,cash,lc,lvl,...opt2,stock:hold,asset:asset-penalty,dup:{id,big,small},
            grade:opt2.score+hold+asset-penalty+economy(ctx,cash)});
        }
      }
    }
    return plans.sort((a,b)=>b.grade-a.grade||b.cash-a.cash)
  }


  // The stochastic policy follows a small basket: high-value upgrades, the
  // designated search target, and a small number of substitutes. All outcomes
  // share the same random streams for the same level and shop index.
  function rng(seed){
    return ()=>{seed|=0;seed=seed+0x6D2B79F5|0;let x=Math.imul(seed^seed>>>15,1|seed);
      x=x+Math.imul(x^x>>>7,61|x)^x;return ((x^x>>>14)>>>0)/4294967296};
  }
  function basket(ctx,p,focus,aim,routes){
    const {q,lvl,line,score}=p,{s,avail}=ctx;
    let cand=mod([...line,...Object.keys(q),focus,s.pending,...routes.slice(0,2).flatMap(c=>c.team)]).filter(id=>id&&avail.has(id));
    let a=[];
    for(let id of cand){
      let n=q[id]||0,goal=id===focus?aim:n===0?1:n<3?3:9;
      let u=U[id],poolN=D.pool[u.tier]-n-(s.held[id]||0);
      if(goal<=n||goal-n>poolN||(id!==s.pending&&!D.odds[lvl][u.tier-1]))continue;
      if(n>=3&&n<5&&ctx.aff[id]<.8&&id!==focus)continue;
      let test={...q,[id]:goal},best=lineSearch(ctx,test,lvl);
      if(!best)continue;
      let gain=best.score-score;
      if(gain<.32&&id!==focus&&id!==s.pending)continue;
      let rating=(gain+.44*ctx.aff[id])/(goal-n)**1.34/(1+u.cost*.1)+(id===focus?3.1:0)+(id===s.pending?1.7:0);
      a.push({id,n,goal,gain,rating,tier:u.tier,cost:u.cost});
    }
    return a.sort((x,y)=>y.rating-x.rating).slice(0,7);
  }
  function makeRoller(ctx,p,focus,aim,routes){
    const {s,avail}=ctx,B=basket(ctx,p,focus,aim,routes),cache=new Map();
    let rest=[0,0,0,0,0,0],byTier=Array.from({length:6},()=>[]);
    B.forEach((b,i)=>byTier[b.tier].push(i));
    for(let id of avail)if(!B.some(b=>b.id===id)){
      let t=U[id].tier,n=p.q[id]||0;
      if(n<9)rest[t]+=Math.max(0,D.pool[t]-n-(s.held[id]||0))*poolWeight(s,id,n)
    }
    rest=rest.map((x,i)=>Math.max(0,x-(s.outside[i]||0)));
    const odds=D.odds[p.lvl],ticket=ask(s,'PrismaticTicket'),maxSpace=slots(s,p.lvl);
    let memo=new Map();
    function assess(take){
      let key=take.join('');
      if(!cache.has(key)){
        let q={...p.q},total=0;
        B.forEach((b,i)=>{if(take[i])q[b.id]=b.n+take[i];if(take[i]&&b.n+take[i]>=b.goal)total++});
        let repr=B.map((b,i)=>stars(b.n+take[i])).join('')+'/'+pieceCount(q);
        if(!memo.has(repr))memo.set(repr,lineSearch(ctx,q,p.lvl));
        let opt=memo.get(repr);
        if(!opt){cache.set(key,null);return null}
        let delta=opt.score-p.score;
        let sub=holdValue(ctx,q,opt.line)-p.stock;
        cache.set(key,{delta,sub,total,free:s.bench+opt.line.length-pieceCount(q),count:pieceCount(q)});
      }
      return cache.get(key)
    }
    function sample(floor,r){
      let cash=p.cash,free=p.lc.free,tries=0,take=B.map(()=>0),done=assess(take);
      let remaining=B.length,gotFocus=(p.q[focus]||0)>=aim;
      while(remaining&&tries<240){
        let fee=free>0?0:s.rollPrice;
        let can=B.some((b,i)=>take[i]+b.n<b.goal&&b.cost+fee<=cash-floor);
        if(!can)break;
        if(free>0)free--;cash-=fee;
        let shop=B.map(()=>0),other=rest.slice();
        if(!tries&&s.pending){
          let index=B.findIndex(b=>b.id===s.pending);
          if(index>=0)shop[index]++;
          else other[U[s.pending].tier]--;
        }
        for(let j=0;j<5;j++){
          let costRoll=r()*100,roll=r();if(!tries&&s.pending&&j===4)continue;
          let t=1;while(t<5&&(costRoll-=odds[t-1])>=0)t++;
          let ids=byTier[t];if(!ids.length)continue;
          let weight=0;
          for(let i of ids){
            let b=B[i],n=b.n+take[i],left=D.pool[t]-n-(s.held[b.id]||0)-shop[i];
            weight+=n>=9?0:Math.max(0,left)*poolWeight(s,b.id,n);
          }
          let point=roll*(weight+Math.max(0,other[t]));
          if(point>=weight){other[t]--;continue}
          for(let i of ids){
            let b=B[i],n=b.n+take[i],left=D.pool[t]-n-(s.held[b.id]||0)-shop[i];
            if(n<9&&(point-=Math.max(0,left)*poolWeight(s,b.id,n))<0){shop[i]++;break}
          }
        }
        tries++;if(ticket&&r()<.45)free++;
        let order=B.map((_,i)=>i).filter(i=>shop[i]).sort((i,j)=>{
          let completes=x=>+(B[x].n+take[x]+shop[x]>=B[x].goal);
          return completes(j)-completes(i)||i-j
        });
        for(let i of order){
          let b=B[i],n=b.n+take[i];
          let m=Math.min(shop[i],b.goal-n,Math.floor((cash-floor)/b.cost));
          if(!m)continue;
          if(n+m<b.goal&&cash-floor<b.cost*(b.goal-n))continue;
          if(n+m<b.goal&&ctx.env.lives===1&&cash-floor<=b.cost*(b.goal-n)&&free===0)continue;
          let v=0;
          while(m>0){
            take[i]+=m;
            let valid=assess(take);
            if(valid&&pieceCount(p.q)+sum(B.map((x,k)=>copies(x.n+take[k])-copies(x.n)))<=s.bench+maxSpace){
              v=m;done=valid;break;
            }
            take[i]-=m;m--;
          }
          if(!v)continue;
          cash-=v*b.cost;
          if(n+v===b.goal){remaining--;if(b.id===focus)gotFocus=true}
        }
        if(done.delta>=Math.max(2.8,stage(s)*.98)&&ctx.env.urgency<.74)break;
        if(gotFocus&&focus&&aim>=3&&(p.q[focus]||0)<aim&&ctx.env.urgency<.88)break;
      }
      let value=p.score+done.delta+p.stock+done.sub+p.asset+economy(ctx,cash);
      return {cash,delta:done.delta,tries,gotFocus,value,up:done.delta>.25};
    }
    function simulate(floor,N){
      let gain=0,gain2=0,paid=0,score=0,value2=0,success=0,hit=0,tries=0,inte=0;
      for(let i=0;i<N;i++){
        let a=sample(floor,rng((i+1)*31541+891270));
        score+=a.value;value2+=a.value*a.value;paid+=p.cash-a.cash;gain+=a.delta;gain2+=a.delta*a.delta;
        hit+=+a.gotFocus;tries+=a.tries;success+=+a.up;inte+=interest(s,a.cash);
      }
      score/=N;gain/=N;
      let sd=Math.sqrt(Math.max(0,gain2/N-gain*gain));
      let riskAdjust=(s.goal==='win'&&ctx.env.lives>2&&s.alive>3?.048:-.078)*sd;
      return {floor,N,paid:paid/N,rolls:tries/N,boost:gain,chance:success/N,hit:hit/N,inte:inte/N,grade:score+riskAdjust,
        se:Math.sqrt(Math.max(0,value2/N-score*score)/N),targets:B.map(b=>[b.id,b.goal])};
    }
    return {simulate,B};
  }
  function policies(ctx,det,focus,aim,routes,N){
    let {s}=ctx,out=[];
    for(let lvl of mod(det.map(p=>p.lvl))){
      let group=det.filter(p=>p.lvl===lvl),p=group[0];
      for(let alt of mod([p,group.find(x=>!x.buy.length)].filter(Boolean)))out.push({...alt,floor:null,N:0,boost:0,rolls:0,paid:0,hit:+((alt.q[focus]||0)>=aim),chance:0,inte:interest(s,alt.cash),se:0,targets:[]});
      if(s.shopOff||(!p.lc.free&&p.cash<3))continue;
      let {simulate,B}=makeRoller(ctx,p,focus,aim,routes);
      if(!B.length)continue;
      let floors=mod([Math.max(0,Math.min(icap(s)*10,10*Math.floor((p.cash-1)/10))),Math.max(0,10*Math.floor((p.cash-11)/10)),Math.min(30,10*Math.floor(p.cash/20)),10,0]);
      for(let f of floors.filter(f=>f>=0&&f<p.cash)){
        let r=simulate(f,N);if(r.rolls>0&&r.paid>0)out.push({...p,...r});
      }
    }
    return out.sort((x,y)=>y.grade-x.grade||y.cash-y.paid-(x.cash-x.paid))
  }
  // Item allocation beam. Inventory is a multiset. A used component, item,
  // occupied equipment slot or an emblem cannot be consumed a second time.
  function equipPlan(ctx,p){
    const {s}=ctx,line=p.line;
    const recipes=Object.keys(I).filter(k=>I[k].parts);
    let start={parts:[...s.parts],gear:[...s.gear],eq:structuredClone(ctx.eq),plan:[],value:0};
    let beam=[start],best=start,alternatives=[];
    const known=traits(s,line,p.q,start.eq);
    for(let depth=0;depth<Math.floor(s.parts.length/2)+s.gear.length;depth++){
      let candidates=[],seen=new Set();
      for(let b of beam){
        let options=mod(b.gear).map(k=>[k,false]);
        for(let k of recipes){
          let [a,c]=I[k].parts;
          if(b.parts.includes(a)&&b.parts.includes(c)&&(a!==c||b.parts.indexOf(a)!==b.parts.lastIndexOf(c)))options.push([k,true]);
        }
        for(let [k,craft]of options){
          let t=I[k].trait,team=k.startsWith('Tacticians');
          let choices=[];
          for(let id of team?['']:line){
            let cur=b.eq[id]||[];
            if(k==='Artifact_MogulsMail'&&ask(s,'TheGoldenDragon')&&sum(line.map(j=>space(j)+Number(!!b.eq[j]?.includes(k))))>=slots(s,p.lvl))continue;
            if(I[k]?.single&&cur.includes(k))continue;
            if(!team&&(cur.length>=3||cur.some(it=>it.endsWith('ThiefsGloves'))||(k.endsWith('ThiefsGloves')&&cur.length)))continue;
            if(t&&traitOf(s,id,b.eq).includes(t))continue;
            if(cur.includes(k)&&['LastWhisper','RedBuff','Morellonomicon','IonicSpark','Evenshroud','BlueBuff','InfinityEdge','JeweledGauntlet','SunfireCape','EdgeOfNight','Quicksilver','VoidStaff'].includes(k))continue;
            let fit=team?3.65:itemFit(id,k,cur,ask(s,id+'19_HeroAugment')),why='';
            if(t){
              let n=traits(s,line,p.q,b.eq).find(x=>x.t===t)?.n||0;
              let after=n+(t==='KDA'?stars(p.q[id]):1),cross=T[t].bp.some(x=>x>n&&x<=after);
              fit=cross?2.26:.38;why=T[t].name+' '+n+' → '+after;
            }else if(team)why='增加一格人口，另在額外人口欄記錄';
            else{
              let x=U[id].gear[k];
              if(x)why='持有樣本 '+x[0].toLocaleString('en-US')+' 筆';
              else why='依角色職責估算';
            }
            let utility=team?fit:fit*(1+.11*(stars(p.q[id])-1)+.047*U[id].tier+.066*ctx.aff[id]);
            if(craft&&!team)utility-=.84-.49*ctx.env.urgency;
            if(!craft&&!team)utility-=.14;
            if(utility>0)choices.push({id,k,why,utility,craft});
          }
          for(let a of choices.sort((x,y)=>y.utility-x.utility).slice(0,2)){
            let key=b.plan.concat(a).map(x=>x.id+'='+x.k+(x.craft?1:0)).sort().join('/');
            if(seen.has(key))continue;seen.add(key);
            let parts=b.parts.slice(),gear=b.gear.slice(),eq={...b.eq};
            if(craft)for(let it of I[k].parts)parts.splice(parts.indexOf(it),1);
            else gear.splice(gear.indexOf(k),1);
            if(a.id)eq[a.id]=[...(eq[a.id]||[]),k];
            let c={parts,gear,eq,plan:b.plan.concat(a),value:b.value+a.utility};
            candidates.push(c);
            if(c.value>best.value)best=c;
          }
        }
      }
      beam=candidates.sort((x,y)=>y.value-x.value).slice(0,22);
      if(depth===0)alternatives=beam.map(x=>x.plan[0]);
      if(!beam.length)break;
    }
    return {...best,alternatives:alternatives.filter(a=>!best.plan.some(x=>x.k===a.k&&x.id===a.id)).slice(0,3)};
  }
  function unlockInfo(ctx,p,eq){
    const {s}=ctx,line=p.line,q=p.q,ts=id=>traitOf(s,id,eq);
    let progress={};
    function need(id,keys,threshold,byStar=false){
      let n=sum(line.filter(j=>ts(j).some(t=>keys.includes(t))).map(j=>byStar?stars(q[j]):1));
      progress[id]=[n,threshold,byStar?'星':'人'];
    }
    need('Evelynn',['KDA','Renegade'],3);need('Alune',['Heartsteel','Prodigy'],4);
    need('Kayle',['Pentakill','Swiftstriker'],4);need('Vayne',['Rock','Trickshot'],5,true);
    need('Yasuo',['TrueDamage','Slayer'],6,true);need('Zac',['BeachPop','Juggernaut'],5);
    need('AkaliKDA',['KDA'],12,true);need('Mordekaiser',['Pentakill'],9,true);
    for(let [id,keys,n] of [['Jinx',['IonicSpark','Hitmaker'],3],['Samira',['Classical','Renegade','Trickshot'],2],['Ashe',['BeachPop'],2]]){
      progress[id]=[Math.max(0,...line.filter(k=>ts(k).some(t=>keys.includes(t))).map(k=>eq[k]?.length||0)),n,'件'];
    }
    for(let [id,k] of [['Kobuko','Ziggs'],['Tibbers','Annie']])progress[id]=[+(line.includes(k)&&stars(q[k])>=2&&(eq[k]?.length||0)>0),1,'組'];
    progress.Aphelios=[Math.max(0,...line.filter(x=>['Alune','Yone'].includes(x)).map(k=>stars(q[k]))),2,'星'];
    progress.Smeech=[traits(s,line,q,eq).filter(x=>x.active&&!T[x.t].unique).length,9,'項'];
    progress.Pyke=[p.cash,85,'金'];
    const past=s.ledger||{},fields={Lulu:['casts',10,'次'],Tristana:['kills',5,'次'],Seraphine:['roll',4,'次'],Thresh:['capture',275,'秒'],Wukong:['xayah',25000,'傷害'],Gwen:['fans',250,'次'],Janna:['interest',25,'金'],LeeSin:['damage',40,'點'],Teemo:['hype',900,'點'],Sona:['stacks',20,'次']};
    for(let [id,[field,target,label]]of Object.entries(fields))progress[id]=[Math.floor(past[field]||0),target,label];
    progress.AkaliTD=[Math.max((past.bling||0)+(past.tf||0),past.tdEarned||0),320,'點'];
    progress.BaronNashor=past.instruments===5?[Math.floor(past.malz||0),60000,'傷害']:[past.instruments||0,5,'種'];
    progress.Rakan=[Number(!!past.won)+Number(!!past.lost),2,'項'];
    progress.Vladimir=[+Object.values(position(ctx,p,eq)).filter((k,i)=>k&&i<14).length,1,'人'];
    progress.Alistar=[+line.some(id=>['Caster','Marksman'].includes(U[id].role)&&eq[id]?.includes('ChainVest')),1,'人'];
    return gated.map(id=>{
      let [lv,tip]=U[id].gate,cond=progress[id];
      let lock=(id==='AkaliKDA'&&ctx.avail.has('AkaliTD'))||(id==='AkaliTD'&&ctx.avail.has('AkaliKDA'))||(id==='Seraphine'&&s.stage>='2-4');
      let ready=!!(cond&&(id==='Vladimir'?cond[0]===1:cond[0]>=cond[1])&&(id!=='BaronNashor'||(past.malz||0)>=60000)&&p.lvl>=lv&&!lock);
      return {id,lv,tip,cond,ready,lock,open:ctx.avail.has(id)}
    }).sort((a,b)=>+a.open-+b.open||+b.ready-+a.ready||+a.lock-+b.lock||(a.lv>p.lvl)-(b.lv>p.lvl));
  }
  function position(ctx,p,eq){
    let side=ctx.s.side==='right',grid=Array(28).fill('');
    let rank=id=>power(ctx,p.q,id)+1.2*(eq[id]?.length||0)+ctx.aff[id];
    let order=[...p.line].sort((a,b)=>rank(b)-rank(a));
    for(let id of order)if(ctx.s.positions?.[id]!==undefined)grid[ctx.s.positions[id]]=id;
    for(let id of order){
      if(ctx.s.positions?.[id]!==undefined)continue;
      let role=ask(ctx.s,id+'19_HeroAugment')&&D.hero?.[id]?D.hero[id].role:U[id].role;
      let tank=role==='Tank'||id==='Nunu',melee=['Fighter','Assassin'].includes(role)||id==='Smeech';
      let prefer=id==='Amumu'?[0,6,7]:tank?[3,5,1,4,2,6,0,10,11,9,8,12,7,13]:
        melee?[11,9,4,2,12,8,5,1,3,10,6,0,7,13]:[27,21,25,23,26,22,24,20,14,18,16,19,15,17];
      let options=mod(prefer.concat(Array.from({length:28},(_,k)=>k))).map(i=>side?i:7*Math.floor(i/7)+6-i%7);
      let open=options.filter(i=>!grid[i]);
      let pick=open.find(i=>{
        for(let j=0;j<28;j++)if(grid[j]&&(id==='Amumu'||grid[j]==='Amumu')&&Math.abs(j%7-i%7)<=1&&Math.abs(Math.floor(j/7)-Math.floor(i/7))<=1)return false;
        return true;
      });
      grid[pick??open[0]]=id;
    }
    return grid;
  }
  function augmentFit(ctx,p){
    const {s,env}=ctx,allTraits=traits(s,p.line,p.q,ctx.eq);
    return s.offers.map(id=>{
      let [name,text]=A[id],reasons=[],v=0;
      let tag=allTraits.filter(a=>!T[a.t].unique&&(name.includes(T[a.t].name)||text.includes(T[a.t].name)));
      if(tag.length){
        v+=Math.min(3,sum(tag.map(a=>a.tier*.62+.26*a.n)));
        reasons.push('場上有 '+tag.map(a=>T[a.t].name+' '+a.n).join('、'));
      }
      let linked=p.line.filter(i=>U[i].name.length>=2&&text.includes(U[i].name));
      if(linked.length){v+=1.1*linked.length;reasons.push('關聯英雄有'+linked.map(i=>U[i].name).join('、'))}
      if(/經驗|升級|等級|利息|金錢/.test(text)){
        v+=Math.max(.18,1.62-env.urgency*1.7-stage(s)*.06);
        if(/經驗|等級/.test(text)&&s.level>=9)v-=.7;
        reasons.push('經濟回報取決於剩餘回合，估計還能承受 '+(env.lives-1)+' 次同幅度落敗');
      }
      if(/重抽|刷新/.test(text)){
        let pairs=Object.keys(p.q).filter(k=>[2,5,7,8].includes(p.q[k]));
        v+=.55+Math.min(pairs.length,3)*.38;reasons.push('有 '+pairs.length+' 組接近升星的牌');
      }
      if(/生命|攻速|防禦|物防|魔防|護盾|傷害|攻擊速度|物攻|魔攻|全能吸血/.test(text)){
        v+=.74+env.urgency*1.12;reasons.push('含戰鬥或生存效果，依失血壓力加權');
      }
      if(/組件|道具|鍛造器|竊賊手套/.test(text)){
        v+=.54+(s.parts.length%2)*.19;reasons.push('可補裝備資源，需核對實際給予內容');
      }
      if(id==='ClearMind'||id==='ClutteredMind'){
        let n=pieceCount(p.q)-p.line.length,ok=id==='ClearMind'?n===0:n===s.bench;
        v+=ok?1.6:-.75;reasons.push('備戰區 '+n+' 格，'+(ok?'符合':'未達')+'條件');
      }
      if(id.includes('PrismaticTour')&&!tag.length)v-=2;
      return {id,v,reasons};
    }).sort((a,b)=>b.v-a.v)
  }
  function sellHint(ctx,p){
    let n=10-p.cash%10;
    if(interest(ctx.s,p.cash)>=icap(ctx.s)&&pieceCount(p.q)-p.line.length<ctx.s.bench)return null;
    let cand=Object.keys(p.q).filter(id=>!p.line.includes(id)&&!p.buy.includes(id)&&!ctx.eq[id]?.length&&id!==ctx.s.focus&&ctx.aff[id]<.8&&p.q[id]===1);
    let best=null;
    for(let i=1;i<(1<<cand.length);i++){
      let ids=cand.filter((k,j)=>i>>j&1),g=sum(ids.map(k=>U[k].cost));
      if(g<n||interest(ctx.s,p.cash+g)<=interest(ctx.s,p.cash))continue;
      let loss=sum(ids.map(k=>ctx.aff[k]+.35))+(g-n)*.04;
      if(!best||best.loss>loss)best={ids,g,loss};
    }
    return best;
  }
  function solve(s,N=640){
    checked(s);
    const ctx=makeContext(s),q=counts(s),routes=setup(ctx,q),det=deterministic(ctx);
    if(!det.length)throw Error('無合規配置，請檢查備戰空間或額外人口。');
    let focus=chooseFocus(ctx,q,s.units.filter(u=>u.on).map(u=>u.id))||det[0].line[0]||'';
    let aim=focus?goalCount(s,focus,q[focus]||0):0;
    let all=policies(ctx,det,focus,aim,routes,N);
    let best=all[0],gear=equipPlan(ctx,best);
    let alternatives=all.filter(a=>a!==best&&(a.lvl!==best.lvl||a.floor===null!== (best.floor===null)||Math.abs(a.paid-best.paid)>3||a.buy.join()!=best.buy.join()));
    let runner=alternatives[0]||all[1];
    let close=!!runner&&best.grade-runner.grade<Math.max(.32,2.2*Math.hypot(best.se,runner.se));
    let targets=[];
    if(focus){
      for(let lv of mod(det.map(p=>p.lvl))){
        let p=det.find(x=>x.lvl===lv),lc=p.lc;
        let floors=mod([0,10,20,30,40,50,best.floor].filter(f=>f!==null&&f<=p.cash)).sort((a,b)=>b-a);
        for(let f of floors){
          let calc=pen=>focusOdds(ctx,p.q,focus,lv,p.cash-f,lc.free,aim,pen);
          let info=calc(s.penalty);
          let lo=calc(20).prob,hi=calc(100).prob;
          targets.push({lv,f,buy:p.buy,cash:p.cash,free:lc.free,lo:Math.min(lo,hi,info.prob),hi:Math.max(lo,hi,info.prob),...info});
        }
      }
    }
    let now=s.units.filter(u=>u.on).map(u=>u.id),current=teamScore(ctx,now,q);
    let pieces=benchUse(s,best.q,best.line,best.lvl);
    let useDup=best.dup||null;
    return {best,all,close,focus,aim,targets,env:ctx.env,routes,gear,current,now,pieces,useDup,detCount:det.length,
      lineup:position(ctx,best,gear.eq),traits:traits(s,best.line,best.q,gear.eq),aug:augmentFit(ctx,best),
      gates:unlockInfo(ctx,best,gear.eq),sell:sellHint(ctx,best),orig:traits(s,now,q,ctx.eq),
      newRoutes:compFit(ctx,best.q),placed:best.line.filter(id=>!now.includes(id)),removed:now.filter(id=>!best.line.includes(id)),
      sampleN:N};
  }
  return {ledger,benchUse,xpTo,base,stars,copies,pieceCount,space,slots,interest,streakGold,income,icap,levelCost,risk,checked,counts,available,equipped,traits,makeContext,teamScore,
    pool,shopLaw,focusOdds,lineSearch,itemFit,goalCount,solve,limits,setup,deterministic,compFit,equipPlan,position,policies,basket};
}
if(typeof module!=='undefined'&&module.exports)module.exports=Solver;
