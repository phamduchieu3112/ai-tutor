// Only a temporary copy of server code can use the local file driver.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os')
const {fork} = require('node:child_process')
function workspace() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'tutor-'))
  fs.copyFileSync('ai-providers-config.js',path.join(dir,'ai-providers-config.js'))
  fs.copyFileSync('quiz-core.js',path.join(dir,'quiz-core.js'))
  for (const sub of ['api','lib']) fs.cpSync(sub,path.join(dir,sub),{recursive:true,filter:f=>fs.statSync(f).isDirectory()||f.endsWith('.js')})
  return dir
}
function start(dir=workspace(),port=0,mode="test") {
  const env={SystemRoot:process.env.SystemRoot,TEMP:os.tmpdir(),TMP:os.tmpdir()}
  if(process.env.AI_TUTOR_PROMPTS_FILE)env.AI_TUTOR_PROMPTS_FILE=process.env.AI_TUTOR_PROMPTS_FILE
  const child=fork(__filename,[dir,String(port),mode],{env,windowsHide:true})
  return new Promise((resolve,reject)=>{
    child.once('error',reject)
    child.once('exit',()=>reject(Error('Server dừng')))
    child.once('message',url=>resolve({dir,url,stop:()=>new Promise(done=>{child.once('exit',done);child.kill()})}))
  })
}
module.exports={workspace,start}
if (require.main===module && !process.send) {
  start(undefined,Number(process.env.PORT)||5055,"preview").then(s=>console.log(s.url))
} else if (require.main===module) {
  process.on('disconnect',()=>process.exit())
  global.fetch=async()=>{throw Error('Mạng ngoài bị chặn')}
  require('node:net').Socket.prototype.connect=function(){throw Error('Kết nối ngoài bị chặn')}
  if (["test","preview"].includes(process.argv[4])) {
    process.env.NODE_ENV="test"
    if(process.argv[4]==="test"){
      process.env.ADMIN_EMAILS="admin@example.test"
      process.env.SEPAY_WEBHOOK_API_KEY="local-only"
    }
    process.env.TUTOR_MOCK_MAIL="1"
    const clock=path.join(process.argv[2],"clock.txt")
    const now=Date.now
    Date.now=()=>fs.existsSync(clock)?Number(fs.readFileSync(clock,"utf8")):now()
    require(path.join(process.argv[2],"lib/auth"))._setTestVerifier(async token=>{
      if (!["teacher","other"].includes(token) && !(token==="admin" && process.argv[4]==="test")) throw Error("OAuth mock")
      return {email:token+"@example.test",uid:token}
    })
  }
  const api=require(path.join(process.argv[2],'api/index.js'))
  const manifest=require('../dist/build.json')
  // Pin the public resources for this server lifetime. A concurrent build must not mix revisions.
  const assets=new Map()
  for(const name of [...Object.keys(manifest),'build.json']){
    const bytes=fs.readFileSync(path.join('dist',name))
    if(name!=='build.json'&&require('node:crypto').createHash('sha256').update(bytes).digest('hex')!==manifest[name])throw Error('Asset khác manifest '+name)
    assets.set(name,bytes)
  }
  const types={js:'application/javascript',css:'text/css',html:'text/html',json:'application/json'}
  const server=require('node:http').createServer(async(req,res)=>{
    let name=new URL(req.url,'http://localhost').pathname.slice(1)
    if(process.argv[4]==="preview"){
      const origin="http://127.0.0.1:"+server.address().port
      if(req.headers.host!==new URL(origin).host || (req.headers.origin && req.headers.origin!==origin)){
        res.writeHead(403);return res.end()
      }
      res.setHeader("Cache-Control",name==="demo"||name.startsWith("api/")?"no-store":"private, no-cache")
      res.setHeader("Content-Security-Policy","default-src 'self' data: blob: 'unsafe-inline' 'unsafe-eval'; form-action 'self'; frame-ancestors 'none'")
      if(name==="demo"){
        res.setHeader("Content-Type","text/html; charset=utf-8")
        return res.end(`<!doctype html><html lang="vi"><title>AI Tutor · bản thử</title><body>Chỉ sử dụng dữ liệu mẫu trong hồ sơ trống.
        <script>
        if(!localStorage.length || localStorage.tutorDemo==="v1"){
          localStorage.tutorDemo="v1"
          localStorage.uet_master_auth=JSON.stringify({email:"teacher@example.test",name:"Giáo viên mẫu",uid:"teacher",credential:"teacher",exp:Math.floor(Date.now()/1000)+3600})
          if(!localStorage.uet_master_decks)localStorage.uet_master_decks=JSON.stringify([{id:"example",title:"Toán · Khởi động",questions:[1,2,3,4,5].map(n=>({id:"q"+n,type:"single",text:n+" + "+n+" = ?",options:[String(n),String(n*2),String(n*3)],correct:[1]}))}])
          location.replace("/")
        }
        </script></body></html>`)
      }
    }
    if(name.startsWith('api/')) return api(req,res)
    if(name!=="build.json"&&!Object.hasOwn(manifest,name)){
      if(path.extname(name)){res.writeHead(404);return res.end()}
      name='index.html'
    }
    if(process.argv[4]!=='test')res.setHeader('Content-Security-Policy',"default-src 'self' data: blob: 'unsafe-inline' 'unsafe-eval'")
    res.setHeader('Content-Type',types[name.split('.').pop()]+'; charset=utf-8')
    res.end(assets.get(name))
  })
  server.listen(+process.argv[3],'127.0.0.1',()=>process.send('http://127.0.0.1:'+server.address().port))
}

