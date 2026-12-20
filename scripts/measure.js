const {launch,open}=require('../tests/browser')
;(async()=>{
 const b=await launch(),s=await require('./isolated').start()
 try{
 const errors=[]
 const report={browser:b.version(),cpu:require('os').cpus()[0].model,viewport:'1366x860',errors,measurements:[]}
 for(const n of [100,1000]){
 const {ctx,p,errors:observed}=await open(b,s.url)
 await p.evaluate(n=>localStorage.setItem(KEYS.quizzes,JSON.stringify([{id:'bench',title:'Test',questions:Array.from({length:n},(_,i)=>({id:'q'+i,text:'Câu '+i,options:['A','B'],correct:[0],type:'multiple'}))}])),n)
 await p.goto(s.url+'/creator-studio',{waitUntil:"networkidle"})
 await p.waitForSelector('[data-sact="edit-saved"]')
 const click=a=>p.locator('[data-sact="'+a+'"]').first().click()
 await click('edit-saved')
 await p.evaluate(()=>{
   window.longTasks=[]
   if(PerformanceObserver.supportedEntryTypes.includes("longtask")){
     const o=new PerformanceObserver(list=>window.longTasks.push(...list.getEntries().map(e=>e.duration)))
     o.observe({type:"longtask"})
   }else window.longTasks=null
 })
 const measure=async act=>p.evaluate(async act=>{
 const a=[],sync=[]
 const button=()=>document.querySelector('[data-sact="'+act+'"]')
 const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
 for(let i=0;i<53;i++){
 if(act==='next-q'){document.querySelector('[data-sact="pick-opt"]').click();document.querySelector('[data-sact="submit-multi"]').click()}
 await frame()
 const start=performance.now()
 if(!button())throw Error(act+i+document.body.innerText.slice(-280));button().click()
 const ms=performance.now()-start
 await frame()
 if(i>=3){sync.push(ms);a.push(performance.now()-start)}
 }
 const stats=x=>{x.sort((a,b)=>a-b);return {median:x[24],p95:x[47],max:x[49]}}
 return {act,samples:a.length,frame:stats(a),sync:stats(sync)}
 },act)
 report.measurements.push({n,save:await measure('save-quiz')})
 await click('go-lobby');await p.click('[data-sact=split-mode][data-val=all]');await click('start-play')
 const row=report.measurements.at(-1)
 if(await p.evaluate(()=>JSON.parse(sessionStorage['studio.v1.test@example.test']).play.questions.length)!==n)throw Error('Sai kích thước đề')
 row.pick=await measure('pick-opt')
 await p.locator('[data-sact=pick-opt]').first().click();row.next=await measure('next-q')
 row.longTasks=await p.evaluate(()=>window.longTasks)
 errors.push(...observed);await ctx.close()
 }
 console.log(JSON.stringify(report))
 if(errors.length)process.exitCode=1
 }finally{await b.close();await s.stop()}
})()
