const {test}=require('node:test'), assert=require('node:assert/strict')
const {start}=require('../scripts/isolated')
const fs=require('node:fs')
const questions=[
 {type:'single',options:['A','B'],correct:[1]},
 {type:'multiple',options:['A','B','C'],correct:[0,2]},
 {qType:'TF_GROUP',tfStatements:[{key:'a',text:'A'}],tfAnswers:{a:true}},
 {qType:'SHORT_ANSWER',answerText:'1/2'},
 {qType:'ORDERING',options:['B','A'],optionIds:['b','a'],order:['a','b']},
 {qType:'ESSAY'}
].map((q,i)=>({...q,id:'q'+i,text:'Câu '+i}))
function assignment(code,n=2){
 return {id:'id'+code,code,title:code,quizSnapshot:{questions},maxAttempts:1,
 assignedStudents:Array.from({length:n},(_,i)=>({id:'s'+i,fullName:'Demo '+i,pin:'4587',parentEmail:'demo@example.test'}))}
}
const answers={q0:[1],q1:[2,0],q2:{a:false},q3:'',q4:['a','b'],q5:'Viết'}
const post=async(s,path,body,auth='teacher',ip=1)=>{
 const res=await fetch(s.url+'/api/lms/'+path,{method:'POST',headers:{Authorization:'Bearer '+auth,'X-Forwarded-For':'192.0.2.'+ip,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)})
 return {...await res.json(),http:res.status}
}
const db=s=>JSON.parse(fs.readFileSync(s.dir+'/data/db.json'))
test('Q10 Q11 Q12 • snapshot, PIN, ACK, restart, chấm tay RULE-RESULT',async t=>{
 let s=await start()
 t.after(()=>s.stop())
 const a=assignment('TESTA')
 const sync=assignment=>post(s,'assignments/sync',{assignment})
 assert.equal((await sync(a)).http,200)
 const hash=db(s).lmsAssignments.TESTA.snapshotHash
 const data={code:a.code,studentId:'s0',pin:'4587',attemptId:crypto.randomUUID()}
 const begin=await post(s,'verify-pin',data)
 const payload={...data,snapshotHash:hash,answers}
 const [x,y]=await Promise.all([post(s,'public-submit',payload),post(s,'public-submit',payload)])
 assert.equal(x.http,200)
 assert.equal(y.http,200)
 assert.equal(db(s).lmsSubmissions.length,1)
 assert.equal(x.submission.id,y.submission.id)
 assert.equal(hash.length,64)
 assert.equal(begin.snapshotHash,hash)
 assert.equal(x.submission.totals.earned,'3')
 assert.equal(x.submission.totals.max,'5')
 assert.equal(x.submission.score10,null)
 assert.equal((await post(s,'public-submit',{...payload,answers:{}})).http,409)
 assert.equal((await post(s,'public-submit',{...payload,attemptId:crypto.randomUUID()})).code,'MAX_ATTEMPTS_REACHED')
 assert.equal((await post(s,'public-submit',{...payload,pin:'wrong'})).http,401)
 const b=structuredClone(a);b.quizSnapshot.questions[0].correct=[0]
 assert.equal((await sync(b)).http,409)
 assert.equal((await sync({...b,id:'idB',code:'TESTB'})).http,200)
 assert.equal(db(s).lmsAssignments.TESTA.snapshotHash,hash)
 await s.stop();s=await start(s.dir)
 assert.equal((await post(s,'public-submit',payload)).submission.id,x.submission.id)
 assert.equal(db(s).lmsSubmissions.length,1)
 const mark={id:x.submission.id,qId:'q5',percent:100}
 assert.equal((await post(s,'grade',mark,'other')).http,403)
 assert.equal((await post(s,'grade',mark)).submission.score10,6.67)
 assert.equal((await post(s,'grade',mark)).submission.score10,6.67)
 assert.equal(db(s).lmsSubmissions[0].changes.length,1)
 assert.equal(Object.keys(db(s).lmsOutbox).length,1)
 assert.equal(db(s).lmsOutbox[x.submission.id].state,'sent')
})
test('Q11 tải file 2/10/25/50 • đối chiếu ID sau restart',async t=>{
 let s=await start()
 t.after(()=>s.stop())
 const ids=[]
 for(const n of [2,10,25,50]){
   const a=assignment('LOAD'+n,n)
   assert.equal((await post(s,'assignments/sync',{assignment:a})).http,200)
   const times=[]
   await Promise.all(a.assignedStudents.map(async(st,i)=>{
      const data={code:a.code,studentId:st.id,pin:st.pin,attemptId:crypto.randomUUID()}
      const begin=await post(s,'verify-pin',data,'student',i+1)
      assert.equal(begin.http,200)
      const start=performance.now()
      const out=await post(s,'public-submit',{...data,answers,snapshotHash:begin.snapshotHash},'student',i+1)
      times.push(performance.now()-start)
      assert.equal(out.http,200)
      ids.push(out.submission.id)
   }))
   times.sort((a,b)=>a-b)
   console.log({n,p50:times[Math.ceil(n*.5)-1],p95:times[Math.ceil(n*.95)-1]})
 }
 await s.stop();s=await start(s.dir)
 assert.equal(new Set(ids).size,87)
 assert.deepEqual(db(s).lmsSubmissions.map(x=>x.id).sort(),ids.sort())
})

test('Q11 • hạn -1, đúng mốc, +1, chỉ nhận nháp trước hạn',async t=>{
 const s=await start()
 t.after(()=>s.stop())
 const end=Date.parse(process.env.TUTOR_SEED?'2028-02-29T17:00Z':'2027-01-31T17:00Z')
 const tick=ms=>fs.writeFileSync(s.dir+'/clock.txt',String(end+ms))
 for(const [i,delay] of [-1,0,1,1].entries()){
   tick(-60000)
   const a={...assignment('EDGE'+i),deadline:new Date(end).toISOString(),revealMode:'after_deadline'}
   assert.equal((await post(s,'assignments/sync',{assignment:a})).http,200)
   const data={code:a.code,studentId:'s0',pin:'4587',attemptId:crypto.randomUUID()}
   const ticket=await post(s,'verify-pin',data)
   assert.equal((await post(s,'verify-pin',{...data,attemptId:crypto.randomUUID()})).attemptId,ticket.attemptId)
   const payload={...data,snapshotHash:ticket.snapshotHash,answers}
   if(i===3)assert.equal((await post(s,'draft',{...payload,answers:{q0:[1]}})).http,200)
   tick(delay)
   const out=await post(s,'public-submit',payload)
   if(i===2){assert.equal(out.http,403);continue}
   assert.equal(out.http,200)
   if(i===3){
     assert.equal(out.submission.fromDraft,true)
     assert.equal(out.submission.score10,1.67)
   }else{
     assert.deepEqual(out.submission.records,[])
     tick(5)
     const retry=await post(s,'public-submit',payload)
     assert.equal(retry.submission.id,out.submission.id)
     assert.equal(retry.submission.records.length,6)
   }
 }
})

test('Q05 Q10 • nháp cũ, khôi phục, quyền thu hồi và restart',async t=>{
 let s=await start()
 t.after(()=>s.stop())
 const a=assignment('LIVE')
 const sync=()=>post(s,'assignments/sync',{assignment:a})
 assert.equal((await sync()).http,200)
 const data={code:a.code,studentId:'s0',pin:'4587',attemptId:crypto.randomUUID()}
 const ticket=await post(s,'verify-pin',data)
 const payload={...data,snapshotHash:ticket.snapshotHash,answers}
 assert.equal((await post(s,'draft',payload)).draftRevision,1)
 assert.equal((await post(s,'draft',{...payload,answers:{}})).http,409)
 const b=structuredClone(a)
 b.quizSnapshot.questions[0].correct=[0]
 assert.equal((await post(s,'assignments/sync',{assignment:b})).http,409)
 await s.stop();s=await start(s.dir)
 assert.deepEqual((await post(s,'verify-pin',data)).draft.q0,[1])
 const identity={code:a.code,id:a.id}
 assert.equal((await post(s,'assignments/revoke',identity,'other')).http,403)
 assert.equal((await post(s,'assignments/revoke',identity)).revoked,true)
 assert.deepEqual((await sync()).revoked,[a.id])
 assert.equal((await post(s,'public-submit',payload)).code,'REVOKED')
 assert.equal((await fetch(s.url+'/api/lms/public-assignment?code=LIVE')).status,404)
})

test('Q09 Q11 Q12 • ba lượt, first/highest, thời lượng, hạn lớp và tranh chấp',async t=>{
 const s=await start()
 t.after(()=>s.stop())
 const epoch=Date.parse('2028-02-29T12:00:00Z')
 const tick=ms=>fs.writeFileSync(s.dir+'/clock.txt',String(epoch+ms))
 const req=(action,data)=>post(s,action,data,'teacher',10)
 const a={...assignment('THREE'),maxAttempts:0,scorePolicy:'highest',parentEmailEnabled:false,
   openAt:new Date(epoch).toISOString(),durationMinutes:1,deadline:new Date(epoch+100000).toISOString()}
 a.quizSnapshot.questions=questions.slice(0,5)
 tick(-1)
 assert.equal((await req('assignments/sync',{assignment:a})).http,200)
 const data={code:a.code,studentId:'s0',pin:'4587',attemptId:crypto.randomUUID()}
 assert.equal((await req('verify-pin',data)).code,'NOT_OPEN')
 for(const [i,answers] of [{},{q0:[0],q1:[1],q2:{a:false},q3:'3',q4:['b','a']},{q0:[1],q1:[0,2],q2:{a:true},q3:'1/2',q4:['a','b']}].entries()){
   tick(i*30000)
   data.attemptId=crypto.randomUUID()
   const begin=await req('verify-pin',data)
   assert.equal(begin.attemptNo,i+1)
   assert.equal(begin.end,epoch+Math.min(i*30000+60000,100000))
   const payload={...data,snapshotHash:begin.snapshotHash,answers}
   const pair=await Promise.all([req('public-submit',payload),req('public-submit',{...payload,durationSec:135})])
   assert.equal(pair[0].http,200)
   assert.equal(pair[0].submission.id,pair[1].submission.id)
   assert.equal(pair[0].submission.score10,i===2?10:0)
   assert.equal(pair[0].submission.totals.blank,i===0?5:0)
   assert.equal(pair[0].submission.totals.wrong,i===1?5:0)
   assert.equal((await req('public-submit',{...payload,snapshotHash:'stale'})).http,409)
 }
 const stored=db(s),effective=require('../quiz-core').effective
 assert.equal(stored.lmsSubmissions.length,3)
 assert.equal(effective(stored.lmsSubmissions,'first').attemptNo,1)
 assert.equal(effective(stored.lmsSubmissions,'highest').attemptNo,3)
 assert.equal(Object.keys(stored.lmsOutbox||{}).length,0)
 data.studentId='s1'
 const begin=await req('verify-pin',data)
 const payload={...data,snapshotHash:begin.snapshotHash}
 const outputs=await Promise.all([{},answers].map(answers=>req('public-submit',{...payload,answers})))
 assert.deepEqual(outputs.map(x=>x.http).sort(),[200,409])
 assert.equal(db(s).lmsSubmissions.length,4)
})

