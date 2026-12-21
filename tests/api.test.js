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

test('HTTP /api/ai/proxy • phân biệt 400 client, 503 server, không gọi upstream lỗi',async t=>{
  const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http')
  const store=require('../lib/prompt-store'),auth=require('../lib/auth'),aiProxy=require('../lib/ai-proxy')
  const required=['converter.chunk_user','converter.ocr_fallback','converter.explain','converter.solve_missing','converter.double_check','converter.schema_hint','vocab.grade_semantic','vocab.enrich','converter_html.ocr_and_solve','proxy.security_guard']
  const buildPack=(brokenTemplate=false)=>{
    const tasks={}
    for(const id of required){
      let template=id==='proxy.security_guard'?JSON.stringify({injectionGuard:'GUARD',schemaHint:{base:'BASE'}}):id==='converter.chunk_user'?(brokenTemplate?'{{typoServer}}':'{{text}}'):id==='converter.ocr_fallback'?JSON.stringify({header:'H',guides:{auto:'A'},prefixKeep:'K',prefixDrop:'D',rule2:'2',rule3:'3',rule4:'4',unstructuredUserPrefix:'U',visionRetrySuffix:'R',visionPipelineSuffix:'P'}):id==='vocab.grade_semantic'||id==='vocab.enrich'?JSON.stringify({system:'S',userTemplate:'{{word}}'}):'T-'+id
      tasks[id]={template,sha256:store.sha256Hex(template),clientAllowed:id!=='proxy.security_guard',variables:id==='converter.chunk_user'?['text']:[]}
    }
    const p={packVersion:'v1',tasks};p.packSha256=store.computeCanonicalPackSha256(p);return p
  }
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'proxy-v4-'))
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}))
  const goodFile=path.join(tmp,'good.json'),badFile=path.join(tmp,'bad.json')
  fs.writeFileSync(goodFile,JSON.stringify(buildPack(false)))
  fs.writeFileSync(badFile,JSON.stringify(buildPack(true)))
  const origEnv={...process.env}
  const origFetch=global.fetch
  const realFetch=global.fetch
  t.after(()=>{
    global.fetch=origFetch
    for(const k of ['NODE_ENV','AI_TUTOR_PROMPTS_FILE','GEMINI_API_KEY','GROQ_API_KEY','ALLOWED_ORIGINS']){if(origEnv[k]===undefined)delete process.env[k];else process.env[k]=origEnv[k]}
    store._clearCache()
  })
  process.env.NODE_ENV='test'
  process.env.GEMINI_API_KEY='mock-gemini-key'
  process.env.GROQ_API_KEY='mock-groq-key'
  process.env.AI_TUTOR_PROMPTS_FILE=goodFile
  auth._setTestVerifier(async tok=>{if(tok==='ok')return {uid:'u1',email:'u1@example.test'};throw Error('bad')})
  let upstreamCalls=0
  global.fetch=async(url,opts)=>{
    if(String(url).startsWith('http://127.0.0.1:'))return realFetch(url,opts)
    upstreamCalls++
    if(String(url).includes('generativelanguage'))return Response.json({candidates:[{content:{parts:[{text:'{"ok":true}'}]}}]})
    return Response.json({choices:[{message:{content:'{"ok":true}'}}]})
  }
  const srv=http.createServer((req,res)=>aiProxy.handleAiProxy(req,res))
  await new Promise(r=>srv.listen(0,'127.0.0.1',r))
  t.after(()=>new Promise(r=>srv.close(r)))
  const base='http://127.0.0.1:'+srv.address().port
  const post=body=>realFetch(base+'/api/ai/proxy',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer ok'},body:JSON.stringify(body)})

  // 400 client errors -> 0 upstream calls
  store._clearCache()
  const r1=await post({model:'gemini-3.5-flash-lite',promptTask:{}})
  const r2=await post({model:'gemini-3.5-flash-lite',promptTask:{taskId:'proxy.security_guard'}})
  const r3=await post({model:'gemini-3.5-flash-lite',promptTask:{taskId:'converter.chunk_user',params:{}}})
  const r4=await post({model:'gemini-3.5-flash-lite',promptTask:{taskId:'converter.ocr_fallback',params:{mode:'bogus'}}})
  assert.deepEqual([r1.status,r2.status,r3.status,r4.status],[400,400,400,400])
  assert.equal((await r1.json()).code,'PROMPT_REQUEST_INVALID')
  assert.equal((await r2.json()).code,'PROMPT_TASK_UNSUPPORTED')
  assert.equal((await r3.json()).code,'PROMPT_VARIABLE_REQUIRED')
  assert.equal((await r4.json()).code,'PROMPT_MODE_INVALID')
  assert.equal(upstreamCalls,0)

  // 503 broken server template -> NOT 400, 0 upstream calls
  process.env.AI_TUTOR_PROMPTS_FILE=badFile
  store._clearCache()
  const r5=await post({model:'gemini-3.5-flash-lite',promptTask:{taskId:'converter.chunk_user',params:{text:'hello'}}})
  assert.equal(r5.status,503)
  assert.equal((await r5.json()).code,'PROMPT_TEMPLATE_VARIABLE_INVALID')
  assert.equal(upstreamCalls,0)

  // 503 missing store -> 0 upstream calls
  process.env.AI_TUTOR_PROMPTS_FILE=path.join(tmp,'missing.json')
  store._clearCache()
  const r6=await post({model:'gemini-3.5-flash-lite',promptTask:{taskId:'converter.chunk_user',params:{text:'hello'}}})
  assert.equal(r6.status,503)
  assert.equal(upstreamCalls,0)

  // 200 success for both Gemini and OpenAI-compatible mock providers
  process.env.AI_TUTOR_PROMPTS_FILE=goodFile
  store._clearCache()
  const r7=await post({model:'gemini-3.5-flash-lite',promptTask:{taskId:'converter.chunk_user',params:{text:'hello'}}})
  const r8=await post({model:'groq:openai/gpt-oss-20b',promptTask:{taskId:'converter.chunk_user',params:{text:'hello'}}})
  assert.deepEqual([r7.status,r8.status],[200,200])
  assert.equal(upstreamCalls,2)
})
