'use strict';
// Edit only your own local player. No policy leaves this machine.
function choose({head,state,legal}){
 if(head==='economy'&&state.hp<=28&&legal.includes('max'))return legal.indexOf('max');
 if(head==='open')return legal.indexOf(5);
 return 0
}
async function run(){
 const host=new URL(process.env.ARENA||'http://127.0.0.1:8787');
 if(host.protocol!=='https:'&&host.hostname!=='127.0.0.1')throw Error('HTTPS required');
 if(!/^[0-9a-f]{48}$/.test(process.env.SEAT||''))throw Error('Set SEAT privately');
 const headers={Authorization:'Bearer '+process.env.SEAT};
 async function call(path,opts={}){
  const r=await fetch(new URL(path,host),{redirect:'error',...opts,headers:{...headers,...opts.headers}});
  if(!r.ok)throw Error('Rejected '+r.status);
  return r.json()
 }
 while(true){
  const turn=await call('/turn');
  if(turn.aborted)throw Error('Match aborted')
  if(turn.places){console.log(turn);if(process.send&&process.argv.includes('--local-test'))process.send(turn);break}
  const index=await choose(turn);
  if(!Number.isInteger(index)||index<0||index>=turn.legal.length)throw Error('Invalid choice');
  await call('/answer',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:turn.id,index})})
 }
}
run().catch(e=>{console.error(e.message);process.exitCode=1})
