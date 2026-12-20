// Keep the current screen usable until its replacement is ready.
const Features=(()=>{
  const groups={
    studio:['vendor/qrcode.min.js','studio.js','lms.js'],
    converter:['digitizer-engine.js','ai-transport.js','converter.js'],
    markdown:['digitizer-engine.js'],
    vocabulary:['vocab.js'],
    qr:['vendor/qrcode.min.js'],
    languages:['translations.js'],
    excel:['https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js']
  }
  const loaded=new Set(),pending=new Map()
  let manifest
  function versions(){
    return manifest ||= fetch('/build.json',{cache:'no-cache'}).then(r=>{
      if(!r.ok)throw Error('Thiếu manifest')
      return r.json()
    }).catch(e=>{manifest=null;throw e})
  }
  function script(path){
    if(loaded.has(path))return Promise.resolve()
    if(pending.has(path))return pending.get(path)
    const job=(async()=>{
      const remote=path.startsWith('https:')
      const hash=remote?'':(await versions())[path]
      if(!remote&&!hash)throw Error('Cần tải lại phiên bản mới')
      await new Promise((resolve,reject)=>{
        const el=document.createElement('script')
        el.async=false
        el.src=remote?path:'/'+path+'?v='+hash.slice(0,16)
        el.onload=()=>{if(remote&&!window.XLSX){el.remove();reject(Error('Excel'));return}resolve()}
        el.onerror=()=>{el.remove();reject(Error(path))}
        document.head.append(el)
      })
      loaded.add(path)
    })().finally(()=>pending.delete(path))
    pending.set(path,job)
    return job
  }
  const ready=name=>groups[name].every(p=>loaded.has(p))
  const load=name=>Promise.all(groups[name].map(script))
  async function ensure(name){
    try{await load(name);return true}
    catch{showToast('Chưa tải được chức năng. Kiểm tra kết nối rồi thử lại.','error');return false}
  }
  function screen(name,callback){
    const status=document.getElementById('moduleStatus')
    status.hidden=false
    status.textContent='Đang tải…'
    const current=++generation
    return load(name).then(()=>{
      if(current!==generation)return
      status.hidden=true
      return callback()
    },()=>{
      if(current!==generation)return
      status.textContent='Không tải được chức năng. '
      const retry=document.createElement('button')
      retry.type='button'
      retry.className='btn'
      retry.textContent='Thử lại'
      retry.onclick=()=>screen(name,callback)
      status.append(retry)
    })
  }
  let generation=0
  function cancel(){
    generation++
    document.getElementById('moduleStatus').hidden=true
  }
  return {ready,ensure,screen,cancel,load}
})()
