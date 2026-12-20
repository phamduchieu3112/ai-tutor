const {launch,open}=require('../tests/browser')
const dir=process.env.TUTOR_REPORT||'docs/upgrade/screens'
require('node:fs').mkdirSync(dir,{recursive:true})
;(async()=>{
const b=await launch(),s=await require('../scripts/isolated').start()
try{
const {p,errors}=await open(b,s.url,1366,5)
await p.evaluate(()=>{
const questions=JSON.parse(localStorage.uet_master_decks)[0].questions.map(q=>({...q,deckId:'d0',origId:q.id}))
const submitted={},answers={}
for(let i=0;i<12;i++){submitted[i]=true;answers[i]=[0]}
localStorage.setItem(KEYS.progress,JSON.stringify({d0:{sessionQuestions:questions,currentIndex:12,answers,submitted,flags:{4:true},savedAt:Date.now()}}))
})
const sizes=[[320,640],[390,844],[768,1024],[1024,768],[1366,860]]
for(const theme of ['light','dark']){
await p.evaluate(theme=>localStorage.setItem(KEYS.theme,JSON.stringify(theme)),theme)
await p.goto(s.url,{waitUntil:'networkidle'})
for(const stage of ['home','study']){
 if(stage==='study')await p.locator('#deckList [data-action="practice"]').first().click()
 for(const [width,height] of sizes){
 await p.setViewportSize({width,height})
 await p.evaluate(()=>{window.scrollTo(0,0);return new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})
 const positions=await p.evaluate(stage=>[document.documentElement.scrollWidth,...[...document.querySelectorAll(stage==='home'?'#resumeNow,#deckList [data-action="practice"]':'#optionsList button,#nextBtn')].slice(0,5).map(x=>Math.round(x.getBoundingClientRect().bottom))],stage)
 console.log(theme,stage,width,positions)
 if(positions[0]>width || positions.length<2 || width===390 && (stage==='home'?positions[1]:positions.at(-1))>height) throw Error('Bố cục '+width)
 if(width===390||width===1366)await p.screenshot({path:dir+'/after-'+stage+'-'+theme+'-'+width+'.png',animations:'disabled'})
 }
}
}
const overflows=[]
for(const theme of ['light','dark']){
 await p.evaluate(theme=>localStorage.setItem(KEYS.theme,JSON.stringify(theme)),theme)
 await p.goto(s.url,{waitUntil:'networkidle'})
 for(const route of ['creator-studio','creator-studio/students','creator-studio/assignments','creator-studio/gradebook','converter','vocab','flashcards','mistakes','profile','pricing','api-settings','api-guide','backup']){
   await p.evaluate(async route=>{await navigateTo('/'+route);window.scrollTo(0,0)},route)
   for(const [width,height] of sizes){
     await p.setViewportSize({width,height})
     const [w,path]=await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r([document.documentElement.scrollWidth,location.pathname])))))
     if(w>width||path!=='/'+route)overflows.push({route,theme,width,w,path})
     if(theme==='light'&&[390,1366].includes(width))await p.screenshot({path:dir+'/view-'+route.replace('/','-')+'-'+width+'.png',animations:'disabled'})
   }
 }
}
console.log({overflows,errors})
require('node:assert/strict').deepEqual(overflows,[])
require('node:assert/strict').deepEqual(errors,[])
}finally{await s.stop();await b.close()}
})()
