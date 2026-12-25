'use strict';
// Self-contained HTTPS benchmark. No external targets.
const fs=require('node:fs'),https=require('node:https'),os=require('node:os');
const {league,init}=require('./league-server'),assert=require('node:assert/strict');
const tls={cert:fs.readFileSync(process.env.TLS_CERT),key:fs.readFileSync(process.env.TLS_KEY)};
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function run(n){
 const cwd=process.cwd(),tmp=fs.mkdtempSync(os.tmpdir()+'/arena-');
 process.chdir(tmp);
 init(Array.from({length:n},(_,i)=>'seat-'+i));
 const keys=JSON.parse(fs.readFileSync('players.private.json'));
 const server=league({tls,tables:n/8}),agent=new https.Agent({keepAlive:true,ca:tls.cert});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const lat=[],games=new Set();
 let peak=0;
 const monitor=setInterval(()=>peak=Math.max(peak,process.memoryUsage.rss()),100);
 function call({key},path,body,expected=200){
  return new Promise((resolve,reject)=>{
   const start=performance.now();
   const req=https.request({agent,host:'127.0.0.1',port:server.address().port,path:'/'+path,
    method:body||path==='join'?'POST':'GET',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'}},res=>{
    let data='';res.on('data',c=>data+=c);res.on('error',reject);
    res.on('end',()=>{
     if(res.statusCode!==expected)return reject(Error(path+' '+res.statusCode));
     if(path==='answer')lat.push(performance.now()-start);
     resolve(JSON.parse(data))
    })
   });
   req.setTimeout(60000,()=>req.destroy(Error('timeout')));req.on('error',reject);req.end(body)
  })
 }
 try{
  await call({},'status',null,401);
  await call(keys[0],'answer','x'.repeat(129),413);
  for(let i=0;i<n;i+=64)await Promise.all(keys.slice(i,i+64).map(k=>call(k,'join')));
  const states=await Promise.all(keys.map(k=>call(k,'status')));
  assert(states.every(x=>x.status==='playing'));assert.equal(new Set(states.map(x=>x.match)).size,n/8);
  const start=Date.now();
  await Promise.all(keys.map(async k=>{
   for(let i=0;i<200;i++){
    const t=await call(k,'turn');
    if(t.places){
     assert.equal([...t.places].sort().join(),'1,2,3,4,5,6,7,8');
     assert.equal(t.forfeit.length,0);games.add(t.match);return
    }
    assert(t.legal?.length);
    await delay(20);
    assert((await call(k,'answer',JSON.stringify({id:t.id,index:0}))).ok)
   }
   throw Error('turn limit')
  }));
  assert.equal(games.size,n/8);
  assert.equal((await call({},'ranking')).length,n);
  lat.sort((a,b)=>a-b);
  const q=p=>+lat[Math.floor(lat.length*p)].toFixed(2);
  const row={players:n,games:games.size,answers:lat.length,ms:Date.now()-start,p95:q(.95),p99:q(.99),rssMiB:Math.ceil(peak/1048576)};
  console.log(JSON.stringify(row));return row
 }finally{
  clearInterval(monitor);agent.destroy();server.close();server.closeAllConnections();
  process.chdir(cwd);fs.rmSync(tmp,{recursive:true,force:true})
 }
}
(async()=>{
 for(const n of [8,64,128,256,512,768,1024]){
  const r=await run(n);
  if(r.p95>500||r.rssMiB*1.6>os.totalmem()/1048576||os.freemem()<1024**3)break;
  await delay(1000)
 }
})().catch(e=>{console.error(e);process.exit(1)})
