'use strict';
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {fork}=require('node:child_process');
const {once}=require('node:events');
const assert=require('node:assert/strict');

async function setup(){
 assert.ok(Number(process.versions.node.split('.')[0])>=22,'Use Node.js 22 or newer');
 const file=name=>path.join(__dirname,name);
 const mine=file('local/player.js');
 fs.mkdirSync(file('local'),{recursive:true,mode:0o700});
 try{
  fs.copyFileSync(file('player.js'),mine,fs.constants.COPYFILE_EXCL);
  console.log('Created',mine);
 }catch(err){
  if(err.code!=='EEXIST')throw err;
  assert.ok(fs.lstatSync(mine).isFile(),'Expected a regular local/player.js');
  console.log('Preserved',mine);
 }
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'first08-'));
 const children=[];
 const env={...process.env};
 for(const k of Object.keys(env))if(/^(SEAT|ARENA|PORT)$/i.test(k))delete env[k];
 let fail;
 const failed=new Promise((_,reject)=>{fail=reject});
 const timer=setTimeout(()=>fail(Error('Local match exceeded 90 seconds')),90000);
 function launch(script,cwd,extra){
  const proc=fork(script,['--local-test'],{cwd,env:{...env,...extra},execArgv:[],silent:true});
  children.push(proc);
  proc.stdout.resume();
  proc.stderr.resume();
  proc.on('error',fail);
  proc.once('exit',code=>{if(code!==0||extra.PORT)fail(Error(path.basename(script)+' stopped unexpectedly ('+code+')'))});
  return proc
 }
 try{
  const host=launch(file('referee.js'),tmp,{PORT:'0'});
  const [{match,port}]=await Promise.race([once(host,'message'),failed]);
  assert.match(match,/^[a-f0-9]{48}$/);
  const read=suffix=>JSON.parse(fs.readFileSync(path.join(tmp,match+suffix),'utf8'));
  const tokens=read('.seats.json');
  assert.equal(tokens.length,8);
  assert.equal(new Set(tokens).size,8);
  const clients=tokens.map(async(SEAT,i)=>{
   const proc=launch(i?file('player.js'):mine,__dirname,{ARENA:'http://127.0.0.1:'+port,SEAT});
   let received;
   proc.on('message',r=>{received=r});
   await once(proc,'exit');
   assert.ok(received?.places,'Seat '+i+' did not report results. Keep the sample IPC callback.');
   return received
  });
  const results=await Promise.race([Promise.all(clients),failed]);
  const final=read('.result.json');
  for(const r of results)assert.deepEqual(r,final);
  assert.equal(final.match,match);
  assert.deepEqual([...final.places].sort(),[1,2,3,4,5,6,7,8]);
  assert.ok(final.decisions>0);
  console.log('PASS | Node '+process.version+' | 8 seats | '+final.decisions+' decisions | places '+final.places.join(', '));
  console.log('Edit local/player.js and rerun node setup.js');
 }finally{
  clearTimeout(timer);
  await Promise.all(children.map(async c=>{
   if(c.pid&&c.exitCode===null&&c.signalCode===null){
    const stopped=once(c,'exit').catch(()=>{});
    c.kill();await stopped
   }
  }));
  for(const name of fs.readdirSync(tmp)){
   if(/^[a-f0-9]{48}\.(seats|result)\.json$/.test(name))fs.unlinkSync(path.join(tmp,name))
  }
  fs.rmdirSync(tmp)
 }
}
setup().catch(e=>{console.error('Setup failed:',e.message);process.exitCode=1});
