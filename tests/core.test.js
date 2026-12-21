const {test}=require('node:test'), assert=require('node:assert/strict')
const core=require('../quiz-core'), engine=require('../digitizer-engine')
const qs=[
 {type:'single',options:['A','A'],correct:[1]},
 {type:'multiple',options:['A','B','C'],correct:[0,2]},
 {qType:'TF_GROUP',tfStatements:['a','b','c','d'].map(key=>({key,text:key})),tfAnswers:{a:true,b:false,c:false,d:true}},
 {qType:'SHORT_ANSWER',answerText:'1/2'},
 {qType:'ORDERING',options:['B','A'],optionIds:['b','a'],order:['a','b']},
 {qType:'ESSAY'}
].map((q,i)=>({...q,id:'q'+i,text:'Câu '+i}))
test('RULE-MCQ TF SA ORD ESSAY RESULT ROUND',()=>{
 const answers=[[1],[2,0],{a:false,b:false,c:false,d:true},'', ['a','b'],'日本語']
 const results=qs.map((q,i)=>({q,result:core.grade(q,answers[i])}))
 assert.deepEqual(core.total(results),{correct:3,wrong:1,blank:1,partial:0,pending:1,earned:'3',max:'5',score:null})
 results[5].result=core.grade(qs[5],answers[5],100)
 assert.equal(core.total(results).score,'6.67')
 assert.equal(core.grade({...qs[2],tfPolicy:'equal'},answers[2]).hits,3)
 assert.equal(core.grade({...qs[2],tfPolicy:'2025'},answers[2]).hits,50)
 assert.equal(core.grade(qs[4],['a','a']).status,'wrong')
 for(const a of [[0],[1,1],[4],['x']])assert.equal(core.grade(qs[0],a).status,'wrong')
 assert.equal(core.grade({...qs[0],correct:[]},[]).status,'invalid')
})
test('RULE-SA NUM BLANK',()=>{
 for(const a of ['1','2','0,5','0.5','1/0',''])assert.equal(engine.compareShortAnswer(a,'1/2'),false)
 for(const a of ['1/2','0.5','0,5',' -1/-2 '])assert.ok(core.compare(a,'1/2',true))
 for(const a of ['1','2','-0.5','1/0'])assert.equal(core.compare(a,'1/2',true),false)
 assert.equal(core.compare('á','á'.normalize('NFD')),true)
 for(const a of ['a','Á','á.'])assert.equal(core.compare(a,'á'),false)
 for(const a of [0,false])assert.equal(core.grade({...qs[3],answerText:a},a).status,'correct')
})

test('Converter • toàn văn, 60 mảnh, hủy và thử lại 300 câu',()=>{
 const text=':::context id="c" questions="1-5"\nNgữ liệu 日本語\n:::\n'+Array.from({length:300},(_,i)=>'### Câu '+(i+1)+' [MCQ]\nChọn số '+i+'\nA. 1\nB. 2\nĐáp án: A\n').join('')
 const parser=engine.createIncrementalParser()
 const all=parser.parseFull(text)
 assert.equal(all.questions.length,300)
 assert.equal(all.questions[0].contextId,'c')
 parser.append('### Câu 400 [MCQ]\nCần hủy',true)
 parser.reset()
 for(let i=0;i<60;i++)parser.append(text.slice(i*text.length/60,(i+1)*text.length/60),true)
 assert.deepEqual(parser.finish(),all)
})

test('adaptiveReview • lịch, trùng, chờ, ôn ngay, sai lại và đa dạng',()=>{
 const {fold,key,plan,describe}=require('../adaptive'),events=[]
 const event={id:'stable',session:'one',status:'wrong',deck:'d',revision:0,question:'q',at:42}
 const damaged=[event,{...event,id:undefined},null,{...event,at:NaN}]
 assert.deepEqual(fold(damaged),fold([event]))
 assert.equal(describe(damaged,100),describe([event],100))
 let at=1
 const add=(status,session='s'+at)=>events.push({id:String(events.length),session,status,deck:'d',revision:0,question:'q',at})
 const current=()=>fold(events).get(key('d',0,'q'))
 add('pending')
 assert.equal(current(),undefined)
 for(const days of [1,3,7,14,30,30]){
   add('correct')
   events.push(events.at(-1))
   add('correct')
   assert.equal(current().due,at+days*86400000)
   at=current().due
 }
 add('wrong')
 assert.equal(current().stage,0)
 const decks=['d','e'].map(id=>({id,questions:[{id:'q'},{id:'x'}]}))
 const run=()=>plan(decks,events,at,5,1220)
 assert.deepEqual(run(),run())
 assert.equal(run().due,1)
 assert.equal(run().chosen.length,4)
 assert.notEqual(run().chosen[0].topic,run().chosen[1].topic)
})

test('Q12 • first, highest trước làm tròn và sau chấm lại',()=>{
 const a={id:'a',attemptNo:1,score10:6.67,totals:{earned:'6666',max:'10000'}}
 const b={id:'b',attemptNo:2,score10:6.67,totals:{earned:'2',max:'3'}}
 const c={id:'c',attemptNo:3,score10:null}
 assert.equal(core.effective([c,b,a],'first').id,'a')
 assert.equal(core.effective([a,b,c],'highest').id,'b')
 assert.equal(core.effective([c,b,{...a,totals:b.totals}],'highest').id,'a')
 assert.equal(core.effective([c],'highest'),null)
 assert.equal(core.effective([a,b,c,{attemptNo:4,score10:6.7}],'highest').attemptNo,4)
 c.score10=10
 assert.equal(core.effective([a,b,c],'highest').id,'c')
})

test('Ôn hôm nay • 100 seed, đồng thời, đảo thứ tự và đổi ngày',async t=>{
 const {prepare,plan,describe}=require('../adaptive')
 const decks=[{id:'d',questions:Array.from({length:30},(_,id)=>({id}))}]
 for(let seed=1;seed<=100;seed++){
   let v=seed
   const rand=n=>((v=(Math.imul(v,1664525)+1013904223)>>>0)>>>3)%n
   const items=Array.from({length:400},(_,i)=>({id:String(rand(300)),deck:'d',revision:0,question:rand(30),
     session:String(rand(5)),at:seed%2?rand(50):i,status:['correct','wrong','blank','partial'][rand(4)]}))
   const input=JSON.stringify(items),view=prepare(items,100)
   assert.equal(view.summary,describe(items,100))
   for(const [time,limit] of [[100,5],[86400100,10],[172800100,15]]){
     assert.deepEqual(view.plan(decks,time,limit,seed),plan(decks,items,time,limit,seed))
   }
   assert.equal(JSON.stringify(items),input)
 }
})

test('AI • hợp đồng tác vụ, Unicode, ảnh và hash',async t=>{
 const cfg=require('../ai-providers-config'),store=require('../lib/prompt-store')
 const text='Đề {{x}} · 日本語',image={inlineData:{mimeType:'image/png',data:'AA=='}}
 const parts=[{isPromptPlaceholder:true},image,{text:'B'}]
 const payload={systemInstruction:{parts:[{text:'S1'},{text:'S2'}]},contents:[{role:'user',parts},{role:'user',parts:[{text:'C'}]}]}
 const run=(taskId,template,params)=>cfg.withTask({...payload,promptTask:{taskId,params}},template)
 const chunk=run('converter.chunk_user','{{text}}',{text})
 assert.equal(cfg.systemText(chunk),'S1\nS2')
 assert.deepEqual(chunk.contents[0].parts,[{text},image,{text:'B'}])
 assert.deepEqual(chunk.contents[1],payload.contents[1])
 assert.equal(parts[0].isPromptPlaceholder,true)
 assert.throws(()=>run('converter.chunk_user','{{missing}}',{text}))
 assert.throws(()=>run('proxy.security_guard','{}',{}))
 const sample={header:'H',guides:{auto:'A',math:'M'},prefixKeep:'K',prefixDrop:'D',rule2:'2',rule3:'3',rule4:'4',unstructuredUserPrefix:'U',visionRetrySuffix:'R',visionPipelineSuffix:'P'}
 for(const mode of ['vision_pipeline','vision_retry','unstructured']){
   const params={mode,subject:'math',keepPrefix:true,autoSolve:true,text}
   const rendered=run('converter.ocr_fallback',' '+JSON.stringify(sample),params)
   assert.equal(cfg.systemText(rendered),'S1\nS2\nHM\n1. K\n2\n3\n4')
   assert.deepEqual(rendered.contents[0].parts.slice(1),[image,{text:'B'}])
   assert.equal(rendered.contents[0].parts[0].text,mode==='vision_pipeline'?'[AUTO_SOLVE=TRUE] [SUBJECT=math] P':mode==='vision_retry'?'[AUTO_SOLVE=TRUE] R':'U'+text)
   assert.throws(()=>run('converter.ocr_fallback',JSON.stringify({...sample,rule3:null}),params))
 }
 for(const taskId of ['vocab.enrich','vocab.grade_semantic']){
   const tpl=JSON.stringify({system:'S',userTemplate:'{{word}}'})
   assert.deepEqual(cfg.renderTask(taskId,tpl,{word:text}),{system:'S',user:text})
   assert.throws(()=>cfg.renderTask(taskId,tpl,{}))
 }
 await cfg.verifyTemplate({template:text,sha256:store.sha256Hex(text)})
 await assert.rejects(cfg.verifyTemplate({template:text,sha256:'bad'}))
})
