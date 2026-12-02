import {testRequest,json} from "@/lib/assessment-access";
import {recordEvent} from "@/lib/assessments";
export const dynamic="force-dynamic";
// Autosaves answers and records proctoring events ("save" is not a violation).
export async function POST(req:Request){
 const t=await testRequest(req);if(t.error)return t.error;
 const kind=typeof t.body.kind==="string"&&/^[a-z-]{2,30}$/.test(t.body.kind)?t.body.kind:"other";
 return json(await recordEvent(t.studentId,t.app,t.day,kind,t.body.answers));
}
