const crypto = require("node:crypto");
const core = require("../quiz-core");
const reject = (status,code,error) => { throw Object.assign(Error(error),{status,code,domain:true}); };
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value==="object") return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])]));
  return value;
}
function digest(value) {
  return crypto.createHash("sha256").update(JSON.stringify(canonical(value))).digest("hex");
}
function snapshot(quiz) {
  const qs=quiz?.questions;
  if (!Array.isArray(qs) || !qs.length || new Set(qs.map(q=>String(q?.id))).size!==qs.length)
    reject(422,"INVALID_QUIZ","Câu hỏi thiếu hoặc trùng mã.");
  const questions=qs.map((q,i)=>{
    const error=core.issue(q);
    if (error || !q.id) reject(422,"INVALID_QUIZ","Câu "+(i+1)+" • "+(error || "Thiếu mã"));
    return {...q,qType:core.kind(q),optionIds:q.options?core.choices(q):[]};
  });
  return {...quiz,questions,rulesVersion:1};
}
function reveal(a,now=Date.now()) {
  return a.revealMode==="immediate" || Boolean(a.deadline && now>Date.parse(a.deadline));
}
function view(a,sub) {
  const {id,assignmentId,assignCode,quizTitle,studentId,studentName,attemptNo,submittedAt,
    snapshotHash,attemptId,score10,correctCount,totalQuestions,durationSec,tabSwitches,totals,records,fromDraft}=sub;
  return {id,assignmentId,assignCode,quizTitle,studentId,studentName,attemptNo,submittedAt,
    snapshotHash,attemptId,score10,correctCount,totalQuestions,durationSec,tabSwitches,totals,fromDraft,
    records:reveal(a)?records:[]};
}
function schedule(db,a,sub,student) {
  db.lmsOutbox ||= {};
  if (sub.score10==null || !a.parentEmailEnabled || a.parentEmailOverrides?.[student.id]===false || !student.parentEmail) return;
  db.lmsOutbox[sub.id] ||= {submissionId:sub.id,type:"result",state:"queued"};
}
function grade(sub) {
  sub.totals=core.total(sub.records);
  sub.score10=sub.totals.score===null?null:Number(sub.totals.score);
  sub.correctCount=sub.totals.correct;
}
function mark(db,body,owner) {
  const sub=db.lmsSubmissions?.find(x=>x.id===body.id);
  const a=db.lmsAssignments?.[sub?.assignCode];
  if (!a || !owner || a.owner!==owner) reject(403,"FORBIDDEN","Không có quyền chấm bài.");
  const rec=sub.records.find(x=>x.qId===body.qId);
  if (!rec || core.kind(rec.q)!=="ESSAY" || !String(rec.userAnswer??"").trim() ||
      !Number.isInteger(body.percent) || body.percent<0 || body.percent>100)
    reject(422,"INVALID_MARK","Cần nhập điểm nguyên từ 0 đến 100.");
  if (rec.percent!==body.percent) {
    (sub.changes ||= []).push({qId:rec.qId,from:rec.percent??null,to:body.percent,at:new Date().toISOString(),owner});
    rec.percent=body.percent;
    rec.result=core.grade(rec.q,rec.userAnswer,body.percent);
    rec.ok=rec.result.status==="correct";
    grade(sub);
    schedule(db,a,sub,a.assignedStudents.find(st=>st.id===sub.studentId));
  }
  return sub;
}
function transact(db,body,action,now) {
  const code=String(body.code || "").trim().toUpperCase();
  const a=db.lmsAssignments?.[code];
  const student=a?.assignedStudents?.find(x=>x.id===body.studentId);
  if (!student || (student.pin && student.pin!==String(body.pin || "").trim()))
    reject(401,"INVALID_PIN","Không xác thực được học sinh.");
  if (a.revoked) reject(403,"REVOKED","Bài đã thu hồi.");
  const attemptId=body.attemptId;
  if (typeof attemptId!=="string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(attemptId))
    reject(400,"INVALID_ATTEMPT","Cần mã lượt hợp lệ.");
  const previous=(db.lmsSubmissions ||= []).filter(s=>s.assignmentId===a.id && s.studentId===student.id);
  const old=previous.find(s=>s.attemptId===attemptId);
  const qs=a.quizSnapshot.questions;
  const answers={};
  for (const q of qs) {
    const v=body.answers?.[q.id];
    answers[q.id]=Array.isArray(v) && core.kind(q)==="MCQ"?v.slice().sort():v??null;
  }
  const hash=digest(answers);
  const response=sub=>({ok:true,submission:view(a,sub),canReveal:reveal(a)});
  if (old) {
    if (action==="start") return {...response(old),completed:true};
    if (old.snapshotHash!==body.snapshotHash || (old.answerHash!==hash && old.requestHash!==hash))
      reject(409,"CONFLICT","Lượt đã được nộp với dữ liệu khác.");
    return response(old);
  }
  if (a.maxAttempts>0 && previous.length>=a.maxAttempts)
    reject(403,"MAX_ATTEMPTS_REACHED","Đã hết lượt làm bài.");
  if (a.openAt && now<Date.parse(a.openAt)) reject(403,"NOT_OPEN","Chưa đến giờ mở.");
  const key=JSON.stringify([a.id,student.id]);
  const sessions=db.lmsSessions ||= {};
  let session=sessions[key];
  if (action==="start") {
    if (!session) {
      if (a.deadline && now>Date.parse(a.deadline)) reject(403,"CLOSED","Đã hết hạn.");
      const end=Math.min(a.deadline?Date.parse(a.deadline):Infinity,a.durationMinutes>0?now+a.durationMinutes*60000:Infinity);
      session=sessions[key]={attemptId,startedAt:now,end:Number.isFinite(end)?end:null};
    }
    return {ok:true,student:{id:student.id,fullName:student.fullName,className:student.className,school:student.school},
      attemptId:session.attemptId,attemptNo:previous.length+1,startedAt:session.startedAt,serverNow:now,end:session.end,
      draft:session.draft||null,draftRevision:session.draftRevision||0,snapshotHash:a.snapshotHash,prevSubmissionsCount:previous.length};
  }
  if (!session || attemptId!==session.attemptId || body.snapshotHash!==a.snapshotHash)
    reject(409,"CONFLICT","Mã lượt hoặc phiên bản bài giao không khớp.");
  const late=session.end!=null && now>session.end;
  if (late && (!session.draft || action==="draft")) reject(403,"CLOSED","Đã hết hạn. Máy chủ chưa nhận được bài mới.");
  if (!body.answers || typeof body.answers!=="object" || Array.isArray(body.answers))
    reject(422,"INVALID_ANSWERS","Thiếu bài làm.");
  if (action==="draft") {
    if ((body.draftRevision??0)!==(session.draftRevision||0))
      reject(409,"STALE_DRAFT","Có nháp khác mới hơn. Bản này vẫn ở thiết bị.");
    session.draftRevision=(session.draftRevision||0)+1;
    session.draft=answers;
    session.savedAt=now;
    return {ok:true,attemptId,savedAt:now,draftRevision:session.draftRevision};
  }
  const accepted=late?session.draft:answers;
  const records=qs.map(q=>{
    const userAnswer=accepted[q.id];
    const result=core.grade(q,userAnswer);
    return {qId:q.id,q,picked:core.kind(q)==="MCQ" && Array.isArray(userAnswer)?userAnswer:[],userAnswer,result,ok:result.status==="correct"};
  });
  const sub={id:"sub_"+crypto.randomUUID(),attemptId,assignmentId:a.id,assignCode:a.code,quizTitle:a.title,
    studentId:student.id,studentName:student.fullName,attemptNo:previous.length+1,
    rulesVersion:1,snapshotHash:a.snapshotHash,answerHash:digest(accepted),requestHash:hash,records,totalQuestions:qs.length,
    startedAt:session.startedAt,submittedAt:new Date(late?session.savedAt:now).toISOString(),fromDraft:late,
    durationSec:Math.round(((late?session.savedAt:now)-session.startedAt)/1000),tabSwitches:Number(body.tabSwitches)||0,askTeacherIds:[]};
  grade(sub);
  db.lmsSubmissions.push(sub);
  delete sessions[key];
  schedule(db,a,sub,student);
  return response(sub);
}
module.exports={snapshot,digest,reveal,view,transact,mark};
