const test=require('node:test'),assert=require('node:assert/strict')
const {start}=require('../scripts/isolated')
async function service(t){
 let s=await start()
 t.after(()=>s.stop())
 return async (path,actor,body,method=body?'POST':'GET')=>{
   if(path==='restart'){await s.stop();s=await start(s.dir);return}
   const headers={'Content-Type':'application/json'}
   if(actor)headers.Authorization=actor.startsWith('Apikey')?actor:'Bearer '+actor
   const r=await fetch(s.url+'/api/'+path,{headers,method,body:JSON.stringify(body)})
   return {http:r.status,...await r.json()}
 }
}
test('Q10 • chia sẻ công khai, riêng tư và thu hồi quyền sau restart',async t=>{
 const req=await service(t),deck=require('./legacy.json').exam_sets[0],code='AIT-1234',path='shares/'+code
 assert.equal((await req('shares','teacher',{deck,code,isPublic:false})).http,201)
 for(const user of [null,'other'])assert.equal((await req(path,user)).http,403)
 assert.deepEqual((await req(path,'teacher')).share.deck.questions,deck.questions)
 assert.equal((await req(path,'other',{isPublic:true},'PATCH')).http,403)
 assert.equal((await req(path,'teacher',{isPublic:true},'PATCH')).http,200)
 await req('restart')
 assert.deepEqual((await req(path)).share.deck.questions,deck.questions)
 assert.equal((await req(path,'teacher',{isPublic:false},'PATCH')).http,200)
 assert.equal((await req(path)).http,403)
})
test('6.1 • admin, voucher, đơn, webhook đồng thời và phát lại sau restart',async t=>{
 const req=await service(t),v={vouchers:[{code:'MOCK',discountPercent:20}]}
 for(const actor of ['other','admin']){
   const status=actor==='admin'?200:403
   assert.equal((await req('admin/users',actor)).http,status)
   assert.equal((await req('admin/vouchers',actor,v,'PUT')).http,status)
 }
 const data={planId:'silver',voucherCode:'MOCK'}
 assert.equal((await req('orders','teacher',{...data,quantity:2})).http,400)
 const {order,http}=await req('orders','teacher',data)
 assert.equal(http,201)
 assert.equal(order.expectedAmount,160000)
 const path='orders/status?code='+order.orderCode
 assert.equal((await req(path,'other')).http,403)
 const tx={content:order.orderCode,transferType:'in',id:'fake-id',accountNumber:require('node:fs').readFileSync('api/index.js','utf8').match(/SEPAY_ACCOUNT_NO = "(\d+)"/)[1],transferAmount:160000}
 const send=(fields={})=>req('webhooks/sepay','Apikey local-only',{...tx,...fields})
 assert.equal((await req('webhooks/sepay','other',tx)).http,401)
 assert.equal((await send({transferAmount:100,id:'low'})).status,'UNDERPAID')
 assert.equal((await req(path,'teacher')).subscription,null)
 const both=await Promise.all([send(),send()])
 assert.equal(both.filter(r=>r.idempotent).length,1)
 const paid=await req(path,'teacher')
 assert.equal(paid.status,'PAID')
 assert.equal(paid.subscription.tier,'silver')
 await req('restart')
 assert.equal((await send()).idempotent,true)
 assert.deepEqual(await req(path,'teacher'),paid)
 const updated=await req('admin/vouchers','admin',v,'PUT')
 assert.equal(updated.vouchers[0].usedCount,1)
 assert.equal((await req('orders','teacher',data)).http,409)
})
