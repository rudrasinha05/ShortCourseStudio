import {z} from "zod";

export const teachingDetailsPrefix="course-teaching-details:";
const teachingDetailsSchema=z.object({
 hours:z.number().positive().max(500).multipleOf(.25),
 lectures:z.number().int().min(1).max(365),
 facultyId:z.string().uuid().optional(),
 qualification:z.string().max(150).optional(),
});

export function parseTeachingDetails(hours:string,lectures:string){
 return teachingDetailsSchema.safeParse({hours:Number(hours),lectures:Number(lectures)}).data;
}

export function readTeachingDetails(value?:string){
 if(!value)return undefined;
 try{return teachingDetailsSchema.safeParse(JSON.parse(value)).data;}catch{return undefined;}
}

// The approved AWS syllabus predates structured approval metadata.
export const existingTeachingDetails:Readonly<Partial<Record<string,z.infer<typeof teachingDetailsSchema>>>>={
 "faculty-3d7f55c0-8cca-4909-bd92-0406d276a7d7":{hours:15,lectures:5},
};
