// Shared budget includes all attempts, streaming and decoding.
(function(root,factory){
  if(typeof module==="object" && module.exports)module.exports=factory()
  else root.AITransport=factory()
})(globalThis,()=>{
  async function run(parent,work,ms=52000){
    parent?.throwIfAborted()
    const controller=new AbortController(),signal=controller.signal,end=Date.now()+ms
    const abort=()=>controller.abort()
    parent?.addEventListener("abort",abort,{once:true})
    const timer=setTimeout(()=>controller.abort(new DOMException("AI không trả lời kịp. Hãy thử lại phần này.","TimeoutError")),ms)
    function pause(wait){
      return new Promise((resolve,reject)=>{
        signal.throwIfAborted()
        const cancel=()=>{clearTimeout(id);reject(signal.reason)}
        const id=setTimeout(()=>{signal.removeEventListener("abort",cancel);resolve()},wait)
        signal.addEventListener("abort",cancel,{once:true})
      })
    }
    async function request(url,opts){
      for(let i=0;i<2;i++){
        signal.throwIfAborted()
        const res=await fetch(url,{...opts,signal})
        if(i||![429,502,503,504].includes(res.status))return res
        const retry=res.headers.get("Retry-After")
        const min=retry && !isNaN(Number(retry)) ? Number(retry)*1000 : Date.parse(retry)-Date.now()
        const wait=Math.max(min||0,300+Math.random()*300)
        if(wait>=end-Date.now())return res
        await res.body?.cancel()
        await pause(wait)
      }
    }
    try{
      const result=await work(signal,request)
      signal.throwIfAborted()
      return result
    }catch(e){
      signal.throwIfAborted()
      throw e
    }finally{
      clearTimeout(timer)
      parent?.removeEventListener("abort",abort)
    }
  }
  async function stream(res,hint,extract,delta,signal){
    if(!res.body)throw Error("Thiếu dữ liệu từ AI.")
    const reader=res.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true})
    const cancel=()=>reader.cancel().catch(()=>{})
    signal.addEventListener("abort",cancel,{once:true})
    let buf="",text="",done=false
    function line(s){
      if(!s.startsWith("data:"))return
      if(s.trim().endsWith("[DONE]")){done=true;return}
      const obj=JSON.parse(s.slice(5))
      if(obj.error)throw Error("AI trả về lỗi trong luồng.")
      const reason=obj.choices?.[0]?.finish_reason||obj.candidates?.[0]?.finishReason
      if(reason && !/^stop$/i.test(reason))throw Error("AI đã ngắt giữa chừng. Hãy thử lại phần này.")
      if(reason)done=true
      const value=extract(s,hint)
      if(value){text+=value;delta?.(value)}
    }
    try{
      while(true){
        signal.throwIfAborted()
        const chunk=await reader.read()
        signal.throwIfAborted()
        if(chunk.done)break
        buf+=decoder.decode(chunk.value,{stream:true})
        const lines=buf.split(/\r?\n/)
        buf=lines.pop()
        lines.forEach(line)
      }
      line(buf+decoder.decode())
      if(!done||!text.trim())throw Error("Luồng AI chưa hoàn tất. Hãy thử lại phần này.")
      return text
    }catch(e){cancel();throw e}
    finally{reader.releaseLock();signal.removeEventListener("abort",cancel)}
  }
  return {run,stream}
})
