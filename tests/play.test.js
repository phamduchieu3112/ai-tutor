const {test,before,after}=require('node:test'),assert=require('node:assert/strict')
const {launch,open}=require('./browser')
const {start}=require('../scripts/isolated')
let b,s
before(async()=>{s=await start();b=await launch()})
after(async()=>{await b?.close();await s?.stop()})
const action=(p,id)=>p.locator('[data-sact="'+id+'"]').first().click()
const read=p=>p.evaluate(()=>JSON.parse(sessionStorage['studio.v1.test@example.test']).play)
const qs=Array.from({length:5},(_,i)=>({id:'q'+i,type:'single',text:'Mục '+i,options:['A','B','C','D','E'],correct:[i],time:10+i}))
async function init(p,questions=qs){
 await p.evaluate(questions=>localStorage.setItem(KEYS.quizzes,JSON.stringify([{id:'q',title:'Mẫu',questions}])),questions)
 await p.reload({waitUntil:'networkidle'})
}
test('Q05 Q07 • IME tiếng Việt và Nhật, giữ phím, lưu khi vừa gõ',async t=>{
 const {ctx,p,errors}=await open(b,s.url,390)
 t.after(()=>ctx.close())
 await init(p)
 await action(p,'edit-saved')
 await action(p,'edit-q')
 const c=await ctx.newCDPSession(p)
 await p.fill('#qbText','')
 for(const text of ['Cộng hòa ','日本語']){
   await c.send('Input.imeSetComposition',{text,selectionStart:text.length,selectionEnd:text.length})
   await p.dispatchEvent('#qbText','keydown',{key:'Enter',isComposing:true})
   await c.send('Input.insertText',{text})
 }
 await p.click('#qbSave')
 await action(p,'save-quiz')
 await p.reload({waitUntil:'networkidle'})
 assert.equal(await p.evaluate(()=>loadArr(KEYS.quizzes)[0].questions[0].text),'Cộng hòa 日本語')
 assert.deepEqual(errors,[])
})
test('Q06 Q07 Q09 • phím 1–5 và đối chiếu Studio, ôn, thi, đúng sai trắng một phần',async t=>{
 const {ctx,p,errors}=await open(b,s.url)
 t.after(()=>ctx.close())
 await init(p)
 await action(p,'play-saved')
 await p.selectOption('#lbTimeMode','per_q')
 if(!await p.isVisible('label[for=lbShuffleQ]'))await action(p,'toggle-adv')
 for(const id of ['lbShuffleQ','lbShuffleO','lbRedemption','lbStreak'])assert.ok(await p.isDisabled('#'+id))
 await p.evaluate(()=>window.AudioContext=class {constructor(){throw Error('không có loa')}})
 await action(p,'start-play')
 for(const [n,score] of [[5,'10.00'],[0,'0.00'],[-1,'0.00'],[3,'6.00']]){

   for(let i=0;i<5;i++){
     const pl=await read(p)
     assert.equal(pl.questions[i].time,i+10)
     assert.equal(pl.idx,i)
     await p.evaluate(()=>document.dispatchEvent(new KeyboardEvent('keydown',{key:'1',repeat:true,bubbles:true})))
     if(n===-1)await action(p,'skip-question')
     else await p.keyboard.press(String((i+(i<n?0:1))%5+1))
     await p.keyboard.press('5')
     assert.equal((await read(p)).records.length,i+1,[n,i,await p.title()].join('/'))
     await p.keyboard.press('Enter')
   }
   await p.waitForSelector('#academicScore')
   if(n!==3)await action(p,'retry-all')
   const exercise=await ctx.newPage()
   await exercise.goto(s.url,{waitUntil:'networkidle'})
   const result=await exercise.evaluate(async({qs,n})=>{
     const studio=loadArr(KEYS.history).at(-1).totals
     const records=[]
     for(const mode of ['practice','exam']){
       const questions=qs.map((q,i)=>prepareQuestion(normalizeQuestion(q,i),'d',false))
       await beginSession({mode,title:'Thi',deckId:'d',questions,minutes:10,endTime:Date.now()+600000})
       const session=state.session
       for(let i=0;i<5;i++){
         goTo(i)
         if(n!==-1)selectOption((i+(i<n?0:1))%5)
         if(mode==='practice'){
           if(n!==-1)submitCurrent()
           records.push(gradeAnswer(questions[i],getAnswer(session,i)))
         }
       }
       if(mode==='exam'){finishExam();finishExam()}
     }
     return [studio,loadArr(KEYS.history).at(-1).totals,QuizCore.total(qs.map((q,i)=>({q,result:records[i]})))]
   },{qs,n})
   for(const item of result){
     assert.equal(item.score,score)
     assert.equal(item.correct,Math.max(0,n))
     assert.equal(item.blank,n===-1?5:0)
     assert.equal(item.wrong,n<0?0:5-n)
   }
   await exercise.close()
 }
 assert.equal(await p.evaluate(()=>loadArr(KEYS.history).length),8)
 assert.deepEqual(errors,[])
})
test('Q08 • bfcache Chrome, hạn câu khi ngủ, đồng hồ duy nhất',async t=>{
 const chrome=await require('playwright').chromium.launch({channel:'chrome',ignoreDefaultArgs:['--disable-back-forward-cache']})
 t.after(()=>chrome.close())
 const site=await start(undefined,0,'preview')
 t.after(()=>site.stop())
 const p=await chrome.newPage()
 p.setDefaultTimeout(5000)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto(site.url+'/demo',{waitUntil:'networkidle'})
 await p.goto(site.url+'/creator-studio',{waitUntil:'networkidle'})
 await init(p)
 await action(p,'play-saved')
 await p.selectOption('#lbTimeMode','per_q')
 await action(p,'start-play')
 await p.evaluate(()=>{
   const now=Date.now
   addEventListener('pageshow',e=>window.restored=e.persisted)
   Date.now=()=>now()+20000
 })
 await p.goto(site.url+'/data/manifest.json',{waitUntil:'load'})
 await p.goBack({waitUntil:'commit'})
 await p.waitForTimeout(500);console.log(await p.evaluate(()=>JSON.stringify([location.href,window.restored,performance.getEntriesByType('navigation')[0]?.notRestoredReasons])))
 assert.equal(await p.evaluate(()=>window.restored),true)
 await p.waitForFunction(()=>JSON.parse(sessionStorage['studio.v1.teacher@example.test']).play.locked)
 const records=await p.evaluate(()=>JSON.parse(sessionStorage['studio.v1.teacher@example.test']).play.records)
 assert.equal(records.length,1)
 assert.equal(records[0].isTimeout,true)
 assert.equal(records[0].result.status,'blank')
 assert.deepEqual(errors,[])
})

test('Q07 • hủy chuyển trang khi đang nhập IME, giữ và lưu nháp',async t=>{
 const {ctx,p,errors}=await open(b,s.url,390)
 t.after(()=>ctx.close())
 await init(p)
 await action(p,'edit-saved')
 await action(p,'edit-q')
 const c=await ctx.newCDPSession(p)
 await p.fill('#qbText','Bản nháp ')
 const text='日本語'
 await c.send('Input.imeSetComposition',{text,selectionStart:text.length,selectionEnd:text.length})
 await p.dispatchEvent('#qbText','keydown',{key:'Escape',isComposing:true})
 const current=()=>p.evaluate(()=>[location.pathname,state.tab,document.activeElement.id,document.querySelector('#qbText')?.value])
 const draft=['/creator-studio/editor','studio','qbText','Bản nháp 日本語']
 assert.deepEqual(await current(),draft)
 await p.evaluate(()=>navigateTo('/practice'))
 assert.deepEqual(await current(),draft)
 await c.send('Input.insertText',{text})
 await p.evaluate(()=>new Promise(resolve=>{
   window.addEventListener('popstate',()=>resolve(),{once:true})
   history.back()
 }))
 assert.deepEqual(await current(),draft)
 await p.click('#qbSave')
 await action(p,'save-quiz')
 await p.reload({waitUntil:'networkidle'})
 assert.equal(await p.evaluate(()=>loadArr(KEYS.quizzes)[0].questions[0].text),draft[3])
 await p.click('#navTabs [data-tab=study]')
 assert.equal(new URL(p.url()).pathname,'/practice')
 assert.deepEqual(errors,[])
})
