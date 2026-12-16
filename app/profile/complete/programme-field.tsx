"use client";

import {useEffect,useState} from "react";

const otherProgramme = "other-programme";

const engineeringBranches = [
 "Computer Science and Engineering (CSE)",
 "CSE (Artificial Intelligence)",
 "CSE (Artificial Intelligence and Machine Learning)",
 "CSE (Data Science)",
 "CSE (Cyber Security)",
 "CSE (Internet of Things)",
 "CSE (Hindi)",
 "Computer Science and Information Technology (CSIT)",
 "Computer Engineering",
 "Information Technology (IT)",
 "Artificial Intelligence and Data Science",
 "Artificial Intelligence and Machine Learning",
 "Electronics and Communication Engineering (ECE)",
 "Electrical and Computer Engineering",
 "Electrical and Electronics Engineering (EEE)",
 "Electrical Engineering",
 "Electronics and Instrumentation Engineering",
 "Mechanical Engineering",
 "Civil Engineering",
 "Chemical Engineering",
 "Biotechnology",
 "Biomedical Engineering",
 "Aerospace Engineering",
 "Automobile Engineering",
 "Mechatronics",
 "Robotics and Automation",
 "VLSI Design",
];

const programmeGroups = [
 {label:"B.Tech", options:engineeringBranches.map(branch=>"B.Tech — "+branch)},
 {label:"M.Tech", options:engineeringBranches.map(branch=>"M.Tech — "+branch)},
 {label:"B.E. and M.E.", options:[
  ...engineeringBranches.map(branch=>"B.E. — "+branch),
  "M.E. — Computer Science and Engineering (CSE)", "M.E. — Electronics and Communication Engineering (ECE)",
  "M.E. — Mechanical Engineering", "M.E. — Civil Engineering",
 ]},
 {label:"Computer applications and science", options:[
  "BCA", "BCA — Data Science", "BCA — Artificial Intelligence", "BCA — Cyber Security",
  "MCA", "MCA — Data Science", "MCA — Artificial Intelligence", "MCA — Cyber Security",
  "B.Sc. — Computer Science", "B.Sc. — Information Technology", "B.Sc. — Data Science",
  "B.Sc. — Mathematics", "B.Sc. — Statistics", "B.Sc. — Physics", "B.Sc. — Chemistry", "B.Sc. — Biotechnology",
  "M.Sc. — Computer Science", "M.Sc. — Information Technology", "M.Sc. — Data Science",
  "M.Sc. — Artificial Intelligence", "M.Sc. — Mathematics", "M.Sc. — Statistics", "M.Sc. — Physics",
 ]},
 {label:"Management and commerce", options:[
  "BBA", "BBA — Business Analytics", "BBA — Finance", "BBA — Marketing",
  "MBA", "MBA — Business Analytics", "MBA — Finance", "MBA — Marketing",
  "MBA — Human Resources", "MBA — Operations", "MBA — Information Technology",
  "B.Com.", "B.Com. (Honours)", "M.Com.", "PGDM",
 ]},
 {label:"Diploma and other degrees", options:[
  "Diploma — Computer Science and Engineering", "Diploma — Information Technology",
  "Diploma — Electronics and Communication Engineering", "Diploma — Electrical Engineering",
  "Diploma — Mechanical Engineering", "Diploma — Civil Engineering",
  "B.A. — Economics", "B.A. — Other specialization", "B.Des.", "B.Arch.",
  "B.Pharm.", "B.Voc.", "Integrated B.Tech / M.Tech", "Ph.D.",
 ]},
];

export function ProgrammeField({saved,onChange}: {saved: string;onChange?:(programme:string)=>void}) {
 const listed = programmeGroups.some(group=>group.options.includes(saved));
 const [choice,setChoice] = useState(listed ? saved : saved ? otherProgramme : "");
 const [custom,setCustom] = useState(listed ? "" : saved);
 const isOther = choice === otherProgramme;
 useEffect(()=>{onChange?.(isOther?"other-programme":choice);},[choice,isOther,onChange]);

 return <div className="programme-field">
  <label>Programme and branch *
   <select name={isOther ? undefined : "programme"} required value={choice} onChange={event=>setChoice(event.target.value)}>
    <option value="" disabled>Select your programme and branch</option>
    {programmeGroups.map(({label,options})=><optgroup label={label} key={label}>
     {options.map(option=><option key={option} value={option}>{option}</option>)}
    </optgroup>)}
    <option value={otherProgramme}>Other — my programme or branch is not listed</option>
   </select>
  </label>
  {isOther&&<label>Enter your programme and branch *
   <input name="programme" required minLength={2} maxLength={100} value={custom} onChange={event=>setCustom(event.target.value)}/>
  </label>}
 </div>;
}
