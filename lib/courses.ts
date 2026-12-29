
export type Day = [topic: string, practical: string];
export const CORE_TRACKS = ["C Programming","Data Analytics","Database Management Systems","Computer Networks","Computer Organisation & Architecture","Theory of Computation","Cloud Computing & DevOps","Operating Systems","Software Engineering","Web Development","Python Programming","Cybersecurity","Machine Learning","Data Structures & Algorithms"] as const;
export const GL_BAJAJ_TRACKS = [
 "Computer Science and Engineering",
 "Artificial Intelligence",
 "Artificial Intelligence and Machine Learning",
 "Data Science",
 "Computer Science and Information Technology",
 "Electrical and Computer Engineering",
 "Electronics and Communication Engineering",
 "Mechanical Engineering",
 "Computer Applications",
 "Business Administration",
 "Business Analytics",
] as const;
export const TRACKS = [...CORE_TRACKS,...GL_BAJAJ_TRACKS] as const;
export type Track = typeof TRACKS[number];
export const TRACK_DETAILS: Record<Track,{id:string;tag:string;label:string;description:string}> = {
 "Data Analytics":{id:"data-analytics",tag:"DA",label:"Data Analytics",description:"Analyse data with Python, probability, statistics, machine learning and deep learning."},
 "Database Management Systems":{id:"dbms",tag:"DB",label:"DBMS",description:"Design relational databases, write reports, tune queries and build data pipelines."},
 "Computer Networks":{id:"networks",tag:"CN",label:"Computer Networks",description:"Plan networks, configure switching and routing, and troubleshoot in a simulator."},
 "Computer Organisation & Architecture":{id:"coa",tag:"CA",label:"COA",description:"Explore the datapath, assembly language, arithmetic, memory and processor performance."},
 "Theory of Computation":{id:"toc",tag:"TC",label:"TOC",description:"Build automata, design grammars and examine what machines can compute."},
 "Cloud Computing & DevOps":{id:"cloud-devops",tag:"CD",label:"Cloud & DevOps",description:"Containerise, automate and deploy applications on the cloud with industry tools."},
 "Operating Systems":{id:"operating-systems",tag:"OS",label:"Operating Systems",description:"Understand processes, memory, scheduling, files and concurrency through hands-on labs."},
 "Software Engineering":{id:"software-engineering",tag:"SE",label:"Software Engineering",description:"Plan, build, test and ship software the way teams do in industry."},
 "Web Development":{id:"web-development",tag:"WD",label:"Web Development",description:"Build and deploy responsive websites and web apps."},
 "Python Programming":{id:"python-programming",tag:"PY",label:"Python Programming",description:"Write clear, tested Python from the basics to real projects."},
 "Cybersecurity":{id:"cybersecurity",tag:"SEC",label:"Cybersecurity",description:"Learn how systems are attacked and defended through practical exercises."},
 "Machine Learning":{id:"machine-learning",tag:"ML",label:"Machine Learning",description:"Train, evaluate and use machine learning models on real data."},
 "Data Structures & Algorithms":{id:"dsa",tag:"DSA",label:"Data Structures & Algorithms",description:"Solve problems with the right data structure and algorithm."},
 "C Programming":{id:"c-programming",tag:"C",label:"C Programming",description:"Build tested C programs, from control flow and strings to memory management, file handling and data structures."},
 "Computer Science and Engineering":{id:"computer-science-and-engineering",tag:"CSE",label:"Computer Science and Engineering",description:"Explore short courses in computer science and engineering."},
 "Artificial Intelligence":{id:"artificial-intelligence",tag:"AI",label:"Artificial Intelligence",description:"Explore short courses in artificial intelligence."},
 "Artificial Intelligence and Machine Learning":{id:"artificial-intelligence-and-machine-learning",tag:"AIML",label:"Artificial Intelligence and Machine Learning",description:"Explore short courses in artificial intelligence and machine learning."},
 "Data Science":{id:"data-science",tag:"DS",label:"Data Science",description:"Explore short courses in data science."},
 "Computer Science and Information Technology":{id:"computer-science-and-information-technology",tag:"CSIT",label:"Computer Science and Information Technology",description:"Explore short courses in computer science and information technology."},
 "Electrical and Computer Engineering":{id:"electrical-and-computer-engineering",tag:"EC",label:"Electrical and Computer Engineering",description:"Explore short courses in electrical and computer engineering."},
 "Electronics and Communication Engineering":{id:"electronics-and-communication-engineering",tag:"ECE",label:"Electronics and Communication Engineering",description:"Explore short courses in electronics and communication engineering."},
 "Mechanical Engineering":{id:"mechanical-engineering",tag:"ME",label:"Mechanical Engineering",description:"Explore short courses in mechanical engineering."},
 "Computer Applications":{id:"computer-applications",tag:"MCA",label:"Computer Applications",description:"Explore short courses in computer applications."},
 "Business Administration":{id:"business-administration",tag:"MBA",label:"Business Administration",description:"Explore short courses in business administration."},
 "Business Analytics":{id:"business-analytics",tag:"BA",label:"Business Analytics",description:"Explore short courses in business analytics."}
};
export type Course = { slug: string; track: Track; title: string; blurb: string; outcome: string; level: string; tools: string; days: Day[]; objectives?:string[]; instructor?:string; exclusive?:true; duration?:string; program?:string };
export const FEE = 2500;
export const PAISE = FEE * 100;
export const CRASH_SLUG="c-by-horesh-sir";
export const CRASH_TITLE="C Programming";
export const C_DAY_SLUGS:string[]=[];
export const cDayNumber=(slug:string)=>C_DAY_SLUGS.indexOf(slug)+1;
export const registrationSlug=(slug:string)=>cDayNumber(slug)?CRASH_SLUG:slug;
export const isCShortCourse=(slug:string)=>registrationSlug(slug)===CRASH_SLUG;
export const REGULAR_TRACKS = TRACKS.filter(track=>track!=="C Programming");
// There are no built-in courses: every course comes from the database (admin approval or the Add Course form).
export const COURSES:Course[]=[];
export const regularModules=(_track:Track):Course[]=>[];
export const getCourse=(_slug:string):Course|undefined=>undefined;
export const feeText = "₹2,500";
