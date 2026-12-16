// CodeChef username check. Only a definite "not found" (404) rejects; a network problem returns "unknown" and never blocks a student.
export async function codechefStatus(user:string):Promise<"found"|"missing"|"unknown"> {
 try{
  const r=await fetch("https://www.codechef.com/users/"+encodeURIComponent(user),{method:"GET",redirect:"manual",headers:{"user-agent":"ShortCourseStudio profile check"},signal:AbortSignal.timeout(4000)});
  return r.status===404?"missing":r.status>=500||r.status===429?"unknown":"found";
 }catch{return "unknown";}
}
export const codechefExists=async(user:string)=>(await codechefStatus(user))!=="missing";
