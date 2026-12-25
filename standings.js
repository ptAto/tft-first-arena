'use strict';
// Host only. Use the trusted referee output directory; never accept player results.
const fs=require('node:fs'),assert=require('node:assert/strict');
const rows=new Map(),seen=new Set();
const games=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
for(const {match,users} of games){
 assert.match(match,/^[0-9a-f]{48}$/);assert.ok(!seen.has(match));seen.add(match);
 assert.equal(users.length,8);assert.equal(new Set(users.map(x=>x.toLowerCase())).size,8);
 const result=JSON.parse(fs.readFileSync(match+'.result.json','utf8'));
 assert.equal(result.match,match);assert.deepEqual([...result.places].sort(),[1,2,3,4,5,6,7,8]);
 users.forEach((user,i)=>{
  assert.match(user,/^[a-z0-9-]{1,39}$/i);
  const key=user.toLowerCase(),r=rows.get(key)||{user,wins:0,n:0};
  r.n++;r.wins+=Number(result.places[i]===1);rows.set(key,r)
 })
}
fs.writeFileSync('docs/ranking.json',JSON.stringify([...rows.values()],null,2))
