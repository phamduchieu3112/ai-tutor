const test=require('node:test'),assert=require('node:assert/strict')
const {launch}=require('./browser')
const {start}=require('../scripts/isolated')
const fs=require('node:fs')
const report=process.env.TUTOR_REPORT||'docs/upgrade/screens'
fs.mkdirSync(report,{recursive:true})
for(const [width,delayDraft] of [[1366,false],[390,false],[768,false],[768,true]])
test('Q10–12 • giao, làm, chấm và xem '+width+(delayDraft?' • phản hồi nháp muộn':''),async t=>{
 let s=await start()
 t.after(()=>s.stop())
 const b=await launch()
 t.after(()=>b.close())
 const errors=[]
 async function profile(){
   const ctx=await b.newContext({viewport:{width,height:width===390?844:860},hasTouch:width===390,serviceWorkers:'block'})
   await ctx.route('**/*',route=>{
     const req=route.request(),u=new URL(req.url())
     if(u.origin!==s.url)return route.fulfill({contentType:req.resourceType()==='stylesheet'?'text/css':'application/javascript',body:''})
     if(u.pathname.startsWith('/api/')&&!u.pathname.startsWith('/api/lms/'))return route.fulfill({json:{ok:true,data:null,revision:1}})
     return route.continue()
   })
   const p=await ctx.newPage()
   p.setDefaultTimeout(5000)
   p.setDefaultNavigationTimeout(15000)
   p.on('pageerror',e=>errors.push(e.message))
   p.on('console',e=>{if(e.type()==='error')errors.push(e.text())})
   p.on('response',r=>{if(r.status()>=400)errors.push(new URL(r.url()).pathname+' '+r.status())})
   p.on('requestfailed',r=>errors.push(r.failure().errorText+" "+new URL(r.url()).pathname))
   return p
 }
 const p=await profile(),g=await profile()
 if(width===768)await g.context().tracing.start({screenshots:true,snapshots:true})
 try{
 await p.goto(s.url,{waitUntil:"networkidle"})
 await p.evaluate(()=>{localStorage.uet_master_auth=JSON.stringify({email:'teacher@example.test',name:'Demo',uid:'demo',credential:'teacher',exp:Math.floor(Date.now()/1000)+3600})})
 await p.goto(s.url+'/creator-studio',{waitUntil:'networkidle'})
 await p.click('[data-sact=new-manual]')
 await p.fill('#stQuizTitle','Đề thử')
 await p.click('[data-sact=add-q]')
 await p.selectOption('#qbType','ESSAY')
 await p.fill('#qbText','Viết một câu')
 await p.click('#qbSave')
 await p.click('[data-sact=assign-cur]')
 if (!await p.isVisible('#lmsQaName')) await p.click('#lmsQuickAddToggle')
 await p.fill('#lmsQaName','Học sinh mẫu')
 await p.fill('#lmsQaClass','6A')
 await p.fill('#lmsQaPin','4587')
 if(width===768)await p.fill("#lmsQaEmail","parent@example.test")
 await p.click('#lmsQaSaveBtn')
 await p.check('#lmsAsSelectAllStudents')
 if(width!==768)await p.uncheck('#lmsAsParentEmail')
 let publishes=0
 p.on('request',r=>{if(r.url().endsWith('/assignments/sync')&&r.method()==='POST')publishes++})
 const sync=p.waitForResponse(r=>r.url().endsWith('assignments/sync'))
 await p.click('#lmsAsSave')
 const created=await sync
 assert.equal(created.status(),200)
 assert.equal(publishes,1)
 const original=created.request().postDataJSON().assignments[0]
 const db=()=>JSON.parse(fs.readFileSync(s.dir+'/data/db.json'))
 const [a]=await p.evaluate(()=>JSON.parse(localStorage.uet_lms_assignments))
 const link=s.url+'/creator-studio?assign='+a.code
 let target=link
 if(width===768){
   await p.goto(s.url+"/creator-studio/assignments",{waitUntil:"networkidle"})
   await p.evaluate(()=>window.print=()=>window.called=true)
   await p.click("[data-lms=export-worksheet-pdf]")
   await p.waitForFunction(()=>window.called)
   const png=await p.evaluate(async()=>{
     const svg=document.querySelector("#printSheet svg")
     const img=new Image()
     img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(new XMLSerializer().serializeToString(svg))
     await img.decode()
     const el=document.createElement('canvas');el.width=el.height=650
     const ctx=el.getContext('2d')
     ctx.fillStyle='white';ctx.fillRect(0,0,650,650)
     ctx.drawImage(img,25,25,600,600)
     return el.toDataURL().split(',')[1]
   })
   const img=require('pngjs').PNG.sync.read(Buffer.from(png,'base64'))
   target=require('jsqr')(img.data,img.width,img.height)?.data
   assert.equal(target,link)
 }
 await g.goto(target)
 const begin=g.waitForResponse(r=>r.url().endsWith('/verify-pin'))
 await g.fill('#lmsEntryPin','4587')
 await g.click('[data-lms=start-student-exam]')
 const ticket=await (await begin).json()
 assert.equal(ticket.snapshotHash,db().lmsAssignments[a.code].snapshotHash)
 if(width===768){
   const B=structuredClone(original)
   B.quizSnapshot.questions[0].text='B • đề mới'
   const post=x=>fetch(s.url+'/api/lms/assignments/sync',{method:'POST',headers:{Authorization:'Bearer teacher'},body:JSON.stringify({assignment:x})})
   assert.equal((await post(B)).status,409)
   B.code='OTHERB';B.id='versionB'
   assert.equal((await post(B)).status,200)
   assert.notEqual(db().lmsAssignments.OTHERB.snapshotHash,ticket.snapshotHash)
   await g.clock.setFixedTime(new Date(Date.now()-86400000))
 }
 if(delayDraft){
   // Delay delivery to the application only. Both POSTs still reach the HTTP handler.
   await g.evaluate(()=>{
     const original=window.fetch
     let release
     const submitted=new Promise(r=>release=r)
     window.fetch=async(url,options)=>{
       const response=await original(url,options)
       if(url==='/api/lms/draft'){
         window.draftReceived=response.status
         await submitted
         await new Promise(r=>setTimeout(r,180))
         window.draftDelivered=true
       }
       if(url==='/api/lms/public-submit')release()
       return response
     }
   })
 }
 await g.fill('#lmsStudentTextInput','Em đang học.')
 if(delayDraft)await g.waitForFunction(()=>window.draftReceived===200)
 await g.screenshot({path:report+'/student-'+width+'.png'})
 await g.click('[data-lms=submit-student-exam]')
 await g.click('#lmsSubStep1Ok')
 let committed
 if(width===390||width===768){
   await g.route('**/public-submit',async route=>{
     const response=await route.fetch()
     committed=(await response.json()).submission
     await route.fulfill({status:200,json:{}})
   },{times:1})
   await g.click('#lmsSubStep2Ok')
   await g.getByText(/Nộp bài thất bại/).first().waitFor()
   assert.ok(committed?.attemptId)
   if(width===768){
     if(delayDraft)assert.equal(await g.evaluate(()=>window.draftDelivered),true,'Chưa xử lý xong phản hồi lưu nháp')
     assert.equal(committed.snapshotHash,ticket.snapshotHash)
     assert.equal(await g.evaluate(()=>Object.values(loadObj('uet_lms_drafts'))[0].attemptId),ticket.attemptId)
     const port=Number(new URL(s.url).port)
     await s.stop()
     fs.writeFileSync(s.dir+'/clock.txt',String(Date.parse(a.deadline)+1000))
     s=await start(s.dir,port)
     await g.goto(link,{waitUntil:'networkidle'})
     await g.fill('#lmsEntryPin','4587')
   }else{
     await g.click('[data-lms=submit-student-exam]')
     await g.click('#lmsSubStep1Ok')
   }
 }
 const submitted=g.waitForResponse(r=>r.url().endsWith(width===768?'/verify-pin':'/public-submit'))
 await g.click(width===768?'[data-lms=start-student-exam]':'#lmsSubStep2Ok')
 const data=await (await submitted).json()
 assert.equal(data.submission.score10,null)
 if(committed)assert.equal(data.submission.id,committed.id)
 await g.getByText(/Chờ chấm/).first().waitFor()
 await p.waitForLoadState('networkidle')
 await p.goto(s.url+'/creator-studio/gradebook' ,{waitUntil:'networkidle'})
 await p.locator('[data-lms=view-sub]').first().click()
 await p.fill('#lmsSubDetailModal form input[type=number]','100')
 await p.click('#lmsSubDetailModal form button')
 await p.waitForFunction(()=>JSON.parse(localStorage.uet_lms_submissions)[0].score10===10)
 assert.equal(await p.evaluate(()=>JSON.parse(localStorage.uet_lms_submissions).length),1)
 await p.screenshot({path:report+'/teacher-'+width+'.png'})
 await g.goto(link+'&attempt='+data.submission.id,{waitUntil:'networkidle'})
 await g.getByText(/10[.,]00\s*\/\s*10/).first().waitFor()
 const sub=db().lmsSubmissions[0]
 assert.equal(sub.snapshotHash,ticket.snapshotHash)
 assert.equal(sub.records[0].userAnswer,'Em đang học.')
 assert.equal(sub.records[0].q.text,'Viết một câu')
 assert.equal(db().lmsSubmissions.length,1)
 if(width===768){
   assert.equal(data.completed,true)
   assert.equal(await g.evaluate(()=>Object.keys(loadObj('uet_lms_drafts')).length),0)
   assert.equal(Object.keys(db().lmsOutbox).length,1)
   assert.equal(db().lmsOutbox[sub.id].state,'sent')
   const parent=await profile()
   await parent.goto(s.url+'/creator-studio?receipt='+sub.id,{waitUntil:'networkidle'})
   await parent.getByText(/10[.,]00\s*\/\s*10/).first().waitFor()
   await parent.screenshot({path:report+'/receipt.png'})
   console.log('Q10–12',JSON.stringify({code:a.code,hash:sub.snapshotHash,attempt:ticket.attemptId,receipt:sub.id,count:1,events:1}))
 }else{
   assert.equal((await fetch(s.url+'/api/lms/public-attempt?receipt='+sub.id)).status,403)
 }
 assert.deepEqual(errors,[])
 if(width===768)await g.context().tracing.stop()
 }catch(e){
 if(width===768){
   await g.screenshot({path:report+'/lms-failure-'+(delayDraft?'delayed':'fast')+'.png'})
   await g.context().tracing.stop({path:report+'/lms-failure-'+(delayDraft?'delayed':'fast')+'.zip'})
 }
 for(const page of [p,g])console.log((await page.locator('body').innerText()).slice(-700))
 console.log(errors)
 throw e
 }
})


test('Q05 • roundtrip cloud và Vocab, khởi động chỉ đọc',async t=>{
 const s=await start()
 t.after(()=>s.stop())
 const b=await launch()
 t.after(()=>b.close())
 const p=await b.newPage()
 p.setDefaultTimeout(5000)
 p.setDefaultNavigationTimeout(15000)
 await p.route('**/*',r=>new URL(r.request().url()).origin===s.url?r.continue():r.fulfill({body:''}))
 const puts=[],errors=[]
 p.on('request',r=>{if(r.method()==='PUT')puts.push(new URL(r.url()).pathname)})
 p.on('requestfailed',r=>errors.push(r.failure().errorText))
 p.on('pageerror',e=>errors.push(e.message))
 p.on('response',r=>{if(r.status()>=400)errors.push(r.status())})
 await p.goto(s.url,{waitUntil:'networkidle'})
 await p.evaluate(()=>{
   localStorage.uet_master_auth=JSON.stringify({email:'teacher@example.test',name:'Demo',uid:'demo',credential:'teacher',exp:Math.floor(Date.now()/1000)+3600})
   localStorage.uet_master_decks=JSON.stringify([{id:'demo',title:'Mẫu',questions:[{id:'a',text:'Chọn',options:['A','B'],correct:[0],type:'single'}]}])
 })
 await p.reload({waitUntil:'networkidle'})
 await p.click('#authorNow')
 await p.click('[data-sact=import-deck]')
 const ack=p.waitForResponse(r=>r.url().endsWith('/api/cloud/sync') && r.request().method()==='PUT')
 await p.click('[data-sact=save-quiz]')
 assert.equal((await ack).status(),200)
 await p.waitForLoadState('networkidle')
 puts.length=0
 await p.reload({waitUntil:'networkidle'})
 await p.waitForTimeout(1100)
 assert.equal(await p.evaluate(()=>loadArr(KEYS.quizzes).length),1)
 assert.deepEqual(puts,[])
 assert.deepEqual(errors,[])
})
