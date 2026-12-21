const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {spawnSync}=require('node:child_process')
const crypto=require('node:crypto')
const mode=process.argv[2] || 'verify'
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tutor-qa-'))
const log=[]
const run=(name,cmd,args=[],options={})=>{
 const start=Date.now()
 const child=spawnSync(cmd,args,{encoding:'utf8',windowsHide:true,maxBuffer:16e6,...options})
 const out=(child.stdout||'')+(child.stderr||'')
 const entry={name,status:child.status,ms:Date.now()-start}
 log.push(entry)
 fs.writeFileSync(path.join(dir,name+'.txt'),out)
 console.log(name,entry.status,entry.ms+' ms')
 if(child.status!==0)console.error(out.slice(-1500))
 return {...entry,out}
}
const node=(label,args,opts)=>run(label,process.execPath,args,opts)
const files=[]
function collect(folder){
 for(const entry of fs.readdirSync(folder,{withFileTypes:true})){
   const f=path.join(folder,entry.name).replaceAll('\\','/')
   if(entry.isDirectory()){
     if(folder!=='.'||['lib','api','tests','supabase','vendor','scripts'].includes(entry.name)) collect(f)
   }else if(/\.(js|css|html|sql|json)$/.test(f)&&!f.startsWith('docs/'))files.push(f)
 }
}
collect('.')
files.push('data/manifest.json','data/vocab/default-vocab.json')
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const identity=()=>Object.fromEntries(files.map(f=>[f,hash(f)]))
const source=identity()
function inventory(){
 const paths=files.concat(fs.readdirSync('docs/upgrade',{recursive:true}).map(x=>'docs/upgrade/'+x.replaceAll('\\','/')).filter(x=>fs.statSync(x).isFile()))
 if(fs.existsSync('.git')){
   const git=spawnSync('git',['check-ignore','-v','--stdin'],{input:paths.join('\n')+'\n',encoding:'utf8'})
   if(git.status!==1)throw Error('Kiểm kê git '+git.stdout+git.stderr)
   const status=spawnSync('git',['status','--short','--untracked-files=all','--',...paths],{encoding:'utf8'})
   if(status.status!==0)throw Error(status.stderr)
   fs.writeFileSync(path.join(dir,'inventory.json'),JSON.stringify({paths,status:status.stdout},null,2))
 }else if(!fs.existsSync('inventory.json')) throw Error('Thiếu kiểm kê từ workspace')
}
function lint(){
 const vm=require('node:vm')
 for(const f of files.filter(x=>x.endsWith('.js')))new vm.Script(fs.readFileSync(f,'utf8'),{filename:f})
 console.log('Kiểm tra cú pháp',files.length,'tệp trong danh sách nguồn')
}
const groups={
 unit:['core'],
 integration:['api','lms','faults','commerce'],
 browser:['regression','editor','studio','classroom','imports','play','ai','learn','recovery','routes']
}
const required=require('../tests/coverage.json')
function missing(suites,passed){
  const names=suites.flatMap(s=>required[s]||[])
  const missing=names.filter(name=>!passed.includes(name))
  if(!names.length||suites.some(s=>!required[s]?.length))missing.push('Thiếu danh sách bắt buộc')
  if(passed.length!==names.length||new Set(passed).size!==names.length)missing.push('Sai số lượng hoặc trùng ca')
  return missing
}
function suite(label,groupsToRun,seed='',rounds=1){
 const tests=groupsToRun.map(x=>'tests/'+x+'.test.js')
 if(seed)tests.reverse()
 const report=path.join(dir,label)
 fs.mkdirSync(report,{recursive:true})
 const res=node(label,['--test','--test-concurrency=2','--test-reporter=tap',...(seed?['--test-randomize','--test-random-seed='+seed]:[]),...tests],{
  env:{...process.env,TUTOR_REPORT:report,TUTOR_SEED:seed,TUTOR_ROUNDS:String(rounds)}
 })
 if(!/^# pass [1-9]/m.test(res.out)||/^# (skipped|todo|cancelled) [1-9]/m.test(res.out))process.exitCode=1
 const totals=Object.fromEntries([...res.out.matchAll(/^# (tests|pass|fail|skipped|cancelled|todo) (\d+)/gm)].map(x=>[x[1],Number(x[2])]))
 if(!totals.tests || totals.tests!==totals.pass)process.exitCode=1
 const names=res.out.split('\n').filter(x=>/^(not )?ok [0-9]/.test(x))
 const passed=names.filter(n=>n.startsWith('ok ')).map(n=>n.replace(/^ok \d+ - /,'').trim())
 const gaps=missing(groupsToRun,passed)
 const durations=[...res.out.matchAll(/^  duration_ms: ([\d.]+)/gm)].map(x=>Number(x[1]))
 if(durations.length!==names.length)gaps.push('Thiếu thời lượng')
 if(gaps.length){
   console.error('CHẶN PHÁT HÀNH',label,gaps)
   process.exitCode=1
 }
 fs.writeFileSync(path.join(report,'cases.json'),JSON.stringify({names,durations,gaps,totals,seed,tests,rounds,ms:res.ms,browser:'Chrome'},null,2))
 if(groupsToRun.includes('editor'))for(let i=1;i<=12;i++){
   const id='Q'+String(i).padStart(2,'0')
   if(!names.some(x=>x.includes(id))) {console.error('Thiếu nhóm',id);process.exitCode=1}
 }
}
function cleanBuild(){
 const copy=path.join(dir,'checkout')
 for(const f of [...files,'docs/upgrade/GRADING_RULES.md']){
   const target=path.join(copy,f)
   fs.mkdirSync(path.dirname(target),{recursive:true})
   fs.copyFileSync(f,target)
 }
 fs.copyFileSync(path.join(dir,'inventory.json'),path.join(copy,'inventory.json'))
 const npm=process.env.npm_execpath
 if(!npm)throw Error('Chạy bằng npm run verify:release')
 node('ci',[npm,'ci','--offline','--no-audit','--no-fund','--ignore-scripts'],{cwd:copy})
 node('clean-build',['scripts/build-static.js'],{cwd:copy})
 if(hash(path.join(copy,'dist/build.json'))!==hash('dist/build.json'))throw Error('Bản dựng khác nhau')
 node('clean-http',['--test','tests/api.test.js'],{cwd:copy})
}
console.log('QA',dir)
const release=mode==='verify:release'
try {
 if(mode==='lint')lint()
 else if(mode==='negative'){
   const names=Object.values(required).flat()
   const absent=missing(Object.keys(required),names.slice(1))
   if(absent.includes(names[0])){console.log("Thiếu ca",names[0]);process.exitCode=1}
 }
 else {
  inventory()
  const manifest='dist/build.json'
  if(release||mode==='verify'||!fs.existsSync(manifest)){
    if(node('build',['scripts/build-static.js']).status)throw Error('Build lỗi')
  }
  const assets=JSON.parse(fs.readFileSync(manifest))
  const check=()=>{
    for(const [f,h] of Object.entries(assets))if(hash('dist/'+f)!==h || hash(f)!==h)throw Error('Sai bản build '+f)
    if(JSON.stringify(source)!==JSON.stringify(identity()))throw Error('Nguồn đã thay đổi')
  }
  check()
  fs.writeFileSync(path.join(dir,'source.json'),JSON.stringify({source,assets,cpu:os.cpus()[0].model,node:process.version},null,2))
  if(release){
    cleanBuild()
    const negative=spawnSync(process.execPath,['scripts/check.js','negative'],{cwd:path.join(dir,'checkout'),encoding:'utf8'})
    if(negative.status!==1||!negative.stdout.includes('Thiếu ca'))throw Error('Cổng không chặn bộ thiếu test')
    fs.writeFileSync(path.join(dir,'negative.txt'),negative.stdout)
  }
  if(mode==='test:integration')suite('http',groups.integration)
  if(mode==='test:e2e')suite('ui',groups.browser)
  if(mode==='test:quiz'||mode==='verify'||release){
    for(const seed of release?['','1220']:['']){
      check()
      lint()
      suite(seed?'reverse':'standard',[...groups.unit,...groups.integration,...groups.browser],seed)
    }
  }
  if(mode==='test:quiz:stress'||release){
    check()
    suite('seeds-import-api',['stress','classroom'])
    suite('manual',['studio'],'',10)
  }
  if(release||mode==='bench'){
    node('bench',['scripts/measure.js'])
    node('algorithm',['scripts/algorithm.js'])
  }
  if(release)node('viewport',['scripts/screens.js'],{env:{...process.env,TUTOR_REPORT:path.join(dir,'screens')}})
  check()
  if(['test:quiz','verify','verify:release'].includes(mode)){
    const all=Object.values(groups).flat().concat('stress')
    const tests=fs.readdirSync('tests').filter(f=>f.endsWith('.test.js')).map(f=>f.split('.')[0])
    if(all.length!==tests.length || tests.some(f=>!all.includes(f)||!required[f]?.length) || Object.keys(required).length!==all.length)
      throw Error("Danh sách kiểm thử không đầy đủ")
  }
 }
}catch(error){
 process.exitCode=1
 log.push({name:"runner",status:1,code:error.code||error.name})
 throw error
}finally{
 if(log.some(x=>x.status!==0))process.exitCode=1
 fs.writeFileSync(path.join(dir,'run.json'),JSON.stringify({mode,log,exitCode:process.exitCode||0},null,2))
 console.log(dir)
}
