// Pure scheduling functions. No changes to the existing vocabulary or practice stores.
(function(root,factory){
  if(typeof module==="object" && module.exports) module.exports=factory()
  else root.AdaptiveReview=factory()
})(globalThis,function(){
  const days=[1,3,7,14,30],day=86400000
  const VALID_STATUS={wrong:1,blank:1,partial:1,correct:1}
  const key=(deckId,revision,id)=>JSON.stringify([deckId,revision,id])
  function validEvent(e){
    return !!e && typeof e.id==="string" && e.id.length>0 && (e.id.charCodeAt(0)>32 || e.id.trim().length>0) && Number.isFinite(e.at)
  }
  // Statistics preserve input order for equal timestamps. Scheduling breaks ties by ID.
  function timeline(events,compare){
    const rows=[]
    let inOrder=true,prev=null
    for(let i=0;i<events.length;i++){
      const e=events[i]
      if(!validEvent(e))continue
      if(inOrder && prev!==null && compare(prev,e)>0)inOrder=false
      prev=e
      rows.push(e)
    }
    return inOrder?rows:rows.sort(compare)
  }
  const byTime=(a,b)=>a.at-b.at
  const bySchedule=(a,b)=>a.at-b.at||a.id.localeCompare(b.id)
  function fold(events){
    return schedule(timeline(events,bySchedule))
  }
  function schedule(rows,stats){
    const items=new Map(),seen=new Set()
    for(let i=0;i<rows.length;i++){
      const e=rows[i]
      if(seen.has(e.id)||!VALID_STATUS[e.status])continue
      seen.add(e.id)
      const k=key(e.deck,e.revision,e.question),prev=items.get(k)
      if(stats)stats.add(e,k)
      const good=e.status==='correct'
      const independent=!prev||prev.session!==e.session && e.at>=prev.due && e.at-prev.at>=3600000
      if(good && (!independent||e.hint))continue
      const stage=good?Math.min(5,(prev?.stage||0)+1):0
      items.set(k,{stage,due:e.at+(stage?days[stage-1]*day:0),session:e.session,at:e.at,status:e.status})
    }
    return items
  }
  function plan(decks,events,now,limit,seed){
    return select(decks,fold(events),now,limit,seed)
  }
  function select(decks,states,now,limit,seed){
    const available=[],ids=new Set()
    let due=0
    for(const deck of decks)for(const q of deck.questions){
      const k=key(deck.id,deck.revision||0,q.id),card=states.get(k)
      if(ids.has(k)||card?.due>now)continue
      ids.add(k)
      if(card)due++
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      available.push({deck,q,topic:q.topic||deck.subject||deck.id,rank:seed,card})
    }
    available.sort((a,b)=>(a.card?.due??Infinity)-(b.card?.due??Infinity)||a.rank-b.rank)
    const chosen=[]
    while(available.length && chosen.length<limit){
      const last=chosen.at(-1)
      const i=last?available.findIndex(x=>x.topic!==last.topic && !!x.card===!!available[0].card):0
      chosen.push(available.splice(Math.max(0,i),1)[0])
    }
    return {due,chosen}
  }
  function describe(events,now){
    return statistics(timeline(events,byTime),now)
  }
  function statistics(rows,now){
    const seen=new Set(),stats=counter(now)
    for(let i=0;i<rows.length;i++){
      const e=rows[i]
      if(seen.has(e.id)||!VALID_STATUS[e.status])continue
      seen.add(e.id)
      stats.add(e,key(e.deck,e.revision,e.question))
    }
    return stats.summary()
  }
  function counter(now){
    const cards=new Set(),counts=[[0,0],[0,0]]
    function add(e,k){
      const n=cards.has(k)?1:0
      cards.add(k)
      if(e.at>now||now-e.at>30*day)return
      counts[n][1]++
      if(e.status==="correct")counts[n][0]++
    }
    const stat=([correct,n])=>n?correct+"/"+n+" ("+Math.round(100*correct/n)+"%)"+(n<3?" · ít dữ liệu":""):"chưa có dữ liệu"
    return {add,summary:()=>"30 ngày · Đúng lần đầu "+stat(counts[0])+" · Sau ôn "+stat(counts[1])}
  }
  // A snapshot belongs to one dashboard render. Due dates are checked on every selection.
  function prepare(events,now){
    const rows=timeline(events,byTime)
    // When ID order differs, count in input order before reordering the private copy.
    const reorder=rows.some((e,i)=>i && e.at===rows[i-1].at && rows[i-1].id.localeCompare(e.id)>0)
    const stats=reorder?null:counter(now)
    const summary=reorder?statistics(rows,now):null
    const states=schedule(reorder?rows.sort(bySchedule):rows,stats)
    return {
      summary:summary??stats.summary(),
      plan:(decks,time,limit,seed)=>select(decks,states,time,limit,seed)
    }
  }
  return {fold,key,plan,describe,validEvent,prepare}
})
