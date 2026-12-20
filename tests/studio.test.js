const {test}=require('node:test'), assert=require('node:assert/strict')
const {launch,open}=require('./browser')
const fs=require('node:fs')
const types=['single','multiple','TF_GROUP','SHORT_ANSWER','ORDERING','ESSAY']
const questions=['Chọn số hai','Chọn cả hai','Xét các mệnh đề','Một nửa','Xếp tăng dần','Viết nhận xét']
const dir=process.env.TUTOR_REPORT||'docs/upgrade/screens'
fs.mkdirSync(dir,{recursive:true})
async function journey(browser,url,width,round=0){
 const {ctx,p,errors}=await open(browser,url,width)
 let page=p
 const click=async a=>{
   const locator=page.locator('[data-sact="'+a+'"]').first()
   if(width<500)await locator.tap()
   else await locator.click()
 }
 const shot=async name=>{if(!round)await page.screenshot({path:dir+'/'+name+'-'+width+'.png'})}
 const title='Toán • 日本語 '+round
 await ctx.tracing.start({screenshots:true,snapshots:true})
 try{
 await click('new-manual')
 await page.fill('#stQuizTitle',title)
 await page.selectOption('#stQuizGrade','grade_6')
 await page.selectOption('#stQuizSubject',{label:'Toán'})
 for(const [i,type] of types.entries()){
   await click('add-q')
   await page.selectOption('#qbType',type)
   await page.fill('#qbText',questions[i])
   await page.fill('#qbContext','Đoạn '+i)
   await page.fill('#qbExp','Giải thích '+i)
   if(i<2){
     await page.fill('#qbOpt_0','1')
     await page.fill('#qbOpt_1','2')
     await page.click('[data-qbtick="1"]')
   }else if(i<5){
     await page.fill('#qbLines',['+ Một lớn hơn không\n- Hai bằng ba','1/2','Một\nHai'][i-2])
   }
   if(i===2)await shot('builder')
   await page.click('#qbSave')
   await page.waitForSelector('#qbModal',{state:'detached'})
 }
 await click('save-quiz')
 await page.getByText('Đã lưu trên thiết bị này',{exact:true}).first().waitFor()
 await shot('editor')
 const [q]=await page.evaluate(()=>JSON.parse(localStorage.uet_master_studio_quizzes))
 assert.deepEqual([q.title,q.gradeLevel,q.subject],[title,'grade_6','Toán'])
 assert.deepEqual(q.questions.map(x=>x.type),types)
 assert.deepEqual(q.questions.map(x=>x.text),questions)
 for(const [i,item] of q.questions.entries())assert.deepEqual([item.context,item.explanation],['Đoạn '+i,'Giải thích '+i])
 assert.deepEqual(q.questions.slice(0,2).map(x=>x.correct),[[1],[0,1]])
 assert.deepEqual(q.questions[2].tfAnswers,{a:true,b:false})
 assert.deepEqual(q.questions[3].acceptedAnswers,['1/2'])
 assert.deepEqual(q.questions[4].order,q.questions[4].optionIds.slice().reverse())
 assert.equal(new Set(q.questions.map(x=>x.id)).size,6)
 await page.close()
 page=await ctx.newPage()
 page.setDefaultTimeout(5000)
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 page.on('response',r=>{if(r.status()>=400)errors.push(r.status())})
 page.on('requestfailed',r=>errors.push(r.failure().errorText))
 await page.goto(url+'/creator-studio',{waitUntil:'networkidle',timeout:15000})
 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.uet_master_studio_quizzes)[0]),q)
 await click('play-saved');await click('start-play')
 await shot('play')
 await page.click('[data-opt="1"]')
 await click('next-q')
 await page.click('[data-opt="0"]');await page.click('[data-opt="1"]');await click('submit-multi');await click('next-q')
 await page.click('[data-tfkey=a][data-tfval=false]');await page.click('[data-tfkey=b][data-tfval=false]');await click('submit-multi');await click('next-q')
 await click('skip-question');await click('next-q')
 await page.locator('[data-sact=order-item]').nth(1).click()
 await click('order-item');await click('submit-multi');await click('next-q')
 await page.fill('#qzShortInput','Bài viết 日本語')
 await page.press('#qzShortInput','Shift+Enter')
 await click('submit-multi');await click('next-q')
 assert.match(await page.innerText('#academicScore'),/Chờ chấm 1 • Tạm tính 3\/5/)
 await shot('summary')
 const hist=await page.evaluate(()=>JSON.parse(localStorage.uet_master_history))
 assert.equal(hist.length,1)
 assert.deepEqual(hist[0].totals,{correct:3,wrong:1,blank:1,pending:1,partial:0,earned:'3',max:'5',score:null})
 assert.deepEqual(errors,[])
 await ctx.tracing.stop()
 }catch(e){
 console.error(errors,await page.locator('body').innerText().then(s=>s.slice(-500)))
 await page.screenshot({path:dir+'/failure-'+width+'.png'})
 await ctx.tracing.stop({path:dir+'/trace-'+width+'.zip'})
 throw e
 }finally{await ctx.close()}
}
test('Q01 Q07 Q09 • RULE-BLANK ESSAY MCQ TF ORD',async()=>{
 const s=await require('../scripts/isolated').start(),b=await launch()
 try{
 for(let i=0;i<Number(process.env.TUTOR_ROUNDS||1);i++)for(const w of process.env.TUTOR_SEED?[390,1366]:[1366,390]){
 console.log('round',i,w)
 await journey(b,s.url,w,i)
 }
 }finally{await b.close();await s.stop()}
})
