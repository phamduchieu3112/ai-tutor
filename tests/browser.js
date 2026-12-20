const {chromium}=require('playwright')
const launch=()=>chromium.launch({channel:'chrome'})
async function open(browser,url,width=1366,count=0,backup=null){
 const ctx=await browser.newContext({viewport:{width,height:width===390?844:860},hasTouch:width<500,serviceWorkers:'block'})
 const p=await ctx.newPage(),errors=[],puts=[]
 p.setDefaultTimeout(5000)
 p.setDefaultNavigationTimeout(15000)
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,120))})
 p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname)})
 p.on('requestfailed',r=>errors.push(r.failure().errorText+' '+new URL(r.url()).pathname))
 await ctx.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url())
   if(u.origin!==url)return r.fulfill({status:200,contentType:req.resourceType()==='stylesheet'?'text/css':'application/javascript',body:''})
   if(u.pathname.startsWith('/api/')){
     if(req.method()==='PUT'){puts.push(req.postDataJSON());return r.fulfill({json:{ok:true,revision:(req.postDataJSON().revision||0)+1}})}
     return r.fulfill({json:{ok:true,data:u.pathname==='/api/cloud/sync'?backup:null}})
   }
   return r.continue()
 })
 await p.goto(url,{waitUntil:"networkidle"})
 await p.evaluate(n=>{
   const user={email:'test@example.test',name:'Demo',uid:'demo',exp:Math.floor(Date.now()/1000)+3600}
   localStorage.setItem(KEYS.auth,JSON.stringify(user))
   const decks=Array.from({length:n},(_,i)=>({id:'d'+i,title:'Toán '+i,questions:Array.from({length:30},(_,k)=>({id:'q'+k,text:'2 + 2 = ?',options:['4','3','1','2'],correct:[0],type:'single'}))}))
   localStorage.setItem(KEYS.decks,JSON.stringify(decks))
 },count)
 await p.goto(url+'/creator-studio',{waitUntil:'networkidle'})
 await p.waitForFunction(()=>window.__aiTutorInitDone===true&&typeof Features!=='undefined'&&Features.ready('studio'))
 return {p,ctx,errors,puts}
}
module.exports={launch,open}
