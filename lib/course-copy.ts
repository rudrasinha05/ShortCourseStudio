import type {Course} from "./courses";

const AWS_CLOUD = "faculty-3d7f55c0-8cca-4909-bd92-0406d276a7d7";
const C_UNMASKED = "faculty-df9102dc-34e4-48b4-adce-5efcf877b220";

const AWS_CLOUD_SUMMARY = "Containerise an app with Docker. Automate its deployment with Jenkins and Terraform. Verify the release on AWS.";
const C_UNMASKED_SUMMARY = "Trace pointers and inspect memory. Debug allocation errors. Verify how C programs behave with guided labs.";

export function applyCourseCopy<T extends Course>(course:T,savedIntroduction?:string|null):T{
 // Legacy editorial copy is a default, never an override of a saved admin introduction.
 if(course.slug===AWS_CLOUD){
  return {
   ...course,
   title:course.title==="AWS Cloud & DevOps"?"AWS Cloud & DevOps: Build, Automate, Deploy":course.title,
   blurb:savedIntroduction??AWS_CLOUD_SUMMARY,
   level:course.level.replace(/^Basic front-end technologies and a basic understanding of how AI works\.?$/i,"Familiarity with front-end technologies and core AI concepts"),
  };
 }
 if(course.slug===C_UNMASKED){
  return {
   ...course,
   title:course.title.replace(/C Unmasked: C Programming Internals and Technical Interview Preparation/i,"C Unmasked: Trace, Debug and Understand C"),
   blurb:savedIntroduction??C_UNMASKED_SUMMARY,
  };
 }
 return course;
}
