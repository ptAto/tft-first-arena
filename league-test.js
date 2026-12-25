'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {league,init}=require('./league-server'),{once}=require('node:events');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'league-')),original=process.cwd();
process.chdir(dir);
const names=Array.from({length:16},(_,j)=>'test'+j);
init(names);
const accounts=JSON.parse(fs.readFileSync('players.private.json'));
let server,base;
async function start(){
 server=league({timeout:300,grace:1200,ttl:10000});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 base='http://127.0.0.1:'+server.address().port
}
async function call(i,url,body,expected=200){
 const r=await fetch(base+'/'+url,{headers:{Authorization:'Bearer '+accounts[i]?.key,'Content-Type':'application/json'},method:['join','answer','leave'].includes(url)?'POST':'GET',body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(12000)});
 assert.equal(r.status,expected,url+' '+i);return r.json()
}
const wait=n=>new Promise(resolve=>setTimeout(resolve,n));
async function client(i,drop=false){
 let first=true;
 while(true){
  const v=await call(i,'turn');
  if(v.places||v.status==='forfeit')return v;
  assert.ok(v.id&&v.legal.length);
  let body={id:v.id,index:0};
  if(first&&drop){await wait(1800);assert.equal((await call(i,'turn')).status,'forfeit');return}
  if(first){
   await call(i,'answer',{...body,index:99},409);
   await call((i+1)%16,'answer',body,409);
   if(i===0)await wait(400);
   assert.deepEqual(await call(i,'turn'),v);
  }
  await call(i,'answer',body);
  if(first)await call(i,'answer',body);
  first=false
 }
}
async function run(){
 await start();
 await call(17,'join',null,401);await call(0,'join');assert.equal((await call(0,'join')).position,1);await call(0,'leave');
 const all=ns=>Promise.all(ns.map((_,j)=>call(j,'join')));
 await all(names);
 const rows=await Promise.all(names.map((_,i)=>client(i)));
 assert.equal(new Set(rows.map(r=>r.match)).size,2);
 for(const v of rows)assert.equal([...v.places].sort().join(),'1,2,3,4,5,6,7,8');
 console.log('PASS two tables',rows[0].decisions,rows[8].decisions,'reconnect replay wrong-seat');
 await all(names.slice(0,8));
 const second=await Promise.all(names.slice(0,8).map((_,i)=>client(i,i===0)));
 assert.equal(second[1].places[second[1].users.indexOf(names[0])],8);
 let board=await call(0,'ranking');
 assert.equal(board.reduce((n,v)=>n+v.wins,0),3);
 assert.equal(board.find(v=>v.user===names[0]).drops,1);
 server.close();server.closeAllConnections();await start();assert.deepEqual(await call(0,'ranking'),board);
 assert.throws(()=>league({tables:129}));
 await call(0,'answer','x'.repeat(129),413);
 const burst=await Promise.all(Array.from({length:65},()=>fetch(base+'/status').then(async r=>{await r.text();return r.status})));
 assert(burst.includes(429)&&burst.every(n=>[401,429].includes(n)));
 await call(0,'status');
 console.log('PASS request limits and authenticated access');
 console.log('PASS forfeit and restart',board.length,'players')
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{
 server?.close();server?.closeAllConnections();process.chdir(original);
 for(const f of ['players.private.json','results.private.json'])fs.rmSync(path.join(dir,f),{force:true});
 fs.rmdirSync(dir)
})
