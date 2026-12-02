import {testRequest,json} from "@/lib/assessment-access";
import {submitSession} from "@/lib/assessments";
export const dynamic="force-dynamic";
export async function POST(req:Request){
 const t=await testRequest(req);if(t.error)return t.error;
 return json({result:await submitSession(t.studentId,t.app,t.day,t.body.answers)});
}
