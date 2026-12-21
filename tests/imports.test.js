const {test,before,after}=require('node:test'),assert=require('node:assert/strict')
const {launch,open}=require('./browser')
const fs=require('node:fs'),xlsx=require('xlsx')
const {start}=require('../scripts/isolated')
let b,s
before(async()=>{s=await start();b=await launch()})
after(async()=>{await b?.close();await s?.stop()})
const act=(p,id)=>p.locator('[data-sact="'+id+'"]').first().click()
const fixture=[
 ['MCQ','Bốn bằng mấy?\n- **A.** 5\n- **B.** 4','B'],
 ['MCQ','Chọn cả hai\n- **A.** 4\n- **B.** 4','A, B'],
 ['TF_GROUP','Đúng sai\n- **a)** Trời xanh\n- **b)** 1 = 2','a: Đ | b: S'],
 ['SHORT_ANSWER','学校 · Viết một nửa','1/2'],
 ['ORDERING','Sắp tăng dần\n- **A.** 2\n- **B.** 1','B > A'],
 ['ESSAY','Viết một câu','Bài mẫu']
]
const md=':::context id="CTX_1" questions="1-2"\nĐọc kỹ bảng sau\n:::\n'+fixture.map(([type,text,answer],i)=>
 '### Câu '+(i+1)+' '+String.fromCharCode(96)+'[type: '+type+']'+String.fromCharCode(96)+'\n\n'+text+'\n\n> **Đáp án:** '+answer+'\n> **Giải thích:** Gợi ý '+(i+1)+'\n').join('\n')
for(const source of ['Markdown','Converter'])test('Q02 • '+source+' 6 dạng đến Studio, sửa, JSON, nhập lại',async t=>{
 const {p,ctx,errors}=await open(b,s.url,390)
 t.after(()=>ctx.close())
 const file={name:'Đề.md',mimeType:'text/markdown',buffer:Buffer.from(md)}
 const requests=[]
 p.on('request',r=>{if(r.url().includes('/api/ai/'))requests.push(r.url())})
 if(source==='Markdown'){
   await p.goto(s.url,{waitUntil:'networkidle'})
   await p.tap('#importBtn')
   await p.setInputFiles('#importFile',file)
   await p.tap('#importConfirm')
   await p.goto(s.url+'/creator-studio',{waitUntil:'networkidle'})
   await act(p,'import-deck')
 }else{
   await p.goto(s.url+'/converter',{waitUntil:'networkidle'})
   await p.click('[data-cact=toggle-advanced]')
   await p.setInputFiles('#convDirectMdInput',file)
   await p.click('[data-cact=open-export]')
   await p.click('[data-cact=send-studio]')
 }
 await act(p,'edit-q')
 await p.fill('#qbText','Đã sửa · 日本')
 await p.click('#qbSave')
 await act(p,'save-quiz')
 const dl=p.waitForEvent('download')
 await act(p,'draft-json')
 const deck=JSON.parse(fs.readFileSync(await (await dl).path()))
 const qs=deck.questions
 assert.deepEqual(qs.map(q=>q.type),['single','multiple','TF_GROUP','SHORT_ANSWER','ORDERING','ESSAY'])
 assert.equal(qs[0].text,'Đã sửa · 日本')
 assert.match(qs[0].context,/Đọc kỹ bảng sau/)
 assert.deepEqual(qs[0].correct,[1])
 assert.deepEqual(qs[1].correct,[0,1])
 assert.deepEqual(qs[2].tfAnswers,{a:true,b:false})
 assert.equal(qs[3].answerText,'1/2')
 assert.deepEqual(qs[4].order,qs[4].optionIds.slice().reverse())
 assert.equal(qs[5].answerText,'Bài mẫu')
 assert.deepEqual(qs.map(q=>q.explanation),Array.from({length:6},(_,i)=>'Gợi ý '+(i+1)))
 await p.goto(s.url,{waitUntil:'networkidle'})
 await p.click('#importBtn')
 await p.setInputFiles('#importFile',{name:'x.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(deck))})
 await p.click('#importConfirm')
 const rows=await p.evaluate(()=>loadArr(KEYS.decks).at(-1).questions)
 const view=q=>[q.type,q.text,q.context,q.options,q.correct,q.order,q.optionIds,q.explanation,q.answerText]
 assert.deepEqual(rows.map(view),qs.map(view))
 assert.deepEqual(requests,[])
 assert.deepEqual(errors,[])
})
test('Q02 • Excel đọc lại, ảnh in, chuyển Studio và xuất tệp',async t=>{
 const {p,ctx,errors}=await open(b,s.url,1366,1)
 t.after(()=>ctx.close())
 await ctx.route('https://cdn.sheetjs.com/**',r=>r.fulfill({path:require.resolve('xlsx/dist/xlsx.full.min.js'),contentType:'application/javascript'}))
 await p.evaluate(()=>{
   const decks=loadArr(KEYS.decks)
   decks[0].questions=decks[0].questions.slice(0,5).map((q,i)=>({...q,text:'Bài '+(i+1)+' · 学校 · 2 + 2 = ?',time:30,explanation:'Lời giải mẫu'}))
   localStorage.setItem(KEYS.decks,JSON.stringify(decks))
   localStorage.setItem(KEYS.subs,JSON.stringify({'test@example.test':{tier:'silver',expires:Date.now()+86400000}}))
 })
 await p.goto(s.url,{waitUntil:'networkidle'})
 const dl=p.waitForEvent('download')
 await p.click('#deckList [data-action=export-xlsx]')
 const data=fs.readFileSync(await (await dl).path())
 const wb=xlsx.read(data,{type:'buffer'})
 const rows=xlsx.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1})
 assert.equal(rows.length,6)
 assert.ok(rows.slice(1).every(row=>String(row[7])==='1'&&row[0].includes('学校')))
 await p.click('#importBtn')
 await p.setInputFiles('#importFile',{name:'Mẫu.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:data})
 await p.click('#importConfirm')
 const [original,imported]=await p.evaluate(()=>loadArr(KEYS.decks))
 const view=d=>d.questions.map(q=>[q.text,q.options,q.correct,q.explanation,q.time])
 assert.deepEqual(view(original),view(imported))
 await p.evaluate(()=>window.print=()=>window.called=true)
 for(const mode of ['student','teacher']){
   await p.click('#deckList [data-action=pdf]')
   await p.check('input[name=pdfMode][value='+mode+']')
   await p.evaluate(()=>window.called=false)
   await p.click('#pdfPrintBtn')
   await p.waitForFunction(()=>window.called)
   const sheet=await p.textContent('#printSheet')
   assert.equal(sheet.includes('Lời giải mẫu'),mode==='teacher')
   const bytes=await p.pdf({format:'A4',printBackground:true})
   assert.equal(bytes.subarray(0,4).toString(),'%PDF')
   if(process.env.TUTOR_REPORT)fs.writeFileSync(process.env.TUTOR_REPORT+'/'+mode+'.pdf',bytes)
 }
 await p.goto(s.url+'/creator-studio',{waitUntil:'networkidle'})
 await act(p,'import-deck')
 await act(p,'save-quiz')
 const [quiz]=await p.evaluate(()=>loadArr(KEYS.quizzes))
 assert.deepEqual(view(quiz),view(original))
 assert.deepEqual(errors,[])
})
test('Q04 • đề rỗng, đáp án sai, thiếu câu, thiếu ý, kiểu lạ, ảnh hỏng, giữ kho',async t=>{
 const {p,ctx,errors}=await open(b,s.url,390)
 t.after(()=>ctx.close())
 await p.goto(s.url,{waitUntil:'networkidle'})
 await p.tap('#importBtn')
 const ok={id:'q',type:'single',text:'Mẫu',options:['x','y'],correct:[0]}
 const invalid=[[],...[{text:''},{correct:[]},{correct:[0,1]},{correct:[2]},{correct:[0,0]},{type:'unknown'},{qType:'TF_GROUP',tfStatements:[{key:'a',text:'X'}],tfAnswers:{}},{image:'data:image/png;base64,dGVzdA=='},{image:'http://'}].map(x=>[Object.assign({},ok,x)])]
 for(const [i,questions] of invalid.entries()){
   await p.setInputFiles('#importFile',{name:'x'+i+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({questions}))})
   await p.waitForFunction(()=>state.importResult!==null)
   assert.equal(await p.isDisabled('#importConfirm'),true,'case '+i)
   assert.match(await p.innerText('#importPreview'),i?/Câu 1/:/câu hỏi/i)
 }
 assert.deepEqual(await p.evaluate(()=>loadArr(KEYS.decks)),[])
 assert.deepEqual(errors,[])
})

test('Converter • PDF quét 13 trang giữ cả trang cuối',async t=>{
 const {ctx,p,errors}=await open(b,s.url,390)
 t.after(()=>ctx.close())
 await p.evaluate(()=>{const u=JSON.parse(localStorage[KEYS.auth]);u.credential='teacher';localStorage[KEYS.auth]=JSON.stringify(u)})
 await p.goto(s.url+'/converter',{waitUntil:'networkidle'})
 await p.evaluate(()=>{
   window.pdfjsLib={getDocument:()=>({promise:Promise.resolve({
     numPages:13,getPage:async n=>({
       getTextContent:async()=>({items:[]}),getViewport:()=>({width:40,height:40}),
       render:({canvasContext:c})=>({promise:Promise.resolve(c.fillText(String(n),5,20))})
     })
   })})}
 })
 let images=0,requests=0
 await p.route('**/api/ai/proxy',r=>{
   const req=r.request().postDataJSON()
   images+=req.contents[0].parts.filter(x=>x.inlineData?.mimeType==='image/jpeg').length
   const content='### Câu 1 [MCQ]\nMẫu '+(++requests)+'\nA. X\nB. Y\nĐáp án: B\nGiải thích: gợi ý\n'
   return r.fulfill({contentType:'text/event-stream',headers:{'X-AI-Provider':'openai'},body:'data: '+JSON.stringify({choices:[{delta:{content}}]})+'\n\ndata: [DONE]\n'})
 })
 await p.setInputFiles('#convUnifiedInput',{name:'sample.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\n% synthetic fixture\n%%EOF')})
 await p.waitForSelector('.conv-q-item')
 await p.click('#convSmartRunBtn')
 await p.waitForFunction(()=>!document.querySelector('[data-cact=stop-ai]') && UETConverter.getValidQuestions().length>0)
 assert.equal(images,13)
 assert.equal(requests,7)
 assert.deepEqual(errors,[])
})
