'use strict';
// Public, manually reproducible progress only. Never serialize the RNG, future
// loot schedule, other players' shops, hidden card bag or sampled future tiers.
function Ledger(D){
 const U=D.units,own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 const data=x=>x&&typeof x==='object'&&!Array.isArray(x);
 const fail=k=>{throw Error('請檢查進度欄位「'+k+'」。')};
 const fields={};
 function add(section,group,txt){
   for(let pair of txt.split(' ')){
     const [id,name,cap]=pair.split('/');fields[id]={name,section,group,cap:+cap||99999999}
   }
 }
 add('特性任務','q','hype/超流行熱度 casts/超流行施法 kills/超流行擊殺 fans/Ionic粉絲歡呼 capture/古典樂迷惑秒 stacks/合作靈感 roll/已重抽次數');
 add('特性任務','m','score/8位元累計傷害 subscriber/瑟菈紛訂閱點數 rising/曾有幾名三星/30');
 add('True Damage','q','bling/目前閃光');
 add('True Damage','p','tf/已兌現閃光 tdKills/阿卡莉參與擊殺餘數/3');
 add('True Damage','m','tdEarned/歷史取得閃光 tdRounds/累積對戰 tdLosses/B面連敗');
 add('解鎖進度','q','xayah/剎雅在場傷害 interest/剎雅在場利息 damage/剎雅對玩家傷害 malz/馬爾札哈傷害 instruments/已集樂器數/5');
 add('英雄成長','p','fame/伊羅旖名聲 petals/妮可花瓣 takedowns/維爾戈參與擊殺 beats/史洗奇節拍 tiny/初級複製裝置/50 stackHealth/全隊永久額外生命');
 add('英雄成長','m','kenKills/凱能擊殺 mogul/蒙多永久生命 recordRounds/蒙多回合數 hats/帽子數 sm/已取得徽章數');
 add('增幅計數','m','egg/金蛋剩餘回合/11 secretEgg/彩蛋剩餘回合/3 solo/獨自升等剩餘場數/5 close/關店剩餘回合/3 earned/探險累計金錢 ladder/階梯已領檔數/9 invest/已拿利息 playerDmg/累計玩家傷害 managerG/經紀人產金 pilferValue/盜取價值 air/英雄空投倒數 crates/下次空投數');
 add('增幅計數','m','attack/普攻累計 physical/物傷累計 received/承傷累計 magic/已用魔力 deal/總傷害 played/玩家戰鬥場數 combat/擊殺累計 ss/迅捷先鋒普攻 executes/殺五社處決數 steel/堅定之心層數 bladeKills/死神之刃參殺 capKills/死亡之帽參殺');
 add('資源與里程碑','m','removers/磁性卸除器 reforges/重鑄器 masterwork/傑作升級 paidHype/已領熱度檔/19 paidScore/已領8位元檔/8 paidCollab/已領靈感檔');
 const misc={p:'wins losses emo xCash scheme',q:'combat since',m:'prog step weave spotKills huge sparkRounds duet beachStage specialFinds giftMiss giftStage consecutive codes codeChoice light buys dummy alive lastLv'};
 for(let [group,v]of Object.entries(misc))for(let key of v.split(' ')){
    let id=own(fields,key)?group+'_'+key:key;fields[id]={group,name:key,cap:99999999,internal:true}
 }
 const flags={p:'lost won',m:'fullHouse tfFour ss1 forge expeditionDone pilferPaid sliced'};
 const strings=['bearer','pilferUnit','CaretakersAlly','WorththeWait','WorththeWaitII','StarOfTheShow','18_FOURcing'];
 const hero=k=>typeof k==='string'&&own(U,k);
 const int=(v,max=99999999)=>Number.isInteger(v)&&v>=0&&v<=max;
 const number=(v,max)=>Number.isFinite(v)&&v>=0&&v<=max;
 const choices={planSide:['A','B'],cashAt:[0,30,60,100,150,225,300,400,500,600,800,1000],bardMode:['horn','damage']};
 const msg={planSide:'True Damage 唱片面',cashAt:'閃光兌現門檻',bardMode:'巴德模式',mix:'嘻哈攻擊比例',spot:'經紀人格',bias:'心鋼本命',signed:'Ionic 簽名'};
 const boolMap={};for(let [group,list] of Object.entries(flags))for(let id of list.split(' '))boolMap[id]=group;
 const unique=(arr,n,pred)=>Array.isArray(arr)&&arr.length<=n&&new Set(arr).size===arr.length&&arr.every(pred);
 function check(s){
    const board=s.positions??{},o=s.ledger??{};
    if(!data(board)||!unique(Object.values(board),28,v=>int(v,27))||Object.keys(board).some(k=>!hero(k)))fail('站位');
    if(!data(o)||Object.keys(o).length>164)fail('進度');
    for(let [id,v] of Object.entries(o)){
      if(own(fields,id)){
        let f=fields[id];if(!number(v,f.cap)||(['egg','solo','ladder','close','paidHype','paidScore','paidCollab','instruments','tiny','tdRounds','air','crates'].includes(id)&&!Number.isInteger(v)))fail(f.name);
        continue
      }
      if(own(boolMap,id)){if(typeof v!=='boolean')fail(id);continue}
      if(strings.includes(id)){if(!hero(v))fail(id);continue}
      if(own(choices,id)){if(!choices[id].includes(v))fail(msg[id]);continue}
      switch(id){
        case 'tiers':
          if(!data(v)||Object.entries(v).some(([when,tier])=>!['21','32','42'].includes(when)||+when>+s.stage.replace('-','')||![1,2,3].includes(tier)))fail('已揭曉增幅階級');break;
        case 'route':if(!int(v,D.comps.length-1))fail('起始陣容');break;
        case 'star':if(!hero(v)||U[v].tier!==5||s.encounter!=='star'||+s.stage.replace('-','')>46)fail('保留五費');break;
        case 'incomeRate':if(![1,2,4,6,16].includes(v)||s.encounter!=='income')fail('奇遇收入');break;
        case 'instrumentOffer':if(!int(v,5)||!v||s.shop.length>4||s.shopOff||(o.instrumentMask||0)&(1<<v))fail('商店樂器');break;
        case 'shift':if(![1,-1].includes(v))fail('下一個增幅階級');break;
        case 'mix':if(!number(v,1))fail(msg[id]);break;
        case 'spot':if(!int(v,27))fail(msg[id]);break;
        case 'bias':case 'signed':case 'locked':case 'aim':if(!unique(v,id==='bias'?2:id==='signed'?10:28,hero))fail(msg[id]||id);break;
        case 'instrumentMask':if(!int(v,62)||v%2||v.toString(2).split('1').length-1!==(o.instruments||0))fail('樂器種類');break;
        case 'heart':if(!Array.isArray(v)||v.length!==4||!v.every(x=>number(x,99999999)))fail(id);break;
        case 'track':if(typeof v!=='string'||!/^[WL]{0,7}$/.test(v))fail(id);break;
        case 'pattern':if(!D.rewards.tourPatterns.includes(v))fail(id);break;
        case 'emblem':if(typeof v!=='string'||!D.items[v]?.trait)fail(id);break;
        case 'rep':if(!D.parts.includes(v))fail(id);break;
        case 'rock':case 'cook':case 'boosters':
          if(!data(v)||Object.keys(v).length>94||Object.entries(v).some(([k,x])=>!hero(k)||(id==='boosters'?(!Array.isArray(x)||x.length!==6||x.some(n=>!int(n,300))):!number(x,999999))))fail(id);break;
        case 'augAt':case 'progress':case 'once':
          if(!data(v)||Object.keys(v).length>20||Object.entries(v).some(([k,x])=>!own(D.effects,k)||!int(x,id==='augAt'?87:99999)||id==='augAt'&&(x>+s.stage.replace('-','')||!x||!/^[1-8][1-7]$/.test(String(x)))))fail(id);
          break;
        case 'code':
          if(!data(v)||Object.keys(v).sort().join()!=='at,match,stage,tier'||typeof v.match!=='string'||!/^[BSXR]{4,12}$/.test(v.match)||!int(v.at,v.match.length-1)||!int(v.tier,2)||!int(v.stage,8)||v.stage<2)fail('作弊密碼');break;
        case 'rollMeter':
          if(!data(v)||Object.keys(v).sort().join()!=='parts,target,value,wait'||Object.values(v).some(x=>!number(x,99999)))fail(id);break;
        default:fail('未知參數')
      }
    }
 }
 function store(p){
    const o={},m=p.mem,from={p,q:p.quest,m};
    for(let [id,f] of Object.entries(fields)){
       const v=from[f.group][f.internal?f.name:id];
       if(typeof v==='number'&&(v>0||id==='close'||id==='codeChoice'))o[id]=v
    }
    for(let [id,group] of Object.entries(boolMap))if(from[group][id])o[id]=true;
    for(let k of ['planSide','cashAt','bardMode','spot','mix'])if(p[k]!==undefined&&p[k]!=='')o[k]=p[k];
    for(let k of ['bias','locked'])if(p[k]?.length)o[k]=p[k].slice();
    for(let k of strings)if(hero(m[k]))o[k]=m[k];
    for(let k of ['heart','signed','track','pattern','emblem','rep','code','rollMeter','boosters','cook','rock'])if(m[k])o[k]=structuredClone(m[k]);
    if(m.instruments)o.instrumentMask=m.instruments;
    if(m.shift)o.shift=m.shift;
    if(p.instrumentOffer)o.instrumentOffer=p.instrumentOffer;
    if(m.star&&p.stage<=46)o.star=m.star;
    if(m.aim)o.aim=[...m.aim];
    for(let k of p.aug)if(own(D.effects,k)){
       if(m.augAt[k])(o.augAt??={})[k]=m.augAt[k];
       if(m[k+'#'])(o.progress??={})[k]=m[k+'#'];
       if(m.once[k])(o.once??={})[k]=1
    }
    return o
 }
 function restore(p,o){
    if(!o||!Object.keys(o).length)return;
    const m=p.mem,to={p,q:p.quest,m};
    for(let [id,f] of Object.entries(fields))if(own(o,id))to[f.group][f.internal?f.name:id]=o[id];
    for(let [id,group]of Object.entries(boolMap))if(o[id])to[group][id]=true;
    for(let k of ['planSide','cashAt','bardMode','spot','mix'])if(o[k]!==undefined)p[k]=o[k];
    if(o.planSide||o.cashAt!==undefined)p.manualSide=true;
    for(let k of ['bias','locked'])if(o[k])p[k]=o[k].slice();
    if(p.aug.has('NoScoutNoPivot')&&!o.locked)p.locked=p.line.slice();
    for(let k of strings)if(hero(o[k]))m[k]=o[k];
    for(let k of ['heart','signed','track','pattern','emblem','rep','code','rollMeter','boosters','cook','rock'])if(o[k])m[k]=structuredClone(o[k]);
    if(o.shift)m.shift=o.shift;
    if(o.instruments)m.instruments=o.instrumentMask??((1<<(o.instruments+1))-2);
    if(o.aim)m.aim=new Set(o.aim);
    for(let k of p.aug){
       if(o.augAt?.[k])m.augAt[k]=o.augAt[k];
       if(o.progress?.[k])m[k+'#']=o.progress[k];
       if(o.once?.[k])m.once[k]=1
    }
    // Do not pay a milestone a second time when only cumulative values
    // were entered manually.
    if(o.paidHype===undefined&&o.hype)m.paidHype=D.rewards.hype.filter(([x])=>x<=o.hype).length;
    if(o.paidScore===undefined&&o.score)m.paidScore=D.rewards.score.filter(([x])=>x<=o.score).length;
    if(o.paidCollab===undefined&&o.stacks)m.paidCollab=Math.floor(o.stacks/7)
 }
 return {check,store,restore,fields,choices}
}
if(typeof module!=='undefined'&&module.exports)module.exports=Ledger;
