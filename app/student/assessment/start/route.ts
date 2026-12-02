import {testRequest,json} from "@/lib/assessment-access";
import {startSession,MAX_VIOLATIONS} from "@/lib/assessments";
export const dynamic="force-dynamic";
// Starts (or resumes) the timed test and returns the questions, without the answer key.
export async function POST(req:Request){
 const t=await testRequest(req);if(t.error)return t.error;
 const r=await startSession(t.studentId,t.app,t.day);
 if(r.state!=="started")return json({state:r.state});
 return json({state:"started",deadline:r.session.deadline,now:Date.now(),violations:r.session.violations,maxViolations:MAX_VIOLATIONS,answers:r.session.answers,
  questions:r.test.questions.map(q=>({q:q.q,options:q.options}))});
}
