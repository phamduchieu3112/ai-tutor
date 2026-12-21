const {test,before,after}=require('node:test'),assert=require('node:assert/strict')
const transport=require('../ai-transport')
const engine=require('../digitizer-engine')
const {launch,open}=require('./browser')
let s,b
before(async()=>{s=await require('../scripts/isolated').start();b=await launch()})
after(async()=>{await b?.close();await s?.stop()})
const sse=content=>'data: '+JSON.stringify({choices:[{delta:{content}}]})+'\n\n'
test('6.1 AI • UTF-8, mất mạng, ngắt stream, timeout, 429/502/503/504, hủy retry',async t=>{
 const read=async(bytes,ms=2000)=>transport.run(null,signal=>transport.stream(new Response(new ReadableStream({start(c){
    if(!bytes)return
    for(const byte of Buffer.from(bytes))c.enqueue(Uint8Array.of(byte))
    c.close()
 }})),'openai',engine.extractDeltaFromSseLine,null,signal),ms)
 assert.equal(await read(sse('Đủ 日本語')+'data: [DONE]'),'Đủ 日本語')
 await assert.rejects(read(sse('Chưa đủ')),/chưa hoàn tất/)
 await assert.rejects(read(null,30),{name:'TimeoutError'})
 const orig=global.fetch
 t.after(()=>global.fetch=orig)
 for(const status of [400,401,429,502,503,504]){
   let calls=0
   global.fetch=async()=>new Response('',{status:calls++?200:status})
   const res=await transport.run(null,(signal,request)=>request('/mock'))
   assert.equal(calls,status>=429?2:1)
   assert.equal(res.status,status>=429?200:status)
 }
 let calls=0
 global.fetch=async()=>{calls++;return new Response('',{status:429,headers:{'Retry-After':'60'}})}
 assert.equal((await transport.run(null,(_,r)=>r('/'))).status,429)
 assert.equal(calls,1)
 global.fetch=async()=>{calls++;return new Response('',{status:503})}
 const ctrl=new AbortController()
 setTimeout(()=>ctrl.abort(),25)
 await assert.rejects(transport.run(ctrl.signal,(_,r)=>r('/')),{name:'AbortError'})
 assert.equal(calls,2)
 global.fetch=async()=>{throw Error('mất mạng')}
 await assert.rejects(transport.run(null,(_,r)=>r('/')),/mất mạng/)
})
async function page(t){
 const {p,ctx,errors}=await open(b,s.url,1366,1)
 t.after(()=>ctx.close())
 await p.evaluate(()=>{const u=JSON.parse(localStorage[KEYS.auth]);u.credential='teacher';localStorage[KEYS.auth]=JSON.stringify(u)})
 await p.evaluate(()=>localStorage.setItem(KEYS.quizzes,JSON.stringify(loadArr(KEYS.decks))))
 await p.goto(s.url+'/converter',{waitUntil:'networkidle'})
 await p.click('.conv-paste-details summary')
 await p.fill('#convPasteText','Convert tài liệu này thành câu hỏi trắc nghiệm cho học sinh')
 return {p,ctx,errors}
}
test('6.1 AI • pipeline thực 300 câu, 60 delta, render, đối chiếu giải thích',async t=>{
 const {p,errors}=await page(t)
 const pieces=Array.from({length:60},(_,j)=>(j?'':':::context id="c" questions="1-5"\nNgữ liệu 日本語\n:::\n')+
   Array.from({length:5},(_,i)=>'### Câu '+(5*j+i+1)+' [MCQ]\nFind $x_1$ · 日本語 · mục '+(5*j+i)+'\nA. 1\nB. 2\nĐáp án: A\nGiải thích: Vì '+i+'\n\n').join(''))
 const doc=engine.createIncrementalParser().parseFull(pieces.join(''))
 assert.equal(doc.questions.length,300)
 await p.evaluate(chunks=>{
   const original=window.fetch
   window.meter={calls:0,delta:0,paint:0}
   new MutationObserver(()=>{if(document.querySelector('.conv-progress-row'))meter.paint++}).observe(document.body,{childList:true,subtree:true})
   window.fetch=async(url,opts)=>{
     if(url!=='/api/ai/proxy')return original(url,opts)
     meter.calls++
     const encoder=new TextEncoder()
     return new Response(new ReadableStream({async pull(c){
       await new Promise(r=>setTimeout(r,12))
       const value=chunks.shift()
       if(value){meter.delta++;c.enqueue(encoder.encode(value))}
       else {c.enqueue(encoder.encode('data: [DONE]\n'));c.close()}
     }}),{headers:{'Content-Type':'text/event-stream','X-AI-Provider':'openai'}})
   }
 },pieces.map(sse))
 const now=Date.now()
 await p.click('#convSmartRunBtn')
 await p.waitForFunction(()=>window.meter.calls&&!document.querySelector('[data-cact=stop-ai]'))
 const {meter,rows}=await p.evaluate(()=>({meter,rows:UETConverter.getValidQuestions()}))
 console.log('pipeline',meter,rows.length,Date.now()-now,'ms',errors)
 assert.equal(meter.calls,1)
 assert.equal(meter.delta,60)
 assert.ok(meter.paint>0&&meter.paint<60)
 assert.ok(doc.questions.every(q=>q.options.slice(2).every(v=>v==='') && q.correct[0]===0))
 assert.ok(rows.every(q=>q.options.length===2))
 const view=q=>[q.text,q.options.slice(0,2),q.correct,q.contextId,q.explanation]
 assert.deepEqual(rows.map(view),doc.questions.map(view))
 assert.deepEqual(errors,[])
})
test('6.1 • 20 vòng tab, editor, chơi, thoát và dừng Converter',async t=>{
 const {p,ctx,errors}=await page(t)
 const c=await ctx.newCDPSession(p)
 const measure=async()=>{
   await c.send('HeapProfiler.collectGarbage')
   return {...await c.send('Memory.getDOMCounters'),...await c.send('Runtime.getHeapUsage')}
 }
 await p.evaluate(()=>{
   const orig=fetch
   window.count={calls:0,aborted:0,pending:0}
   window.fetch=(url,opts)=>{
     if(url!=='/api/ai/proxy')return orig(url,opts)
     count.calls++;count.pending++
     return new Promise((resolve,reject)=>opts.signal.addEventListener('abort',()=>{
       count.aborted++;count.pending--;reject(opts.signal.reason)
     },{once:true}))
   }
 })
 const stats=[]
 for(let i=1;i<=20;i++){
   await p.evaluate(async()=>{
     const click=id=>document.querySelector('[data-sact="'+id+'"]').click()
     await navigateTo('/creator-studio')
     click('edit-saved');click('go-lobby');click('start-play')
     click('quit-play');document.getElementById('confirmOk').click()
     click('back-home')
     await navigateTo('/converter')
     document.querySelector('#convSmartRunBtn').click()
   })
   await p.waitForFunction(()=>count.pending===1)
   await p.click('[data-cact=stop-ai]')
   await p.waitForFunction(()=>!count.pending && !document.querySelector('[data-cact=stop-ai]'))
   if([2,10,20].includes(i))stats.push(await measure())
 }
 console.log('CDP',stats)
 assert.deepEqual(await p.evaluate(()=>count),{calls:20,aborted:20,pending:0})
 assert.ok(stats[2].jsEventListeners<=stats[1].jsEventListeners+5)
 assert.ok(stats[2].nodes<=stats[1].nodes+100)
 assert.deepEqual(errors,[])
})

test('6.1 AI • tệp hỗn hợp, một đoạn lỗi, sửa tay, retry riêng và lưu kho',async t=>{
 const {p,errors}=await page(t)
 const md='### Câu 1 [MCQ]\nCâu gốc\nA. X\nB. Y\nĐáp án: B\nGiải thích: gợi ý\n'
 await p.setInputFiles('#convUnifiedInput',{name:'local.md',mimeType:'text/markdown',buffer:Buffer.from(md)})
 let calls=0
 await p.route('**/api/ai/proxy',r=>r.fulfill({contentType:'text/event-stream',headers:{'X-AI-Provider':'openai'},body:++calls===1?sse('thiếu'):sse(md.replace('Câu gốc','Câu mới'))+'data: [DONE]\n'}))
 await p.click('#convSmartRunBtn')
 await p.waitForSelector('[data-cact=retry-chunk]')
 assert.equal(await p.evaluate(()=>UETConverter.getValidQuestions().length),1)
 await p.locator('[data-cact=edit-inline]').first().click()
 await p.fill('#ceText','Sửa tay')
 await p.click('#ceSave')
 await p.click('[data-cact=retry-chunk]')
 await p.waitForFunction(()=>UETConverter.getValidQuestions().length===2)
 const rows=await p.evaluate(()=>UETConverter.getValidQuestions())
 assert.deepEqual(rows.map(q=>[q.text,q.correct]),[['Sửa tay',[1]],['Câu mới',[1]]])
 assert.equal(calls,2)
 await p.click('[data-cact=open-export]')
 await p.click('[data-cact=one-click-import]')
 await p.click('#confirmOk')
 await p.waitForFunction(()=>loadArr(KEYS.decks).some(d=>d.questions.some(q=>q.text==='Sửa tay')))
 assert.deepEqual(errors,[])
})

test('6.1 AI • cache theo nội dung, đuôi khác, đáp án, tài khoản và TTL',async t=>{
 const {p,errors}=await page(t)
 const prefix='đầu câu '.repeat(25)
 const md=suffix=>'### Câu 1 [MCQ]\n'+prefix+suffix+'\nA. Một\nB. Hai\nĐáp án: B\n'
 let calls=0
 await p.route('**/api/ai/proxy',r=>r.fulfill({contentType:'text/event-stream',headers:{'X-AI-Provider':'openai'},body:sse('Lời giải '+(++calls))+'data: [DONE]\n'}))
 const load=async suffix=>p.evaluate(src=>UETConverter.importLocalMarkdown(src,'tên.md'),md(suffix))
 const explain=async n=>{
   await p.click('[data-cact=ai-explain]')
   await p.waitForFunction(n=>UETConverter.getValidQuestions()[0].explanation==='Lời giải '+n,n)
   assert.equal(calls,n)
 }
 await load('1')
 await explain(1)
 await load('1')
 await explain(1)
 await load('2')
 await explain(2)
 await p.evaluate(src=>UETConverter.importLocalMarkdown(src,'tên.md'),md('2').replace('Đáp án: B','Đáp án: A'))
 await explain(3)
 await p.evaluate(()=>{state.user.email='other@example.test'})
 await load('1')
 await explain(4)
 await p.clock.setFixedTime(new Date(Date.now()+86401000))
 await load('1')
 await explain(5)
 assert.deepEqual(errors,[])
})

test('6.1 AI • thiếu Web Crypto chặn gọi mô hình, giữ nhập Markdown cục bộ và Vocab chờ đối chiếu',async t=>{
 const {p,errors}=await page(t)
 const res=await p.evaluate(async()=>{
   let modelCalls=0
   const origFetch=window.fetch
   window.fetch=async(url,opts)=>{
     const u=String(url)
     if(u.includes('/api/ai/runtime-prompts'))return Response.json({ok:true,packVersion:'v1',taskId:new URL(u,location.origin).searchParams.get('task'),sha256:'0'.repeat(64),template:JSON.stringify({system:'S',userTemplate:'{{word}}'})})
     if(u.includes('generativelanguage')||u.includes('api.groq.com')||u.includes('api.openai.com')||u==='/api/ai/proxy'){modelCalls++;return Response.json({error:'should not call'},{status:500})}
     return origFetch(url,opts)
   }
   const origSubtle=crypto.subtle
   Object.defineProperty(crypto,'subtle',{value:undefined,configurable:true})
   let verifyErr=null
   try{
     await AI_PROVIDERS_CONFIG.verifyTemplate({template:'hello',sha256:'0'.repeat(64)})
   }catch(e){
     verifyErr={code:e.code,msg:e.message}
   }
   const cryptoAvailable=AI_PROVIDERS_CONFIG.isWebCryptoSha256Available()
   localStorage.setItem(KEYS.apiKey,'AIzaMockLocalKeyForTestOnly123456')
   const vocabRes=await (async()=>{
     if(!window.VocabStudio)return null
     return VocabStudio.gradeTier2Semantic('huge','large','vi-en',{en:'large',vi:'lớn'})
   })()
   const md='### Câu 1 [MCQ]\n2 + 2 = ?\nA. 3\nB. 4\nĐáp án: B\n'
   UETConverter.importLocalMarkdown(md,'local-no-crypto.md')
   const importedCount=UETConverter.getValidQuestions().length
   Object.defineProperty(crypto,'subtle',{value:origSubtle,configurable:true})
   window.fetch=origFetch
   return {cryptoAvailable,verifyErr,modelCalls,importedCount,vocabRes}
 })
 assert.equal(res.cryptoAvailable,false)
 assert.equal(res.verifyErr?.code,'PROMPT_VERIFY_UNAVAILABLE')
 assert.match(res.verifyErr?.msg,/HTTPS|localhost/)
 assert.equal(res.modelCalls,0)
 assert.equal(res.importedCount,1)
 assert.deepEqual(errors,[])
})