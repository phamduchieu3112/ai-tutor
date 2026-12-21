const {test,before,after}=require('node:test'),assert=require('node:assert/strict')
const {launch,open}=require('./browser')
const {gzipSync}=require('node:zlib'),fs=require('node:fs')
let b,s
before(async()=>{s=await require('../scripts/isolated').start();b=await launch()})
after(async()=>{await b?.close();await s?.stop()})
test('6.1 • tải lần đầu, mở lại, mạng chậm, lỗi module, retry và điều hướng nhanh',async t=>{
 const {ctx,p,errors}=await open(b,s.url)
 t.after(()=>ctx.close())
 const requests=[]
 p.on('request',r=>{if(r.resourceType()==='script'&&r.url().startsWith(s.url))requests.push(new URL(r.url()).pathname)})
 await p.goto(s.url,{waitUntil:'networkidle'})
 assert.ok(!requests.some(x=>/studio|lms|converter|xlsx|digitizer|qrcode|translations/.test(x)))
 let fail=true
 await p.route('**/converter.js*',async r=>{
   if(fail){fail=false;return r.abort('failed')}
   await new Promise(resolve=>setTimeout(resolve,100))
   return r.continue()
 })
 await p.evaluate(()=>navigateTo('/converter'))
 await p.waitForSelector('#moduleStatus button')
 assert.equal(errors.filter(x=>x.includes('ERR_FAILED')).length,2)
 assert.ok(errors.every(x=>x.includes('ERR_FAILED')))
 errors.length=0
 await p.click('#moduleStatus button')
 await p.evaluate(async()=>{await Promise.all([navigateTo('/converter'),navigateTo('/api-guide'),navigateTo('/creator-studio')])})
 assert.equal(new URL(p.url()).pathname,'/creator-studio')
 await p.evaluate(()=>navigateTo('/converter'))
 await p.waitForSelector('#convSmartRunBtn')
 assert.equal(requests.filter(x=>x==='/converter.js').length,2)
 for(const file of ['studio','lms','digitizer-engine','ai-transport'])assert.equal(requests.filter(x=>x==='/'+file+'.js').length,1)
 await p.goBack()
 await p.waitForSelector('[data-sact=new-manual]')
 await p.goForward()
 await p.waitForSelector('#convSmartRunBtn')
 await p.reload({waitUntil:'networkidle'})
 await p.waitForSelector('#convSmartRunBtn')
 assert.deepEqual(errors,[])
})
test('6.1 • truy cập khách, QR kho, liên kết cũ và mới, từ chối quyền admin',async t=>{
 const {ctx,p,errors}=await open(b,s.url,390,1)
 t.after(()=>ctx.close())
 const deck=await p.evaluate(()=>loadArr(KEYS.decks)[0])
 const code='AIT-8456'
 const resp=await fetch(s.url+'/api/shares',{method:'POST',body:JSON.stringify({deck,code,isPublic:true})})
 assert.equal(resp.status,201)
 await p.goto(s.url,{waitUntil:'networkidle'})
 await p.route('**/api/shares',r=>r.fulfill({json:{ok:true,code,isPublic:true}}))
 await p.click('[data-action=share]')
 const png=await p.getAttribute('#shareQrImg','src')
 assert.ok(png.startsWith('data:image/png'))
 const img=require('pngjs').PNG.sync.read(Buffer.from(png.split(',')[1],'base64'))
 const link=require('jsqr')(img.data,img.width,img.height)?.data
 assert.equal(new URL(link).searchParams.get('code'),code)
 for(const url of [link,s.url+'/quiz/'+code,s.url+'/?share='+code]){
    const guest=await b.newPage()
    guest.setDefaultTimeout(5000)
    guest.on('pageerror',e=>errors.push(e.message))
    guest.on('response',r=>{if(r.status()>=400)errors.push(r.status())})
    guest.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    await guest.route('**/*',r=>r.request().url().startsWith(s.url+'/')?r.continue():r.fulfill({body:''}))
    await guest.goto(url,{waitUntil:'networkidle',timeout:15000})
    await guest.click('[data-sact=start-play]')
    assert.match(await guest.textContent('.qz-player-shell'),/2 \+ 2/)
    await guest.close()
 }
 await p.goto(s.url+'/admin/members',{waitUntil:'networkidle'})
 assert.equal(new URL(p.url()).pathname,'/')
 assert.deepEqual(errors,[])
})
test('Phase 2 • waterfall JS và gzip đăng nhập lạnh, ấm, không trùng request',async t=>{
 const p=await b.newPage()
 t.after(()=>p.close())
 const site=await require('../scripts/isolated').start(undefined,0,'preview')
 t.after(()=>site.stop())
 const perf=[]
 for(const pass of ['cold','warm']){
   await p.goto(site.url,{waitUntil:'networkidle',timeout:15000})
   const metrics=await p.evaluate(()=>performance.getEntriesByType('resource').filter(r=>r.initiatorType==='script').map(r=>({url:r.name,start:r.startTime,end:r.responseEnd,bytes:r.transferSize})))
   const local=metrics.filter(m=>m.url.startsWith(site.url+'/')).map(m=>({...m,url:new URL(m.url).pathname}))
   assert.equal(new Set(local.map(x=>x.url)).size,local.length)
   assert.ok(local.some(m=>m.url==='/app.js'))
   const data=local.map(m=>fs.readFileSync('dist'+m.url))
   perf.push({pass,local,cdn:metrics.length-local.length,bytes:data.reduce((n,x)=>n+x.length,0),gzip:data.reduce((n,x)=>n+gzipSync(x).length,0)})
 }
 console.log('waterfall',JSON.stringify(perf))
 if(process.env.TUTOR_REPORT)fs.writeFileSync(process.env.TUTOR_REPORT+'/waterfall.json',JSON.stringify(perf,null,2))
})

test('Điều hướng • tab đang chọn và vùng bấm trên màn hình hẹp',async t=>{
 const {ctx,p,errors}=await open(b,s.url,390,2)
 t.after(()=>ctx.close())
 for(const path of ['/vocab','/creator-studio/gradebook','/converter','/']){
   await p.goto(s.url+path,{waitUntil:'networkidle'})
   await p.waitForFunction(()=>window.__aiTutorInitDone)
   for(const width of [390,320,768]){
     await p.setViewportSize({width,height:844})
     await p.waitForFunction(()=>[...document.querySelectorAll('#navTabs .active,.lms-subtab.active,.vs-subnav-btn.active')].every(el=>{
       const r=el.getBoundingClientRect(),parent=el.parentElement.getBoundingClientRect()
       return !r.width || (r.left>=parent.left-1 && r.right<=parent.right+1)
     }))
     const metrics=await p.evaluate(()=>({
       helpInHeader:!!document.querySelector('.topbar #supportFab') && getComputedStyle(document.querySelector('#supportFab')).position!=='fixed',
       overflow:document.documentElement.scrollWidth-innerWidth,
       small:[...document.querySelectorAll('.pin-btn,.conv-inline-link,.conv-muted-link')].filter(el=>{
         const r=el.getBoundingClientRect()
         return r.width>0 && (r.height<24 || r.width<24)
       }).length
     }))
     assert.deepEqual(metrics,{overflow:0,small:0,helpInHeader:true})
   }
   if(path==='/vocab')assert.equal(await p.locator('#vsSearch').evaluate(el=>getComputedStyle(el).paddingLeft),'36px')
 }
 assert.deepEqual(errors,[])
})
