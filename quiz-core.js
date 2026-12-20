(function (api) {
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else window.QuizCore = api;
})(function () {
  "use strict";
  const text = value => String(value ?? "").normalize("NFC").trim();
  function rational(value) {
    const s = text(value);
    if (s.length > 256) return null;
    const parts = /^([+-]?\d+)(?:\/([+-]?\d+)|[.,](\d+))?$/.exec(s);
    if (!parts) return null;
    const den = parts[2] ? BigInt(parts[2]) : 10n ** BigInt((parts[3] || "").length);
    return den ? [BigInt(parts[1] + (parts[3] || "")), den] : null;
  }
  function compare(a,b,numeric) {
    if (!numeric) return !!text(a) && text(a) === text(b);
    const x = rational(a), y = rational(b);
    return !!(x && y && x[0]*y[1] === y[0]*x[1]);
  }
  const kind = q => q.qType || (["single","multiple","Checkbox","Multiple Choice",undefined].includes(q.type) ? "MCQ" : q.type);
  const unique = a => Array.isArray(a) && new Set(a).size === a.length;
  const choices = q => q.optionIds || q.options.map((_,i)=>String(q.id)+"_"+i);
  const accepted = q => q.acceptedAnswers || [q.answerText];
  function issue(q) {
    if (!text(q?.text)) return "Thiếu nội dung";
    const weight = rational(q.weight ?? 1);
    if (!weight || weight[0] <= 0 || weight[1] <= 0) return "Trọng số không hợp lệ";
    if(q.image){
      try {
        if(/^data:/i.test(q.image)){
          if(!/^data:image\/(png|jpeg|jpg|webp|gif);base64,[\w+/]+=*$/i.test(q.image))throw Error();
          const data=atob(q.image.split(",")[1]);
          if(!/^(?:\x89PNG\r\n\x1a\n|\xff\xd8\xff|GIF8[79]a|RIFF....WEBP)/s.test(data))throw Error();
        }else if(!/^(?:https?:\/\/|\/(?!\/))/i.test(q.image)||!new URL(q.image,"http://localhost/").hostname)throw Error();
      }catch{return "Ảnh không hợp lệ";}
    }
    switch(kind(q)) {
      case "MCQ":
      case "ORDERING": {
        if (!Array.isArray(q.options) || q.options.length < 2 || !q.options.every(text)) return "Thiếu phương án";
        const ids = choices(q);
        if (!unique(ids) || ids.length !== q.options.length || !ids.every(text)) return "ID lựa chọn không hợp lệ";
        if (kind(q) === "ORDERING") return unique(q.order) && q.order.length === ids.length && q.order.every(x=>ids.includes(x)) ? "" : "Cần xác nhận thứ tự";
        if (!unique(q.correct) || !q.correct.length || (q.type === "single" && q.correct.length !== 1) ||
            !q.correct.every(i=>Number.isInteger(i) && i>=0 && i<ids.length)) return "Đáp án không hợp lệ";
        break;
      }
      case "TF_GROUP":
        if (!Array.isArray(q.tfStatements) || !q.tfStatements.length ||
            !unique(q.tfStatements.map(st=>st?.key)) || q.tfStatements.some(st=>!text(st?.text) || !text(st.key) ||
            ![true,false,"T","F"].includes(q.tfAnswers?.[st.key]))) return "Thiếu mệnh đề hoặc đáp án";
        if (q.tfPolicy === "2025" && q.tfStatements.length !== 4) return "Cần đủ 4 mệnh đề";
        break;
      case "SHORT_ANSWER":
        if (!Array.isArray(accepted(q)) || !accepted(q).length || accepted(q).some(v=>!text(v) || (q.numeric && !rational(v)))) return "Thiếu hoặc sai đáp án chuẩn";
        break;
      case "ESSAY": break;
      default: return "Loại câu hỏi chưa hỗ trợ";
    }
    return "";
  }

  function grade(q,answer,manual) {
    const error = issue(q);
    if (error) return {status:"invalid",error};
    const type = kind(q);
    let hits = 0, count = 1;
    const blank = answer == null || (Array.isArray(answer) ? !answer.length :
      typeof answer === "object" ? !Object.keys(answer).length : !text(answer));
    if (blank) return {status:"blank",hits,count};
    if (type === "ESSAY") {
      if (manual == null) return {status:"pending"};
      if (!Number.isInteger(manual) || manual<0 || manual>100) throw Error("Điểm ngoài phạm vi");
      hits = manual; count = 100;
    } else if (type === "SHORT_ANSWER") {
      hits = Number(!Array.isArray(answer) && accepted(q).some(v=>compare(answer,v,q.numeric)));
    } else if (type === "TF_GROUP") {
      const n = q.tfStatements.length;
      const matched = q.tfStatements.filter(({key})=>answer[key] === [true,"T"].includes(q.tfAnswers[key])).length;
      if (q.tfPolicy === "equal") { hits = matched; count = n; }
      else if (q.tfPolicy === "2025") { hits = [0,10,25,50,100][matched]; count = 100; }
      else hits = Number(matched === n);
    } else if (type === "ORDERING") {
      hits = Number(unique(answer) && answer.length === q.order.length && q.order.every((x,i)=>x===answer[i]));
    } else {
      const ids = choices(q);
      const selected = Array.isArray(answer) ? answer.map(i=>typeof i === "number" ? ids[i] : i) : [];
      hits = Number(unique(selected) && selected.length === q.correct.length && q.correct.every(i=>selected.includes(ids[i])));
    }
    return {status:hits===count ? "correct" : hits ? "partial" : "wrong", hits, count};
  }

  function sum([a,b],[c,d]) {
    const n=a*d+b*c, m=b*d;
    let x=n,y=m;
    while (y) [x,y]=[y,x%y];
    return [n/x,m/x];
  }
  function total(records) {
    let earned=[0n,1n], max=[0n,1n];
    const counts={correct:0,wrong:0,blank:0,pending:0,partial:0};
    for (const {q,result} of records) {
      if (!Object.hasOwn(counts,result.status)) throw Error(result.error || "Câu lỗi");
      counts[result.status]++;
      if (result.status==="pending") continue;
      const [w,d]=rational(q.weight ?? 1);
      max=sum(max,[w,d]);
      earned=sum(earned,[w*BigInt(result.hits),d*BigInt(result.count)]);
    }
    const den=earned[1]*max[0];
    const scaled=den ? Number((2000n*earned[0]*max[1]+den)/(2n*den)) : null;
    const format=([n,d])=>d===1n ? String(n) : n+"/"+d;
    return {...counts,earned:format(earned),max:format(max),score:counts.pending || scaled===null ? null : (scaled/100).toFixed(2)};
  }
  function prepare(q,shuffle) {
    if(kind(q)!=="MCQ")return {...q,options:q.options||[],correct:q.correct||[]};
    const ids=choices(q), pairs=q.options.map((value,i)=>({id:ids[i],value,ok:q.correct.includes(i)}));
    const ordered=shuffle && kind(q)==="MCQ" ? shuffle(pairs) : pairs;
    return {...q,options:ordered.map(x=>x.value),optionIds:ordered.map(x=>x.id),
      correct:ordered.flatMap((x,i)=>x.ok?[i]:[])};
  }
  function effective(subs,policy) {
    const ordered=(subs||[]).slice().sort((a,b)=>(a.attemptNo-b.attemptNo)||
      (Date.parse(a.submittedAt)-Date.parse(b.submittedAt))||0);
    if(policy==="first")return ordered[0]||null;
    function ratio(s){
      const earned=rational(s.totals?.earned),max=rational(s.totals?.max);
      if(earned && max && max[0]>0n)return [earned[0]*max[1],earned[1]*max[0]];
      const [n,d]=rational(s.score10);
      return [n,d*10n];
    }
    let best=null;
    for(const s of ordered){
      if(s.score10==null || !rational(s.score10) || s.totals?.pending>0)continue;
      if(!best){best=s;continue;}
      const [a,b]=ratio(s),[x,y]=ratio(best);
      if(a*y>x*b)best=s;
    }
    return best;
  }
  async function checkImages(questions) {
    const seen=new Set();
    for(const [i,q] of questions.entries()){
      if(!q.image||seen.has(q.image))continue;
      seen.add(q.image);
      const img=new Image();
      img.referrerPolicy="no-referrer";
      const ok=await new Promise(resolve=>{
        const timer=setTimeout(()=>done(false),5000);
        function done(value){clearTimeout(timer);img.onload=img.onerror=null;resolve(value);}
        img.onload=()=>done(img.naturalWidth>0);
        img.onerror=()=>done(false);
        img.src=q.image;
      });
      if(!ok)return "Câu "+(i+1)+" • Không đọc được ảnh. Kiểm tra ảnh hoặc kết nối.";
    }
    return "";
  }
  return {grade,total,compare,issue,kind,choices,prepare,effective,checkImages};
}());
