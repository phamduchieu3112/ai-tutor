const {test,before,after}=require('node:test'),assert=require('node:assert/strict')
const {launch,open}=require('./browser')
const {start}=require('../scripts/isolated')
let b,s
before(async()=>{s=await start();b=await launch()})
after(async()=>{await b?.close();await s?.stop()})
test('Q05 • hai hồ sơ, máy B sửa offline, conflict 409, giữ cả hai và đồng bộ lại',async t=>{
 const profiles=[]
 const unexpected=[]
 const failures=[]
 let conflict=0
 for(const name of ['A','B']){
  const ctx=await b.newContext({serviceWorkers:'block'})
  t.after(()=>ctx.close())
  const p=await ctx.newPage()
  p.setDefaultTimeout(5000)
  p.setDefaultNavigationTimeout(15000)
  await ctx.route('**/*',r=>{
    const u=new URL(r.request().url())
    if(u.origin!==s.url)return r.fulfill({body:''})
    return r.continue()
  })
  p.on('pageerror',e=>unexpected.push(e.message))
  p.on('response',r=>{
    if(r.status()===409&&r.url().endsWith('/api/cloud/sync')&&name==='B')conflict++
    else if(r.status()>=400)unexpected.push([r.url(),r.status()])
  })
  p.on('console',m=>{if(m.type()==='error'&&!/409|ERR_INTERNET_DISCONNECTED/.test(m.text()))unexpected.push(m.text())})
  p.on('requestfailed',r=>failures.push([name,new URL(r.url()).pathname]))
  await p.goto(s.url,{waitUntil:'networkidle'})
  await p.evaluate(()=>{localStorage.uet_master_auth=JSON.stringify({email:'teacher@example.test',name:'Demo',uid:'demo',credential:'teacher',exp:Math.floor(Date.now()/1000)+3600})})
  await p.goto(s.url+'/creator-studio',{waitUntil:'networkidle'})
  profiles.push(p)
 }
 const [a,c]=profiles
 const set=(p,title)=>p.evaluate(title=>localStorage.setItem(storageKey(KEYS.quizzes),JSON.stringify([{id:'shared',title,revision:crypto.randomUUID(),questions:[{id:'q',type:'single',text:title,options:['a','b'],correct:[1]}]}])),title)
 const push=p=>p.evaluate(()=>UETCloud.cloudStorageService.push())
 const pull=p=>p.evaluate(()=>UETCloud.cloudStorageService.pull())
 const items=p=>p.evaluate(()=>loadArr(KEYS.quizzes))
 await set(a,'Chung')
 assert.ok((await push(a)).ok)
 await pull(c)
 assert.equal((await items(c))[0].title,'Chung')
 await c.context().setOffline(true)
 await set(c,'Máy B 日本語')
 assert.equal((await push(c)).ok,false)
 await set(a,'Máy A')
 assert.ok((await push(a)).ok)
 await c.context().setOffline(false)
 assert.equal((await push(c)).status,409)
 assert.equal(conflict,1)
 await pull(c)
 await pull(c)
 const both=await items(c)
 assert.equal(both.length,2)
 assert.deepEqual(both.map(q=>q.questions[0].text).sort(),['Máy A','Máy B 日本語'])
 assert.equal(new Set(both.map(x=>x.id)).size,2)
 assert.ok((await push(c)).ok)
 await a.reload({waitUntil:'networkidle'})
 assert.equal((await items(a)).length,2)
 assert.deepEqual(failures,[['B','/api/cloud/sync']])
 assert.deepEqual(unexpected,[])
})
test('Q05 Q12 • dry run, replace thiếu trường, lỗi giữa chừng, khôi phục lặp và lịch sử cùng giờ',async t=>{
 const {p,ctx,errors}=await open(b,s.url,1366,1)
 t.after(()=>ctx.close())
 const result=await p.evaluate(legacy=>{
  const {buildBackupPayload:backup,applyBackupPayload:restore}=UETCloud
  const apply=(obj,mode)=>restore(obj,mode,{skipScheduleSync:true})
  const history=['a','b'].map(attemptId=>({date:'2026-01-01',deckId:'0',attemptId,score:6.7}))
  saveJSON(KEYS.history,[history[0]],true)
  const original=backup()
  const valid=apply({...legacy,quiz_history:history},'merge')
  const copy=backup()
  const invalid=apply({exam_sets:'bad',studio_quizzes:[]},'replace')
  const damaged=apply({exam_sets:[{id:'bad',questions:[null]}]},'replace')
  apply({pins:['sample']},'replace')
  const partial=backup()
  const orig=Storage.prototype.setItem
  let fault=false
  Storage.prototype.setItem=function(k,v){
    if(k===storageKey(KEYS.quizzes)&&!fault){fault=true;throw Error('quota')}
    return orig.call(this,k,v)
  }
  const failed=apply(original,'replace')
  Storage.prototype.setItem=orig
  const after=backup()
  const rollback=apply(original,'replace')
  const recovered=backup()
  const second=apply(original,'replace')
  return {valid,invalid,damaged,failed,rollback,second,history:copy.quiz_history.map(x=>x.attemptId),decks:[original,copy,partial,after,recovered,backup()].map(x=>x.exam_sets.length),pins:partial.pins}
 },require('./legacy.json'))
 assert.deepEqual(result,{valid:true,invalid:false,damaged:false,failed:false,rollback:true,second:true,history:['a','b'],decks:[1,2,2,2,1,1],pins:['sample']})
 assert.deepEqual(errors,[])
})

test('Q05 • lịch ôn lỗi không ghi một phần khi bật hoặc tắt',async t=>{
 const {p,ctx,errors}=await open(b,s.url,390,1)
 t.after(()=>ctx.close())
 await p.goto(s.url,{waitUntil:'networkidle'})
 const checked=await p.evaluate(()=>{
   const key=adaptiveKey('events')
   const a={id:'a',at:42,status:'wrong',session:'s',deck:'d0',revision:0,question:'q0'}
   const restore=(events,mode)=>UETCloud.applyBackupPayload({adaptive_events:events,pins:['new']},mode,{silent:true,skipScheduleSync:true})
   const bad=[null,{...a,id:undefined},{...a,id:42},{...a,id:' '},{...a,at:'42'},{...a,at:null}]
   let count=0
   for(const enabled of [false,true]){
     saveJSON(adaptiveKey('enabled'),enabled,true)
     for(const mode of ['merge','replace']){
       for(const row of bad){
         const before=JSON.stringify(localStorage)
         if(restore([a,row],mode)!==false || before!==JSON.stringify(localStorage))throw Error('Ghi bản lỗi')
         count++
       }
       const events=[{...a,id:'b',at:50},a,a]
       if(!restore(events,mode)||AdaptiveReview.fold(loadArr(key)).size!==1)throw Error('Lịch hợp lệ')
     }
   }
   saveJSON(key,[a,...bad],true)
   return count
 })
 assert.equal(checked,24)
 await p.reload({waitUntil:'networkidle'})
 for(const minutes of ['10','15','5']){
   await p.selectOption('#dailyMinutes',minutes)
   assert.match(await p.textContent('#dailyInfo'),new RegExp('· '+minutes+' câu trong phiên'))
 }
 assert.equal(await p.evaluate(()=>loadArr(adaptiveKey('events')).length),7)
 assert.deepEqual(errors,[])
})

test('Q10 • lưu ngay một bản khi giao bài, không đồng bộ nhầm tài khoản',async t=>{
 const {p,ctx,errors,puts}=await open(b,s.url,1366,1)
 t.after(()=>ctx.close())
 const result=await p.evaluate(async()=>{
   const cloud=UETCloud.cloudStorageService
   const owner=state.user.email
   const assignment={id:'sample',code:'TESTA'}
   saveJSON('uet_lms_assignments',[assignment])
   cloud.scheduleSync()
   const first=await cloud.flushScheduled()
   const second=await cloud.flushScheduled()
   cloud.scheduleSync()
   state.user.email='second@example.test'
   const other=await cloud.flushScheduled()
   state.user.email=owner
   return [first?.ok,!!second,!!other]
 })
 assert.deepEqual(result,[true,false,false])
 assert.equal(puts.length,1)
 assert.equal(puts[0].lms_assignments[0].code,'TESTA')
 assert.deepEqual(errors,[])
})

test('Q10 • phiên LMS refresh object mới, A→B→A, trùng email khác uid, lưu nhanh và thử lại',async t=>{
 const {p,ctx,errors}=await open(b,s.url,1366,1)
 t.after(()=>ctx.close())
 const res=await p.evaluate(async()=>{
   const origFetch=window.fetch
   const calls=[]
   let failNextPost=false
   let putDelay=null
   let postDelay=null
   window.fetch=async(url,opts={})=>{
     const method=(opts.method||'GET').toUpperCase()
     if(url==='/api/cloud/sync' && method==='PUT'){
       calls.push({kind:'PUT',auth:opts.headers?.Authorization||'',email:opts.headers?.['X-User-Email']||''})
       if(putDelay)await putDelay
       const body=JSON.parse(opts.body)
       return Response.json({ok:true,revision:(body.revision||0)+1})
     }
     if(url==='/api/lms/assignments/sync' && method==='POST'){
       const body=JSON.parse(opts.body)
       calls.push({kind:'POST',auth:opts.headers?.Authorization||'',codes:(body.assignments||[]).map(a=>a.code)})
       if(postDelay)await postDelay
       if(failNextPost){failNextPost=false;return Response.json({error:'fail'},{status:503})}
       return Response.json({ok:true,revoked:[],submissions:[]})
     }
     return origFetch(url,opts)
   }
   const cloud=UETCloud.cloudStorageService
   const waitTick=()=>new Promise(r=>setTimeout(r,30))

   // 1) Same-session token refresh with a NEW state.user object -> must succeed (1 PUT then 1 POST)
   UET.refreshUserSession({uid:'demo',email:'test@example.test',name:'Demo',credential:'tok-1',exp:Math.floor(Date.now()/1000)+3600})
   const stamp1=UET.getSessionStamp()
   UET.refreshUserSession({uid:'demo',email:'test@example.test',name:'Demo',credential:'tok-2',exp:Math.floor(Date.now()/1000)+3600})
   const sameAfterRefresh=UET.isSameSession(stamp1)
   cloud.scheduleSync()
   window.UETLms.saveAssignments([{id:'a1',code:'C1',title:'Bài 1'}],false)
   await waitTick()
   const refreshOrder=calls.map(c=>c.kind+':'+c.auth)

   // 2) Rapid multiple saves -> only latest publishes
   calls.length=0
   let releasePut
   putDelay=new Promise(r=>{releasePut=r})
   cloud.scheduleSync()
   window.UETLms.saveAssignments([{id:'a1',code:'R1',title:'R1'}],false)
   window.UETLms.saveAssignments([{id:'a1',code:'R2',title:'R2'}],false)
   releasePut()
   putDelay=null
   await waitTick()
   const rapidPosts=calls.filter(c=>c.kind==='POST').map(c=>c.codes.join(','))

   // 3) Same email with DIFFERENT uid -> blocked as distinct principal
   calls.length=0
   let releasePut2
   putDelay=new Promise(r=>{releasePut2=r})
   cloud.scheduleSync()
   const stampBeforeUid=UET.getSessionStamp()
   state.user={uid:'other-uid',email:'test@example.test',name:'Other',credential:'tok-other',exp:Math.floor(Date.now()/1000)+3600}
   const sameAfterUid=UET.isSameSession(stampBeforeUid)
   releasePut2()
   putDelay=null
   const staleFlush=await cloud.flushScheduled()

   // 4) Switch A -> B -> A increments sessionGen so old A request cannot borrow B or resurrect
   state.user={uid:'uid-a',email:'a@example.test',name:'A',credential:'tok-a1',exp:Math.floor(Date.now()/1000)+3600}
   state.sessionGen=(state.sessionGen||0)+1
   const genA1=UET.getSessionStamp()
   state.sessionGen++
   state.user={uid:'uid-b',email:'b@example.test',name:'B',credential:'tok-b',exp:Math.floor(Date.now()/1000)+3600}
   const sameDuringB=UET.isSameSession(genA1)
   state.sessionGen++
   state.user={uid:'uid-a',email:'a@example.test',name:'A',credential:'tok-a2',exp:Math.floor(Date.now()/1000)+3600}
   const sameBackToA=UET.isSameSession(genA1)

   // 5) Cloud error preserves local assignments and allows immediate retry
   calls.length=0
   failNextPost=true
   window.UETLms.saveAssignments([{id:'a1',code:'RETRY1',title:'Retry'}],false)
   await waitTick()
   const localAfterFail=loadArr('uet_lms_assignments').map(a=>a.code)
   await window.UETLms.syncAssignmentsToCloud(null,false)
   const retryPosts=calls.filter(c=>c.kind==='POST').length

   window.fetch=origFetch
   return {sameAfterRefresh,refreshOrder,rapidPosts,sameAfterUid,staleFlushOk:!!staleFlush?.ok,sameDuringB,sameBackToA,localAfterFail,retryPosts}
 })
 assert.equal(res.sameAfterRefresh,true)
 assert.deepEqual(res.refreshOrder,['PUT:Bearer tok-2','POST:Bearer tok-2'])
 assert.deepEqual(res.rapidPosts,['R2'])
 assert.equal(res.sameAfterUid,false)
 assert.equal(res.staleFlushOk,false)
 assert.equal(res.sameDuringB,false)
 assert.equal(res.sameBackToA,false)
 assert.deepEqual(res.localAfterFail,['RETRY1'])
 assert.equal(res.retryPosts,2)
 assert.deepEqual(errors,[])
})
