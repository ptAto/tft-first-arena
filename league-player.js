'use strict';
// Copy this file into local/ and change only choose().
function choose({head,legal,state}){
 if(head==='economy'&&state.hp<30&&legal.includes('max'))return legal.indexOf('max');
 return 0
}
const wait=n=>new Promise(resolve=>setTimeout(resolve,n));
async function main(){
 const host=new URL(process.env.ARENA||'http://127.0.0.1:8787');
 if(host.protocol!=='https:'&&host.hostname!=='127.0.0.1')throw Error('HTTPS required');
 if(!/^[0-9a-f]{48}$/.test(process.env.SEAT||''))throw Error('Set SEAT privately');
 const headers={Authorization:'Bearer '+process.env.SEAT,'Content-Type':'application/json'};
 async function call(path,answer){
  for(let i=0;;i++){
   try{
    const r=await fetch(new URL('/'+path,host),{headers,method:['join','answer'].includes(path)?'POST':'GET',body:answer,redirect:'error',signal:AbortSignal.timeout(path==='turn'?45000:5000)});
    if(r.ok)return r.json();
    if(r.status===409&&path==='answer')return;
    if(r.status<500&&r.status!==429)throw Object.assign(Error('Rejected '+r.status),{fatal:true})
   }catch(e){if(e.fatal||i>=7)throw e}
   await wait(Math.min(4000,250*2**i))
  }
 }
 const status=await call('status');
 if(process.argv.includes('--status'))return console.log(status);
 if(status.status==='idle'&&!process.argv.includes('--join'))return console.log(status);
 if(status.status==='idle')await call('join');
 while(true){
  const v=await call('turn');
  if(v.status==='queued'){await wait(2000);continue}
  if(!v.id)return console.log(v);
  const index=await choose(v);
  if(!Number.isInteger(index)||index<0||index>=v.legal.length)throw Error('Invalid choice');
  await call('answer',JSON.stringify({id:v.id,index}))
 }
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
