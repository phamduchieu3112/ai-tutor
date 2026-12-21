const {test,before,after}=require('node:test'),assert=require('node:assert/strict')
const {launch,open}=require('./browser')
let s,b
before(async()=>{s=await require('../scripts/isolated').start();b=await launch()})
after(async()=>{await b?.close();await s?.stop()})
test('6.1 • Vocab nhập, học, ngày nhuận, merge hai lần và lịch ôn',async t=>{
 const {p,ctx,errors}=await open(b,s.url,390)
 t.after(()=>ctx.close())
 await p.goto(s.url+'/vocab',{waitUntil:'networkidle'})
 await p.clock.setFixedTime(new Date('2028-02-28T11:00:00+07:00'))
 await p.click('[data-vs-page=settings]')
 const word={id:'extra',en:'schoolhouse',vi:'ngôi trường 学校',deckId:'local',custom:true}
 const file={decks:[{id:'local',name:'Thêm'}],words:[word]}
 await p.setInputFiles('#vsImportFile',{name:'v.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))})
 await p.waitForFunction(()=>VocabStudio.storage.data.words.some(x=>x.en==='schoolhouse'))
 for(const [i,day] of ['2028-02-29','2028-03-03'].entries()){
   if(i){
     await p.clock.setFixedTime(new Date('2028-02-29T11:00:00+07:00'))
     await p.evaluate(()=>VocabStudio.navigate('settings'))
   }
   await p.click('[data-vs-page=flashcards]')
   await p.selectOption('#vsFlashDeck','local')
   await p.click('[data-vs-action=startFlash]')
   await p.click('#vsFlashFlip')
   await p.click('[data-vs-grade="2"]')
   await p.click('.vs-finish [data-vs-action=exitFlash]')
   const data=await p.evaluate(()=>{
      const backup=VocabStudio.exportBackupData()
      for(let i=0;i<2;i++)VocabStudio.importBackupData(backup,'merge',true)
      return VocabStudio.storage.data.words.filter(x=>x.en==='schoolhouse')
   })
   assert.equal(data.length,1)
   assert.equal(data[0].srs.reps,i+1)
   assert.equal(data[0].srs.dueDate,day)
 }
 assert.deepEqual(errors,[])
})
test('6.1 • adaptiveReview mặc định tắt, đóng trang, tiếp tục, sao lưu và lịch độc lập',async t=>{
 const {p,ctx,errors}=await open(b,s.url,390,1)
 t.after(()=>ctx.close())
 await p.goto(s.url,{waitUntil:'networkidle'})
 assert.equal(await p.isChecked('#reviewToggle'),false)
 await p.check('#reviewToggle')
 await p.selectOption('#dailyMinutes','5')
 await p.tap('#dailyGo')
 await p.tap('.option-card[data-idx="1"]')
 await p.tap('#nextBtn')
 await p.reload({waitUntil:'networkidle'})
 await p.goto(s.url,{waitUntil:'networkidle'})
 await p.tap('#dailyResume')
 assert.equal(await p.evaluate(()=>state.session.currentIndex),1)
 for(let i=1;i<5;i++){
   await p.tap('.option-card[data-idx="0"]')
   if(i<4)await p.tap('#nextBtn')
 }
 const ev=await p.evaluate(()=>{
   const data=UETCloud.buildBackupPayload()
   for(let i=0;i<2;i++)UETCloud.applyBackupPayload(data,'merge',{skipScheduleSync:true})
   return loadArr(adaptiveKey('events'))
 })
 assert.equal(ev.length,5)
 assert.equal(ev.filter(x=>x.status==='correct').length,4)
 assert.ok(ev.every(x=>x.activeMs>=0&&x.activeMs<10000))
 assert.ok(ev.some(x=>x.activeMs>0))
 await p.goto(s.url,{waitUntil:'networkidle'})
 assert.match(await p.textContent('#dailyInfo'),/^1 câu/)
 await p.uncheck('#reviewToggle')
 await p.reload({waitUntil:'networkidle'})
 assert.equal(await p.isChecked('#reviewToggle'),false)
 assert.deepEqual(await p.evaluate(()=>loadArr(adaptiveKey('events'))),ev)
 assert.deepEqual(errors,[])
})
test('6.1 Q08 • 12/30, cờ, đóng tab, chuyển máy, ôn tiếp và Thi hết hạn',async t=>{
 const {p,ctx,errors}=await open(b,s.url,390,1)
 t.after(()=>ctx.close())
 await p.evaluate(()=>beginSession({deckId:'d0',title:'Mẫu',mode:'practice',questions:state.decks[0].questions.slice().reverse().map(q=>prepareQuestion(q,'d0',true))}))
 for(let i=0;i<12;i++){
   if(i===6)await p.tap('#flagBtn')
   await p.tap('.option-card[data-idx="0"]')
   await p.tap('#nextBtn')
 }
 const data=await p.evaluate(()=>UETCloud.buildBackupPayload())
 const pr=data.progress.d0
 assert.equal(pr.currentIndex,12)
 assert.equal(pr.flags[6],true)
 assert.equal(Object.keys(pr.submitted).length,12)
 await p.close()
 const other=await open(b,s.url,1366,0,data)
 t.after(()=>other.ctx.close())
 const w=other.p
 await w.evaluate(async()=>{UETCloud.cloudStorageService.resetSession();await UETCloud.cloudStorageService.pull()})
 await w.goto(s.url,{waitUntil:'networkidle'})
 await w.click('#resumeNow')
 const session=await w.evaluate(()=>state.session)
 assert.deepEqual(session.questions,pr.sessionQuestions)
 for(const k of ['flags','answers','submitted','currentIndex','attemptId'])assert.deepEqual(session[k],pr[k])
 await w.clock.install()
 await w.evaluate(()=>beginSession({deckId:'d0',title:'Thi',mode:'exam',questions:state.session.questions,endTime:Date.now()+20000}))
 await w.click('.option-card[data-idx="1"]')
 await w.click('#flagBtn')
 await w.reload({waitUntil:'networkidle'})
 await w.clock.fastForward(21000)
 const result=await w.evaluate(()=>{finishExam();finishExam();return [state.session.flags,loadArr(KEYS.history)]})
 assert.equal(result[0][0],true)
 assert.equal(result[1].length,1)
 assert.equal(result[1][0].totals.blank,29)
 assert.deepEqual([...errors,...other.errors],[])
})

test('Vocab • phản hồi chưa chấm, điểm một phần và bộ nhớ theo tài khoản',async t=>{
 const {p,ctx,errors}=await open(b,s.url,390)
 t.after(()=>ctx.close())
 await p.goto(s.url+'/vocab',{waitUntil:'networkidle'})
 const results=await p.evaluate(async()=>{
   const prev=window.fetch
   let calls=0
   window.fetch=async (url,options)=>{
     if(url!=='/api/ai/proxy')return prev(url,options)
     calls++
     const result=calls===1?{s:'PARTIAL',p:73}:calls===2?{s:'CORRECT',p:100}:{s:'UNKNOWN'}
     return Response.json({text:JSON.stringify(result)})
   }
   const grade=()=>VocabStudio.gradeTier2Semantic('big','large','vi-en',{en:'large',vi:'lớn'})
   const first=await grade(),repeat=await grade(),email=state.user.email
   state.user.email='other@example.test'
   const other=await grade()
   state.user.email=email
   const invalid=await VocabStudio.gradeTier2Semantic('strange','odd','vi-en',{en:'odd',vi:'lạ'})
   window.fetch=async (url,options)=>url==='/api/ai/proxy'?Response.json({},{status:503}):prev(url,options)
   return [first.score,repeat.cached,other.score,invalid.status,invalid.score]
 })
 assert.deepEqual(results,[73,true,100,'needs_manual_check',null])
 await p.click('[data-vs-page=quiz]')
 await p.selectOption('#vsQuizType','typing')
 await p.click('[data-vs-action=startQuiz]')
 const snapshot=()=>p.evaluate(()=>JSON.stringify([loadObj(KEYS.mistakes),VocabStudio.storage.data.words]))
 const before=await snapshot()
 for(let i=0;i<10;i++){
   await p.fill('#vsQuizInput','zzzzzz-unknown'+i)
   await p.click('#vsQuizAnswerForm button')
   await p.waitForSelector('#vsQuizNext')
   assert.doesNotMatch(await p.textContent('.vs-feedback strong'),/0\/100|INCORRECT/)
   await p.click('#vsQuizNext')
 }
 assert.match(await p.textContent('.vs-finish'),/10 câu chưa chấm/)
 assert.doesNotMatch(await p.textContent('.vs-finish'),/0%|0\/10/)
 assert.equal(await snapshot(),before)
 assert.deepEqual(errors,[])
})

test('Vocab • .vs-grade-pending tương phản sáng/tối, đa ngôn ngữ, uid cache và 320px',async t=>{
 const {p,ctx,errors}=await open(b,s.url,320)
 t.after(()=>ctx.close())
 await p.goto(s.url+'/vocab',{waitUntil:'networkidle'})
 await p.evaluate(async()=>{
   const prev=window.fetch
   window.fetch=async(url,opts)=>url==='/api/ai/proxy'?Response.json({error:'unavailable'},{status:503}):prev(url,opts)
 })
 await p.click('[data-vs-page=quiz]')
 await p.selectOption('#vsQuizType','typing')
 await p.click('[data-vs-action=startQuiz]')
 await p.fill('#vsQuizInput','unverified-entry-xyz')
 await p.click('#vsQuizAnswerForm button')
 await p.waitForSelector('.vs-feedback.vs-grade-pending')
 const inspect=async(theme,lang)=>p.evaluate(({theme,lang})=>{
   document.documentElement.setAttribute('data-theme',theme)
   if(UET.state)UET.state.lang=lang
   const parse=rgb=>{const m=String(rgb).match(/\d+(\.\d+)?/g)||[0,0,0];return m.slice(0,3).map(Number)}
   const lum=c=>{const [r,g,b]=parse(c).map(v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)});return 0.2126*r+0.7152*g+0.0722*b}
   const ratio=(fg,bg)=>{const l1=lum(fg),l2=lum(bg);return (Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05)}
   const probe=cls=>{const el=document.createElement('div');el.className='vs-feedback '+cls;document.querySelector('.vocab-studio-container').appendChild(el);const cs=getComputedStyle(el);const o={bg:cs.backgroundColor,color:cs.color,borderLeft:cs.borderLeftColor,borderStyle:cs.borderTopStyle};el.remove();return o}
   const pendingEl=document.querySelector('.vs-feedback.vs-grade-pending')
   const cs=getComputedStyle(pendingEl)
   const states={pending:probe('vs-grade-pending'),correct:probe('vs-grade-correct'),partial:probe('vs-grade-partial'),incorrect:probe('vs-grade-incorrect')}
   return {
     role:pendingEl.getAttribute('role'),
     ariaLive:pendingEl.getAttribute('aria-live'),
     dataStatus:pendingEl.getAttribute('data-grade-status'),
     text:pendingEl.querySelector('strong').textContent,
     overflow:document.documentElement.scrollWidth>document.documentElement.clientWidth,
     contrast:ratio(cs.color,cs.backgroundColor),
     pendingBg:cs.backgroundColor,
     correctBg:states.correct.bg,
     partialBg:states.partial.bg,
     incorrectBg:states.incorrect.bg,
     borderStyle:cs.borderTopStyle
   }
 },{theme,lang})
 const light=await inspect('light','vi')
 const dark=await inspect('dark','vi')
 assert.equal(light.role,'status')
 assert.equal(light.ariaLive,'polite')
 assert.equal(light.dataStatus,'needs_manual_check')
 assert.match(light.text,/Chưa chấm/)
 assert.equal(light.overflow,false)
 assert.equal(light.borderStyle,'dashed')
 assert.ok(light.contrast>=4.5,'light contrast '+light.contrast)
 assert.ok(dark.contrast>=4.5,'dark contrast '+dark.contrast)
 assert.notEqual(light.pendingBg,light.correctBg)
 assert.notEqual(light.pendingBg,light.partialBg)
 assert.notEqual(light.pendingBg,light.incorrectBg)
 assert.notEqual(dark.pendingBg,dark.correctBg)
 const cacheCheck=await p.evaluate(async()=>{
   const prev=window.fetch;let n=0
   window.fetch=async(url,opts)=>url==='/api/ai/proxy'?Response.json({text:JSON.stringify({s:'CORRECT',p:(++n===1?91:99)})}):prev(url,opts)
   state.user={uid:'u1',email:'same@example.test',name:'U1'}
   const a=await VocabStudio.gradeTier2Semantic('huge','large','vi-en',{en:'large',vi:'lớn'})
   state.user={uid:'u2',email:'same@example.test',name:'U2'}
   const b=await VocabStudio.gradeTier2Semantic('huge','large','vi-en',{en:'large',vi:'lớn'})
   return [a.score,b.score,n]
 })
 assert.deepEqual(cacheCheck,[91,99,2])
 const trCheck=await p.evaluate(async()=>{
   if(typeof loadLanguages==='function')await loadLanguages()
   return ['vi','en','ja'].map(l=>UET.translateString('⏳ Chưa chấm · Cần tự đối chiếu',l))
 })
 assert.ok(trCheck.every(s=>s&&s.length>5))
 assert.equal(new Set(trCheck).size,3)
 assert.deepEqual(errors,[])
})
