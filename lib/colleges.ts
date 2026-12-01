// Colleges and universities in and around Greater Noida. Students not listed choose "Other" and type the name.
export const GREATER_NOIDA_COLLEGES=[
 "Accurate Institute of Management and Technology","Accurate Institute of Advanced Management","Bennett University","Delhi Technical Campus",
 "Dronacharya Group of Institutions","Galgotias College of Engineering and Technology","Galgotias Institute of Management and Technology",
 "Galgotias University","Gautam Buddha University","GNIOT Institute of Management Studies","Greater Noida Institute of Technology (GNIOT)",
 "IIMT College of Engineering","IIMT Institute of Management","JIMS Engineering Management Technical Campus","KCC Institute of Technology and Management",
 "KCC Institute of Legal and Higher Education","Lloyd Business School","Lloyd Institute of Engineering and Technology","Lloyd Law College",
 "Mangalmay Institute of Engineering and Technology","Mangalmay Institute of Management and Technology","NIET — Noida Institute of Engineering and Technology",
 "Noida International University","Sharda University","Shiv Nadar University","Sunderdeep Engineering College",
] as const;
export const OTHER_COLLEGE="__other";
export const GLBAJAJ="__glbajaj";
// A saved name is a listed college, or free text from the "Other" option.
export const isListedCollege=(name:string)=>(GREATER_NOIDA_COLLEGES as readonly string[]).includes(name);
