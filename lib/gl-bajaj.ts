// Facts about GL Bajaj Institute of Technology and Management, as published on https://www.glbitm.org/ (checked 5 Dec 2026).
// Only what the official site states is listed here. Placement numbers are GL Bajaj's own published figures.
export const GLB_SITE="https://www.glbitm.org/";
export const GLB_ADDRESS="Plot No. 2, APJ Abdul Kalam Road, Knowledge Park 3, Greater Noida, Uttar Pradesh 201306";
export const GLB_HELPLINE={label:"8010-000-234",tel:"+918010000234"};
export const GLB_RECOGNITION:[string,string,string][]=[
 ["NAAC A+","Accreditation","Awarded in its very first cycle"],
 ["4 Stars","IIC All India Rating 2025","Institution's Innovation Council, Ministry of Education"],
 ["Diamond","QS I-GAUGE rating","All India Rating 2022"],
 ["Top 200","Engineering colleges in India","Listed in the All India Ranking (2023–2025)"],
];
export const GLB_BTECH=["Computer Science & Engineering","CSE (Artificial Intelligence)","CSE (AI & Machine Learning)","CSE (Data Science)","Computer Science & Information Technology","Electrical & Computer Engineering","Electronics & Communication Engineering","Mechanical Engineering"];
export const GLB_PG=["MBA","MBA (Business Analytics)","MCA"];
// icon: keys of BRAND_ICONS (lib/brand-icons.ts); "glyph" picks a generic symbol for things that are not companies.
export type GlbItem={name:string;icons?:string[];glyph?:"vr"|"robot"|"idea"};
export const GLB_CENTRES:GlbItem[]=[{name:"Cisco",icons:["cisco"]},{name:"Palo Alto Networks",icons:["paloalto"]},{name:"NVIDIA AI Learning & Research Centre",icons:["nvidia"]},{name:"AICTE Idea Lab",glyph:"idea"},{name:"AR / VR",glyph:"vr"},{name:"Advanced Robotics Lab",glyph:"robot"},{name:"Wipro–Oracle",icons:["wipro","oracle"]}];
export const GLB_FACILITIES:{name:string;icon:string}[]=[{name:"Labs",icon:"lab"},{name:"Library",icon:"library"},{name:"Computer centre",icon:"computer"},{name:"Auditorium",icon:"mic"},{name:"Hostels",icon:"bed"},{name:"Sports & gym",icon:"gym"},{name:"Transport",icon:"bus"},{name:"Medical facility",icon:"medical"},{name:"Language & communication lab",icon:"language"},{name:"Psychology counsellor",icon:"care"},{name:"Incubation centre",icon:"rocket"},{name:"NPTEL local chapter",icon:"course"}];
export const GLB_PLACEMENT:[string,string][]=[["57 LPA","Highest package"],["6 LPA","Average, engineering"],["600+","Recruiters"]];
export const GLB_RECRUITERS:GlbItem[]=[{name:"Accenture",icons:["accenture"]},{name:"Autodesk",icons:["autodesk"]},{name:"Capgemini"},{name:"Commvault"},{name:"Cisco",icons:["cisco"]},{name:"Cognizant",icons:["cognizant"]},{name:"JP Morgan Chase & Co"}];
