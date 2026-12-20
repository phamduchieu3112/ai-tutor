const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
const {start}=require('../scripts/isolated')
test('Q11 • ghi lỗi, mất ACK, 2001 và restart',async t=>{
 let s=await start()
 t.after(()=>s.stop())
 const submit=async(path,data)=>{
   const r=await fetch(s.url+'/api/lms/'+path,{method:'POST',headers:{Authorization:'Bearer teacher'},body:JSON.stringify(data)})
   return {...await r.json(),http:r.status}
 }
 const quizSnapshot=require('./legacy.json').exam_sets[0]
 const assignment={id:'class',code:'CLASS',quizSnapshot,assignedStudents:[{id:'s',pin:'1234'}]}
 const file=s.dir+'/data/db.json'
 fs.mkdirSync(s.dir+'/data',{recursive:true})
 fs.writeFileSync(file,JSON.stringify({lmsSubmissions:Array.from({length:2000},(_,i)=>({id:'old'+i,score10:6.7}))}))
 assert.equal((await submit('assignments/sync',{assignment})).http,200)
 const input={code:'CLASS',studentId:'s',pin:'1234',attemptId:crypto.randomUUID()}
 const ticket=await submit('verify-pin',input)
 const payload={...input,snapshotHash:ticket.snapshotHash,answers:{a:[0]}}
 const initial=fs.readFileSync(file)
 fs.writeFileSync(file,'{')
 assert.equal((await submit('public-submit',payload)).http,500)
 assert.equal(fs.readFileSync(file,'utf8'),'{')
 fs.writeFileSync(file,initial)
 const response=await fetch(s.url+'/api/lms/public-submit',{method:'POST',body:JSON.stringify(payload)})
 await response.body.cancel()
 await s.stop()
 s=await start(s.dir)
 const ack=await submit('public-submit',payload)
 assert.equal(ack.submission.score10,10)
 const rows=JSON.parse(fs.readFileSync(file)).lmsSubmissions
 assert.equal(rows.length,2001)
 assert.equal(rows[0].id,'old0')
 assert.equal(rows.at(-1).id,ack.submission.id)
})
test('Q05 • cloud révision et conflit',async t=>{
 const s=await start()
 t.after(()=>s.stop())
 const put=revision=>fetch(s.url+'/api/cloud/sync',{method:'PUT',headers:{Authorization:'Bearer teacher'},body:JSON.stringify({...require('./legacy.json'),revision})})
 const pair=await Promise.all([put(0),put(0)])
 assert.deepEqual(pair.map(r=>r.status).sort(),[200,409])
 assert.equal((await (await put(1)).json()).revision,2)
 assert.equal((await fetch(s.url+'/api/cloud/sync')).status,401)
})
