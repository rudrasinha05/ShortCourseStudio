import type {ReactNode} from "react";
import {STUDENT_PRIVACY_VERSION} from "@/lib/student-privacy";

export function StudentPrivacyConsent({children}: {children: ReactNode}) {
 return <label className="check">
  <input type="checkbox" name="consent" value="yes" required/>
  <span>{children} Read the <a href="/privacy" target="_blank" rel="noopener noreferrer">Student Privacy Notice (opens in a new tab)</a>.</span>
  <input type="hidden" name="privacy_version" value={STUDENT_PRIVACY_VERSION}/>
 </label>;
}
