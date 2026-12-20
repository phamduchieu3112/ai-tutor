const test=require('node:test'), assert=require('node:assert/strict')
const {start}=require('../scripts/isolated')
test('dist, API, restart',async t=>{
  let s=await start()
  t.after(()=>s.stop())
  for(const [name,hash] of Object.entries(require('../dist/build.json'))){
    const r=await fetch(s.url+'/'+name+'?v=1')
    assert.equal(require('node:crypto').createHash('sha256').update(Buffer.from(await r.arrayBuffer())).digest('hex'),hash)
  }
  for(const name of ['scripts/isolated.js','lib/storage.js','missing.js'])assert.equal((await fetch(s.url+'/'+name)).status,404)
  assert.match((await fetch(s.url+'/practice/session')).headers.get('content-type'),/html/)
  const deck=require('./legacy.json').exam_sets[0]
  const r=await fetch(s.url+'/api/shares',{method:'POST',body:JSON.stringify({deck,code:'AIT-9999'})})
  assert.equal(r.status,201)
  await s.stop()
  s=await start(s.dir)
  assert.deepEqual((await (await fetch(s.url+'/api/shares/AIT-9999')).json()).share.deck.questions,deck.questions)
})
