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
