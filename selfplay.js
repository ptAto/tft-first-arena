'use strict';
// Real trajectories within the offline simulator. No terminal labels are
// inferred from historical final-board rankings or from the one-turn solver.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {isMainThread,parentPort,Worker}=require('node:worker_threads');
const D=require('./model.json');
const S=require('./engine')(D),M=require('./tour')(D,S),C=M.coach,ref=require('./reference.json'),book=require('./samples')(S);
const round=(v,n=4)=>Math.round(v*10**n)/10**n;
const hash=(a,b=65537)=>Math.imul(a+1,b)^0x391aae7;
function simulate(id,current,archive,params,out){
 const {temp,entropy,origin,verify,rate=4}=params;
 // Nonoverlapping seed ranges distinguish training/validation/final test.
 const seed=origin+id,gen=C.random(hash(seed,119963)),bots=new Array(8).fill(null),actors=[];
 const seats=Array.from({length:8},(_,i)=>i);
 for(let i=7;i>0;i--){const j=Math.floor(gen()*(i+1));[seats[i],seats[j]]=[seats[j],seats[i]]}
 const mix=id%4,num=[8,6,4,2][mix];
 for(let i=0;i<num;i++){
   let j=seats[i],b=C.bot(current,{seed:hash(seed,281117)^Math.imul(j+1,0x16398337),train:true,temp});
   actors.push(j);bots[j]={bot:b}
 }
 if(mix===1&&archive)for(let i=6;i<8;i++)bots[seats[i]]={bot:C.bot(archive,{seed:hash(seed,49669)^i,sample:i===7,temp:.55})};
 if(mix===2||mix===1&&!archive){
   bots[seats[6]]={reference:ref.rule};bots[seats[7]]={reference:ref.rule}
 }
 const stress={bots,symmetry:true};
 D.sim={rate};const result=M.run(book[0],ref.v1,seed,true,verify,false,null,stress);
 const ranks=stress.result;
 if(!ranks||new Set(ranks).size!==8||!ranks.includes(1)||result.reward!==Number(ranks[0]===1))throw Error('Invalid finish '+seed);
 for(let j of actors){
   const bot=bots[j].bot;bot.learn(ranks[j],out,entropy);
   const i=bot.hist[0].index;out.routes[i][0]++;if(ranks[j]===1)out.routes[i][1]++;
   if(mix===0&&ranks[j]===1)out.sym[j]++;
   out.mix[mix][0]++;if(ranks[j]===1)out.mix[mix][1]++
 }
}
function batch(x){
 let out=Object.assign(C.sums(),{routes:D.comps.map(()=>[0,0]),mix:[[0,0],[0,0],[0,0],[0,0]],sym:new Array(8).fill(0)});
 for(let i=x.start;i<x.end;i++)try{simulate(i,x.model,x.archive,x.params,out)}
 catch(e){e.message+=' at training game '+(x.params.origin+i);throw e}
 return out
}
function merge(a,b){
 for(let k of ['seats','wins','steps','loss'])a[k]+=b[k];
 for(let k in a.w){for(let i=0;i<a.w[k].length;i++)a.w[k][i]+=b.w[k][i];a.entropy[k]+=b.entropy[k];a.count[k]+=b.count[k]}
 for(let i=0;i<a.v.length;i++)a.v[i]+=b.v[i];
 for(let k of ['mix','routes'])for(let i=0;i<a[k].length;i++)for(let j=0;j<2;j++)a[k][i][j]+=b[k][i][j];
 for(let j=0;j<8;j++)a.sym[j]+=b.sym[j];
 return a
}
function step(current,first,second,sum,lr,options={}){
 const n=++current.round,beta1=.88,beta2=.9875,eps=1e-5;
 function adam(q,m,v,g,r,denom,bound,decay){
   for(let j=0;j<q.length;j++){
     let z=g[j]/Math.max(denom,1);
     m[j]=beta1*m[j]+(1-beta1)*z;v[j]=beta2*v[j]+(1-beta2)*z*z;
     let next=q[j]*(1-r*decay)+r*(m[j]/(1-beta1**n))/(Math.sqrt(v[j]/(1-beta2**n))+eps);
     if(!Number.isFinite(next))throw Error('nonfinite parameter '+n+' '+j);
     q[j]=Math.max(-bound,Math.min(bound,next))
   }
 }
 for(let k in current.w){
   let mult=({open:1.8,swap:.93,aug:1.5,items:.76,shop:.71,economy:.88,board:.70,td:.74})[k];
   adam(current.w[k],first.w[k],second.w[k],sum.w[k],lr*mult,sum.count[k],k==='open'||k==='aug'?4.6:2.5,.022)
 }
 adam(current.v,first.v,second.v,sum.v,lr*1.1,sum.steps,4,.014)
}
function pool(count){
 const workers=Array.from({length:count},()=>new Worker(__filename));
 function send(x,i){
   let worker=workers[i];
   return new Promise((ok,fail)=>{
     function done(m){worker.off('error',bad);ok(m)}
     function bad(e){worker.off('message',done);fail(e)}
     worker.once('message',done);worker.once('error',bad);worker.postMessage(x)
   })
 }
 return {run:jobs=>Promise.all(jobs.map(send)),close:()=>Promise.all(workers.map(w=>w.terminate()))}
}
function save(f,o){let h=f+'.tmp';fs.writeFileSync(h,JSON.stringify(o));fs.renameSync(h,f)}
async function run(config){
 const {epochs=320,episodes=256,workers=6,rate=4,origin=110000000,root='league',interval=16,lr=.043}=config;
 assert.ok(Number.isInteger(workers)&&workers>=1&&workers<=12&&epochs>0&&episodes>=workers);
 fs.mkdirSync(root,{recursive:true});
 let stateFile=path.join(root,'resume.json'),trainer={model:C.init(),first:C.init(),second:C.init(),past:[],history:[],epochs,episodes,rate,origin,lr};
 if(fs.existsSync(stateFile)){
   trainer=JSON.parse(fs.readFileSync(stateFile,'utf8'));
   for(let k of ['origin','lr','rate','episodes','epochs'])assert.equal(trainer[k],({origin,lr,rate,episodes,epochs})[k],'Cannot resume after config change: '+k)
 }
 const {model,first,second,past,history}=trainer,ps=pool(workers),begin=Date.now(),start=model.round;
 if(!start)save(path.join(root,'policy-000.json'),model);
 console.log('Training 8-seat first-only actor critic',JSON.stringify(config),'start',start);
 try{
   for(let i=start;i<epochs;i++){
     const time=i/Math.max(1,epochs-1),eta=lr*(.2+.8*Math.cos(.5*Math.PI*time)**2);
     const params={temp:1.13-.44*time,entropy:.005*(1-.75*time),origin,verify:i===0||i%32===0,rate};
     const archive=past.length?past[(i*13+11)%past.length]:null;
     const jobs=Array.from({length:workers},(_,j)=>({model,archive,params,start:i*episodes+Math.floor(j*episodes/workers),end:i*episodes+Math.floor((j+1)*episodes/workers)}));
     const sum=(await ps.run(jobs)).reduce(merge);
     step(model,first,second,sum,eta);
     const pop=Object.fromEntries(Object.keys(D.encounters).map(k=>[k,C.bot(model).open(k)]));
     let rec={round:i+1,seats:sum.seats,wins:sum.wins,mix:sum.mix,sym:sum.sym,steps:sum.steps,lr:round(eta),temp:round(params.temp),loss:round(sum.loss/sum.steps,6),
       visits:sum.count,entropy:Object.fromEntries(Object.keys(sum.entropy).map(k=>[k,round(sum.entropy[k]/Math.max(1,sum.count[k]))])),
       routes:sum.routes,open:pop};
     history.push(rec);
     if((i+1)%interval===0||i+1===epochs){
       past.push(structuredClone(model));if(past.length>7)past.shift();
       save(path.join(root,'policy-'+String(i+1).padStart(3,'0')+'.json'),model)
     }
     if((i+1)%4===0||i+1===epochs||i===start){
       save(stateFile,trainer);save(path.join(root,'history.json'),history);
       let choices={};for(let j of Object.values(pop))choices[j]=(choices[j]||0)+1;
       console.log(new Date().toISOString(),i+1+'/'+epochs,'games',(i+1)*episodes,'games/s',round(1000*(i+1-start)*episodes/(Date.now()-begin),2),
         'entropy',rec.entropy.open,rec.entropy.economy,'openings',JSON.stringify(choices),'mixed',rec.mix[3][1]+'/'+rec.mix[3][0])
     }
   }
 }finally{await ps.close()}
 return trainer
}
if(!isMainThread)parentPort.on('message',x=>parentPort.postMessage(batch(x)));
else if(require.main===module){
 const [epochs=320,episodes=256,workers=6,root='league',origin=110000000,rate=4,lr=.043,interval=16]=process.argv.slice(2);
 run({epochs:+epochs,episodes:+episodes,workers:+workers,root,origin:+origin,rate:+rate,lr:+lr,interval:+interval}).catch(e=>{console.error(e);process.exitCode=1})
}
module.exports={simulate,batch,merge,step,run};
