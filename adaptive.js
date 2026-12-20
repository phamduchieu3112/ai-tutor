// Pure scheduling functions. No changes to the existing vocabulary or practice stores.
(function(root,factory){
  if(typeof module==="object" && module.exports) module.exports=factory()
  else root.AdaptiveReview=factory()
})(globalThis,function(){
  const days=[1,3,7,14,30],day=86400000
  const key=(deckId,revision,id)=>JSON.stringify([deckId,revision,id])
  function fold(events){
    const items=new Map(),seen=new Set()
    for(const e of events.slice().sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id))){
      if(!e.id||seen.has(e.id)||!Number.isFinite(e.at)||!['wrong','blank','partial','correct'].includes(e.status))continue
      seen.add(e.id)
      const k=key(e.deck,e.revision,e.question),prev=items.get(k)
      const good=e.status==='correct'
      const independent=!prev||prev.session!==e.session && e.at>=prev.due && e.at-prev.at>=3600000
      if(good && (!independent||e.hint))continue
      const stage=good?Math.min(5,(prev?.stage||0)+1):0
      items.set(k,{stage,due:e.at+(stage?days[stage-1]*day:0),session:e.session,at:e.at,status:e.status})
    }
    return items
  }
  function plan(decks,events,now,limit,seed){
    const states=fold(events),available=[],ids=new Set()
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
    const seen=new Set(),cards=new Set(),counts=[[0,0],[0,0]]
    for(const e of events.slice().sort((a,b)=>a.at-b.at)){
      if(!e.id||seen.has(e.id)||!["correct","partial","wrong","blank"].includes(e.status))continue
      seen.add(e.id)
      const k=key(e.deck,e.revision,e.question),n=cards.has(k)?1:0
      cards.add(k)
      if(e.at>now||now-e.at>30*day)continue
      counts[n][1]++
      if(e.status==="correct")counts[n][0]++
    }
    const stat=([correct,n])=>n?correct+"/"+n+" ("+Math.round(100*correct/n)+"%)"+(n<3?" · ít dữ liệu":""):"chưa có dữ liệu"
    return "30 ngày · Đúng lần đầu "+stat(counts[0])+" · Sau ôn "+stat(counts[1])
  }
  return {fold,key,plan,describe}
})
