const {launch,open}=require('../tests/browser')
;(async()=>{
const b=await launch(),s=await require('../scripts/isolated').start()
try{
 const {p,errors}=await open(b,s.url,1366,20)
 await p.goto(s.url,{waitUntil:'networkidle'})
 const stats=await p.evaluate(()=>{
  const deck=state.decks[0],base=deck.questions[0]
  const measure=f=>{
    for(let i=0;i<5;i++)f()
    const a=Array.from({length:50},()=>{const t=performance.now();f();return performance.now()-t}).sort((a,b)=>a-b)
    return {samples:50,warmup:5,median:(a[24]+a[25])/2,p95:a[47],max:a[49]}
  }
  const p=Object.fromEntries(state.decks.map(d=>[d.id,{sessionQuestions:Array.from({length:100},(_,i)=>prepareQuestion({...base,id:'q'+i},d.id,false)),submitted:{},flags:{},answers:{}}]))
  localStorage.setItem(KEYS.progress,JSON.stringify(p))
  let reads=0
  const old=Storage.prototype.getItem
  Storage.prototype.getItem=function(k){if(k===KEYS.progress)reads++;return old.call(this,k)}
  renderDeckPanel()
  const progressReads=reads
  Storage.prototype.getItem=old
  const dashboard=measure(renderDeckPanel)
  const exams=[]
  for(const n of [100,500,1000])for(const pct of [0,50,100]){
    deck.questions=Array.from({length:n},(_,i)=>({...base,id:'q'+i}))
    const s={mode:'exam',questions:deck.questions.map(q=>prepareQuestion(q,deck.id,false)),answers:Object.fromEntries(deck.questions.map((q,i)=>[i,i<n*pct/100?[1]:[0]]))}
    const run=()=>{
      const ctx={stats:{attempts:0,correct:0,decks:{}},mistakes:{}}
      s.questions.forEach((q,i)=>recordResult(s,i,ctx))
      if(ctx.stats.correct!==n*(1-pct/100)||Object.keys(ctx.mistakes).length!==n*pct/100)throw Error('Chênh lệch sổ sai')
      JSON.stringify([ctx.stats,ctx.mistakes])
    }
    exams.push({n,pct,...measure(run)})
  }
  return {dashboard,progressReads,exams}
 })
 console.log(JSON.stringify({stats,errors}))
 if(errors.length)process.exitCode=1
}finally{await s.stop();await b.close()}
})()
