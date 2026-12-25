'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const D=require('./model'),S=require('./engine')(D),M=require('./tour')(D,S),root=require('./samples')(S)[0];
const template=M.coach.init(),board=require('./docs/ranking.json');
function parse(text){
 assert.ok(text.length<=65000);
 const input=JSON.parse(text),model=M.coach.init();
 assert.equal(input.version,model.version);
 for(const [key,row]of Object.entries(model.w)){
  const v=input.w[key];
  assert.ok(Array.isArray(v)&&v.length===row.length&&v.every(x=>Number.isFinite(x)&&Math.abs(x)<=10));
  model.w[key]=v
 }
 return model
}
function play(model,n){
 D.trained=model;
 let wins=0;
 for(let i=0;i<n;i++){
  let z=M.run(root,{...require('./reference').rule,rl:true},710000000+i,true,true);
  wins+=Number(z.place===1)
 }
 return wins
}
if(process.argv[2]==='test'){
 assert.throws(()=>parse('{}'));assert.throws(()=>parse('{"w":[]}'));
 console.log('Smoke',play(parse(JSON.stringify(template)),1));process.exit()
}
const e=JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH));
if(e.issue.pull_request||e.issue.user.type!=='User')process.exit();
const user=e.issue.user.login;
assert.ok(/^[a-zA-Z0-9-]{1,39}$/.test(user));
const model=parse(e.issue.body.trim()),hash=crypto.createHash('sha256').update(JSON.stringify(model.w)).digest('hex');
const old=board.find(r=>r.user===user);
if(old&&old.issue>=e.issue.number)process.exit();
const n=32,wins=play(model,n);
const rows=board.filter(r=>r.user!==user);
rows.push({user,issue:e.issue.number,wins,n,hash});
rows.sort((a,b)=>b.wins-a.wins||a.issue-b.issue);
fs.writeFileSync('docs/ranking.json',JSON.stringify(rows,null,2)+'\n');
console.log(user,wins,n)
