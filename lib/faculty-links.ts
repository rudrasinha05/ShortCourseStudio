import {db} from "./enrollment";

export const facultyLinkFields=[
 {name:"linkedin",label:"LinkedIn",placeholder:"https://www.linkedin.com/in/your-name"},
 {name:"github",label:"GitHub",placeholder:"https://github.com/your-name"},
 {name:"website",label:"Professional website",placeholder:"https://your-website.example"},
] as const;

type FacultyLinkName=(typeof facultyLinkFields)[number]["name"];
type FacultyLinks=Partial<Record<FacultyLinkName,string>>;
const prefix="faculty-social-links:";
const key=(id:string)=>prefix+id;

function normaliseFacultyLink(name:FacultyLinkName,value:string):string|null{
 const handle=value.replace(/^@/,"");
 if(name!=="website"&&/^[\p{L}\p{N}][\p{L}\p{N}_-]*$/u.test(handle)){
  value=name==="linkedin"?"linkedin.com/in/"+handle:"github.com/"+handle;
 }
 try{
  const url=new URL(/^[a-z][a-z\d+.-]*:/i.test(value)?value:"https://"+value);
  if(!["https:","http:"].includes(url.protocol)||url.username||url.password||url.port||!url.hostname.includes("."))return null;
  url.protocol="https:";
  if(name==="linkedin"){
   if(!/^(?:(?:www|[a-z]{2})\.)?linkedin\.com$/i.test(url.hostname)||!/^\/(?:in\/[^/]+|pub\/[^/]+(?:\/[^/]+){0,3})\/?$/i.test(url.pathname))return null;
   url.hostname="www.linkedin.com";
  }
  if(name==="github"){
   if(!["github.com","www.github.com"].includes(url.hostname)||!/^\/[a-z\d-]+\/?$/i.test(url.pathname))return null;
   url.hostname="github.com";
  }
  if(name!=="website"){url.search="";url.hash="";}
  return url.href.length<=300?url.href:null;
 }catch{return null;}
}

export function readFacultyLinks(read:(name:FacultyLinkName)=>string){
 const links:FacultyLinks={};
 for(const {name} of facultyLinkFields){
  const value=read(name).trim();
  if(!value)continue;
  const link=value.length<=1000?normaliseFacultyLink(name,value):null;
  if(!link)return {invalid:name} as const;
  links[name]=link;
 }
 return {links} as const;
}

export async function getFacultyLinks(id:string):Promise<FacultyLinks>{
 const row=await db().prepare("SELECT value FROM admin_settings WHERE key=?").bind(key(id)).first<string>("value");
 return decodeFacultyLinks(row);
}

function decodeFacultyLinks(row:string|null):FacultyLinks{
 if(!row)return {};
 try{
  const data=JSON.parse(row) as FacultyLinks;
  return readFacultyLinks(name=>typeof data?.[name]==="string"?data[name]:"").links??{};
 }catch{return {};}
}

export async function getDirectoryFacultyLinks(){
 const {results}=await db().prepare("SELECT key,value FROM admin_settings WHERE key LIKE ?").bind(prefix+"%").all<{key:string;value:string}>();
 return new Map(results.map(({key,value})=>[key.slice(prefix.length),decodeFacultyLinks(value)]));
}

// Run immediately after the guarded profile UPDATE in the same batch.
export function writeFacultyLinks(id:string,links:FacultyLinks){
 return db().prepare(`INSERT INTO admin_settings(key,value,updated_at)
  SELECT ?,?,? WHERE changes()>0
  ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at`)
  .bind(key(id),JSON.stringify(links),new Date().toISOString());
}
