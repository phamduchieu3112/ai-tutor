const {test}=require('node:test'),assert=require('node:assert/strict')
const {launch,open}=require('./browser')
test('100 seed • ID, lựa chọn cuối, chặng, NFC/NFD, lưu và đọc',async t=>{
 const s=await require('../scripts/isolated').start()
 t.after(()=>s.stop())
 const b=await launch()
 t.after(()=>b.close())
 const {p,errors}=await open(b,s.url)
 const report=await p.evaluate(()=>{
   const sizes=[1,49,50,51,99,100,101],groups={}
   for(let seed=1;seed<=100;seed++){
     let x=seed
     const rng=()=>((x=Math.imul(1664525,x)+1013904223>>>0)/4294967296)
     const n=sizes[seed%sizes.length]
     groups[n]=(groups[n]||0)+1
     const items=Array.from({length:n},(_,i)=>({id:'q'+i,text:'Đề'.normalize(seed%2?'NFD':'NFC'),type:'single',options:['A','B','A'],optionIds:['x'+i,'y'+i,'z'+i],correct:[2]}))
     const shuffled=shuffleArray(items,rng).map(q=>QuizCore.prepare(q,a=>shuffleArray(a,rng)))
     const {size,totalSessions}=describeSessions(n,50)
     const chunks=Array.from({length:totalSessions},(_,i)=>shuffled.slice(i*size,(i+1)*size))
     localStorage.setItem('stress',JSON.stringify(chunks))
     const saved=JSON.parse(localStorage.stress)
     if(saved.length!==Math.ceil(n/50)||!saved.at(-1).length||saved.flat().length!==n)throw Error('chặng '+seed)
     const map=new Map(saved.flat().map(q=>[q.id,q]))
     for(const item of items){
       const q=map.get(item.id)
       if(!q||q.text!==item.text||q.optionIds[q.correct[0]]!==item.optionIds[2]||
          q.optionIds.some((id,i)=>q.options[i]!==item.options[item.optionIds.indexOf(id)])||
          QuizCore.grade(q,[item.optionIds[2]]).status!=='correct'||QuizCore.grade(q,[item.optionIds[0]]).status!=='wrong')throw Error('seed '+seed+' '+item.id)
     }
   }
   return groups
 })
 console.log(report)
 assert.deepEqual(errors,[])
})
for(const width of [1366,390])test('stress nhập đề '+width,async t=>{
 const s=await require('../scripts/isolated').start()
 t.after(()=>s.stop())
 const b=await launch()
 t.after(()=>b.close())
 const {p,ctx,errors}=await open(b,s.url,width)
 const act=async a=>{
   const item=p.locator('[data-sact="'+a+'"]').first()
   if(width===390)await item.tap()
   else await item.click()
 }
 await p.goto(s.url,{waitUntil:'networkidle'})
 await p.click('#importBtn')
 await p.setInputFiles('#importFile',{name:'deck.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(require('./legacy.json').exam_sets[0]))})
 await p.click('#importConfirm')
 await p.goto(s.url+'/creator-studio',{waitUntil:'networkidle'})
 await act('import-deck')
 await act('save-quiz')
 await p.waitForSelector('#studioSaveState:not(:empty)')
 await p.close()
 const g=await ctx.newPage()
 g.setDefaultTimeout(5000)
 g.on('pageerror',e=>errors.push(e.message))
 g.on('requestfailed',r=>errors.push(r.failure().errorText))
 g.on('response',r=>{if(r.status()>=400)errors.push(r.status())})
 g.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await g.goto(s.url+'/creator-studio',{waitUntil:'networkidle',timeout:15000})
 for(const a of ['play-saved','start-play','pick-opt','next-q']){
   const el=g.locator('[data-sact="'+a+'"]').first()
   if(width===390)await el.tap()
   else await el.click()
 }
 assert.match(await g.innerText('#academicScore'),/10.00/)
 assert.deepEqual(errors,[])
})
