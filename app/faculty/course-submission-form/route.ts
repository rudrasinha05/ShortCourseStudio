/// <reference types="vite/client" />

import form from "@/docs/Faculty_Course_Submission_Form_Blank.pdf?inline";
import {facultyIdentity} from "@/lib/faculty-auth";
import {facultyFor} from "@/lib/portals";

export const dynamic = "force-dynamic";

const headers = {
 "Cache-Control": "private, no-store",
 "X-Content-Type-Options": "nosniff",
};

export async function GET(request: Request) {
 const identity = await facultyIdentity(request.headers);
 if (!identity || !(await facultyFor(identity))) {
  return new Response(null, {status: 403, headers});
 }

 const pdf = Uint8Array.from(atob(form.slice(form.indexOf(",") + 1)), byte => byte.charCodeAt(0));
 return new Response(pdf, {
  headers: {
   ...headers,
   "Content-Type": "application/pdf",
   "Content-Disposition": 'attachment; filename="Faculty_Course_Submission_Form_Blank.pdf"',
  },
 });
}
