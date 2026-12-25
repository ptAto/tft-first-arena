'use strict';
// Trusted host. No participant code runs inside this process.
const {Worker}=require('node:worker_threads'),fs=require('node:fs'),http=require('node:http');
const {randomBytes,randomInt,createHash}=require('node:crypto');
const token=()=>randomBytes(24).toString('hex');
const digest=t=>createHash('sha256').update(t).digest('hex');
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const save=(file,v)=>{fs.writeFileSync(file+'.tmp',JSON.stringify(v),{mode:0o600,flush:true});fs.renameSync(file+'.tmp',file)};
function init(names){
 if(fs.existsSync('players.private.json'))throw Error('Roster already exists');
 if(names.length<8||names.some(n=>!/^[a-z0-9-]{1,39}$/i.test(n))||new Set(names.map(n=>n.toLowerCase())).size!==names.length)throw Error('Provide at least 8 unique player names');
 fs.writeFileSync('players.private.json',JSON.stringify(names.map(user=>({user,key:token()})),null,2),{flag:'wx',mode:0o600})
}
function league({tls,tables=2,timeout=15000,grace=30000,ttl=60000}={}){
 if(!Number.isInteger(tables)||tables<1||tables>128)throw Error('Invalid table count');
 const accounts=new Map(read('players.private.json').map(({key,user})=>[digest(key),{user,last:0}]));
 const queue=new Set(),active=new Set();
 let history=fs.existsSync('results.private.json')?read('results.private.json'):[];
 const latest=new Map();
 for(const r of history)r.users.forEach(u=>latest.set(u,r));
 function board(){
  const rows=new Map();
  for(const g of history)g.users.forEach((user,i)=>{
   const r=rows.get(user)||{user,n:0,wins:0,drops:0};
   r.n++;r.wins+=Number(g.places[i]===1);r.drops+=Number(g.forfeit.includes(i));rows.set(user,r)
  });
  const ordered=[...rows.values()].sort((a,b)=>Number(b.n>=8)-Number(a.n>=8)||b.wins/b.n-a.wins/a.n||a.user.localeCompare(b.user));
  let rank=0;
  return ordered.map((r,i)=>{if(!i||ordered[i-1].wins*r.n!==r.wins*ordered[i-1].n)rank=i+1;return {...r,rank:r.n>=8?rank:null}})
 }
 function send(res,v,code=200){
  res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'",...(tls?{'Strict-Transport-Security':'max-age=86400'}:{})});res.end(JSON.stringify(v))
 }
 function flush(p){
  if(!p.pending)return;
  let v=p.game?.turn;
  if(p.game&&v?.seat!==p.seat&&!p.game.out.has(p.seat))return;
  const res=p.pending;p.pending=null;
  send(res,p.game?(p.game.out.has(p.seat)?{status:'forfeit'}:v):latest.get(p.user)||{status:'idle'})
 }
 function match(){
  for(const p of queue)if(Date.now()-p.last>ttl)queue.delete(p);
  while(queue.size>=8&&active.size<tables){
   const seats=[...queue].slice(0,8);
   for(let i=7;i>0;i--){let j=randomInt(i+1);[seats[i],seats[j]]=[seats[j],seats[i]]}
   const box=new Int32Array(new SharedArrayBuffer(4)),id=token();
   const worker=new Worker(require.resolve('./referee'),{workerData:{box:box.buffer,timeout:timeout+grace+10000,seed:randomInt(1,2147483647)}});
   const g={id,worker,box,out:new Set(),turn:null,count:0};
   active.add(g);
   seats.forEach((p,i)=>{queue.delete(p);p.game=g;p.seat=i;p.ack=null});
   function finish(places){
    if(!active.delete(g))return;
    clearTimeout(g.timer);clearTimeout(g.limit);worker.terminate();
    const users=seats.map(p=>p.user);
    let result={match:id,users,aborted:'referee error'};
    if(places&&[...places].sort().join()==='1,2,3,4,5,6,7,8'){
     const order=places.map((_,i)=>i).filter(i=>!g.out.has(i)).sort((a,b)=>places[a]-places[b]);
     order.push(...[...g.out].reverse());
     result={match:id,users,places:places.map((_,i)=>order.indexOf(i)+1),forfeit:[...g.out],decisions:g.count,finished:Date.now()};
     try{save('results.private.json',[...history,result]);history.push(result)}
     catch{result={match:id,users,aborted:'storage error'}}
    }
    seats.forEach(p=>{p.game=null;latest.set(p.user,result);flush(p)});
    setImmediate(match)
   }
   g.limit=setTimeout(()=>finish(),3600000);
   worker.on('error',()=>finish());worker.on('exit',()=>finish());
   worker.on('message',m=>{
    if(!active.has(g))return;
    if(m.places)return finish(m.places);
    if(g.out.has(m.seat))return advance(g,0);
    g.turn={...m,match:id,id:token(),deadline:Date.now()+timeout+grace};g.count++;
    g.timer=setTimeout(()=>expire(g),timeout+grace);
    flush(seats[m.seat])
   });
   function expire(room){
    const i=room.turn.seat;room.out.add(i);flush(seats[i]);
    if(room.out.size===8)return finish();
    advance(room,0)
   }
   g.expire=expire
  }
 }
 function advance(g,n){clearTimeout(g.timer);g.turn=null;Atomics.store(g.box,0,n);Atomics.notify(g.box,0)}
 const buckets=new Map();
 function allow(ip){
  const second=Math.floor(Date.now()/1000);
  let b=buckets.get(ip);
  if(!b&&buckets.size>=4096)return false;
  if(b?.second!==second)buckets.set(ip,b={second,hits:0});
  return ++b.hits<=30
 }
 const server=(tls?require('node:https'):http).createServer({...tls,minVersion:'TLSv1.2',handshakeTimeout:5000,maxHeaderSize:4096,headersTimeout:5000,requestTimeout:5000,connectionsCheckingInterval:1000},async(req,res)=>{
  const reply=(v,n)=>send(res,v,n),reject=(n=400)=>reply({error:'rejected'},n);
  const ip=req.socket.remoteAddress;
  if(req.headers['transfer-encoding']||Number(req.headers['content-length']||0)>(req.url==='/answer'?128:0)){
   res.setHeader('Connection','close');return reject(413)
  }
  if(req.method==='GET'&&req.url==='/ranking')return allow(ip)?reply(board()):reject(429);
  if(req.headersDistinct.authorization?.length>1)return reject();
  const auth=req.headers.authorization;
  const p=auth?.startsWith('Bearer ')?accounts.get(digest(auth.slice(7))):null;
  if(!p)return reject(allow(ip)?401:429);
  const now=Date.now();
  if(!p.window||now-p.window>=1000){p.window=now;p.hits=0}
  if(++p.hits>200)return reject(429);
  const op=req.method+' '+req.url;
  if(op==='POST /join'){
   if(!p.game&&!queue.has(p)&&queue.size>=Math.max(64,tables*16))return reject(503);
   if(!p.game){p.last=now;queue.add(p);match()}
  }else if(op==='POST /leave'){
   if(p.game)return reject(409);
   queue.delete(p);return reply({status:'idle'})
  }else if(op==='GET /turn'){
   if(queue.has(p)){p.last=now;return reply({status:'queued'})}
   if(p.pending)send(p.pending,{status:'replaced'},409);
   p.pending=res;res.on('close',()=>{if(p.pending===res)p.pending=null});
   flush(p);return
  }else if(op==='POST /answer'){
   if(req.headers['content-type']!=='application/json'||!(Number(req.headers['content-length'])<=128))return reject();
   let body='';
   try{for await(const chunk of req){body+=chunk;if(body.length>128)return reject()}}catch{return}
   if(p.ack===body)return reply({ok:true});
   const m=/^\{"id":"([0-9a-f]{48})","index":(0|[1-9][0-9]?)\}$/.exec(body);
   const g=p.game,v=g?.turn;
   if(!m||!v||v.seat!==p.seat||v.id!==m[1]||+m[2]>=v.legal.length)return reject(409);
   if(Date.now()>=v.deadline){g.expire(g);return reject(409)}
   p.ack=body;advance(g,+m[2]);return reply({ok:true})
  }else if(op!=='GET /status')return reject(404);
  if(queue.has(p))p.last=now;
  reply(p.game?{status:p.game.out.has(p.seat)?'forfeit':'playing',match:p.game.id,seat:p.seat}:queue.has(p)?{status:'queued',position:[...queue].indexOf(p)+1}:{status:'idle',last:latest.get(p.user)})
 });
 const sweep=setInterval(()=>{for(const [ip,b] of buckets)if(b.second<Math.floor(Date.now()/1000))buckets.delete(ip);match()},1000);sweep.unref();
 server.maxConnections=Math.max(256,tables*24+128);
 server.maxRequestsPerSocket=2000;
 server.once('close',()=>{clearInterval(sweep);for(const g of active)g.worker.terminate()});
 return server
}
module.exports={league,init};
if(require.main===module){
 if(process.argv[2]==='init')init(process.argv.slice(3));
 else if(process.argv[2]==='https'){
  const tls={key:fs.readFileSync(process.env.TLS_KEY),cert:fs.readFileSync(process.env.TLS_CERT)};
  league({tls,tables:Number(process.env.TABLES||2)}).listen(Number(process.env.PORT||8443),'0.0.0.0')
 }else if(process.argv[2])throw Error('Unknown mode');
 else league().listen(8787,'127.0.0.1',()=>console.log('Ready 127.0.0.1:8787'))
}
