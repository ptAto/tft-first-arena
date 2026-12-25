'use strict';
// One match per process. Only the host can read the assignment file.
const {Worker,isMainThread,workerData,parentPort}=require('node:worker_threads');
const {randomBytes,randomInt}=require('node:crypto'),fs=require('node:fs');
const D=require('./model'),S=require('./engine')(D),M=require('./tour')(D,S),C=M.coach;
const hex=()=>randomBytes(24).toString('hex');
if(!isMainThread){
 const box=new Int32Array(workerData.box);
 function seat(i){
  let encounter,route;
  function ask(head,legal,p,t=11,extra={}){
   const state={encounter,round:t,route,...extra};
   if(p)Object.assign(state,{hp:p.hp,gold:p.g,level:p.lv,streak:p.streak,free:p.free,own:p.own,line:p.line,items:p.items,parts:p.parts,equipped:p.eq,augments:[...p.aug],unlocked:[...p.unlocked],traits:p.tr,shop:p.shop||[]});
   Atomics.store(box,0,-1);
   parentPort.postMessage({seat:i,head,legal,state});
   if(Atomics.wait(box,0,-1,workerData.timeout)==='timed-out')throw Error('timeout seat '+i);
   const index=Atomics.load(box,0);
   if(index<0||index>=legal.length)throw Error('invalid answer');
   return legal[index]
  }
  const routes=D.comps.map((_,j)=>j);
  return {
   open(enc,links){encounter=enc;return route=ask('open',routes,null,11,{links})},
   swap(p,t,held){return route=ask('swap',routes,p,t,{held})},
   turn(p,t){
    const econ=ask('economy',C.maneuvers.filter((_,j)=>[true,t>=20,true,t>=21,t>=21,t<27&&p.hp>54&&p.streak<=0,true,t<=23,t>=25,t>=21,t>=25,t>=21][j]),p,t);
    const shop=ask('shop',C.market,p,t),board=ask('board',C.lineup,p,t);
    const items=ask('items',C.equipment.filter(k=>k!=='bank'||t<=42&&p.hp>25),p,t);
    const td=p.tr.TrueDamage>=3||p.plan.carry==='Senna'?ask('td',C.sides.filter(k=>k!=='loss'||p.hp>38&&t<52),p,t):'auto';
    return {econ,shop,board,items,td}
   },
   augment(p,t,offers,rate,rank){if(rank)throw Error('no assisted reroll');return ask('aug',offers,p,t)}
  }
 }
 D.sim={rate:4,noAugRoll:true};
 const lobby={bots:Array.from({length:8},(_,i)=>({bot:seat(i)})),symmetry:true};
 M.run(require('./samples')(S)[0],require('./reference').rule,workerData.seed,true,true,false,null,lobby);
 parentPort.postMessage({places:lobby.result})
}else{
 const test=process.argv.includes('--test'),box=new Int32Array(new SharedArrayBuffer(4));
 const tokens=Array.from({length:8},hex),match=hex(),seed=randomInt(1,2147483647);
 let current=null,result=null,worker,n=0;
 const waiting=new Map(),ready=new Set();
 function send(res,data,status=200){
  res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});
  res.end(JSON.stringify(data))
 }
 function flush(){
  for(const [i,res]of waiting)if(result||current?.seat===i){
   waiting.delete(i);send(res,result||current)
  }
 }
 function finish(r){
  if(result)return;
  current=null;result={match,...r};flush();
  console.log(JSON.stringify(result));
  if(!test)fs.writeFileSync(match+'.result.json',JSON.stringify(result),{flag:'wx'})
 }
 function start(){
  worker=new Worker(__filename,{workerData:{box:box.buffer,seed,timeout:test?2000:15000}});
  worker.on('error',e=>finish({aborted:e.message}));
  worker.on('message',msg=>{
   if(msg.places){
    if(new Set(msg.places).size!==8)throw Error('bad placements');
    finish({places:msg.places,decisions:n});
    return
   }
   current={...msg,match,id:hex()};n++;
   if(test){if(!accept(current.seat,current.id,0))throw Error('test');return}
   flush()
  })
 }
 function accept(i,id,index){
  if(!current||current.seat!==i||current.id!==id||!Number.isSafeInteger(index)||index<0||index>=current.legal.length)return false;
  current=null;Atomics.store(box,0,index);Atomics.notify(box,0);return true
 }
 if(test){
  current={id:'test',seat:0,legal:['a']};
  if(accept(1,'test',0)||accept(0,'bad',0)||accept(0,'test',1)||!accept(0,'test',0)||accept(0,'test',0))throw Error('validation');
  start();process.on('exit',()=>{if(!result?.places)process.exitCode=1})
 }else{
  fs.writeFileSync(match+'.seats.json',JSON.stringify(tokens),{mode:0o600,flag:'wx'});
  console.log('Host only: '+match+'.seats.json');
  const server=require('node:http').createServer({requestTimeout:5000,maxHeaderSize:4096},async(req,res)=>{
   const i=tokens.findIndex(t=>req.headers.authorization==='Bearer '+t);
   const deny=()=>send(res,{error:'rejected'},400);
   if(i<0)return deny();
   if(req.url==='/turn'&&req.method==='GET'){
    if(waiting.has(i))return deny();
    ready.add(i);waiting.set(i,res);
    res.on('close',()=>{if(waiting.get(i)===res)waiting.delete(i)});
    if(!worker&&ready.size===8)start();
    flush();return
   }
   if(req.method!=='POST'||req.url!=='/answer'||req.headers['content-type']!=='application/json'||!(Number(req.headers['content-length'])<=128))return deny();
   let body='';
   try{for await(const chunk of req){body+=chunk;if(body.length>128)return deny()}}catch{return}
   const m=/^\{"id":"([0-9a-f]{48})","index":(0|[1-9][0-9]?)\}$/.exec(body);
   if(!m||!accept(i,m[1],Number(m[2])))return deny();
   send(res,{ok:true})
  });
  server.maxConnections=48;
  server.listen(Number(process.env.PORT||8787),'127.0.0.1',()=>{
   if(process.send&&process.argv.includes('--local-test'))process.send({match,port:server.address().port})
  })
 }
}
