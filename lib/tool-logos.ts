/** Known tools that courses mention, with a logo. Anything not listed here is not shown on the home page. */
export type ToolLogo={name:string;logo:string};
const TOOLS:{match:RegExp;name:string;logo:string}[]=[
 {match:/docker|compose/i,name:"Docker",logo:"docker"},
 {match:/jenkins/i,name:"Jenkins",logo:"jenkins"},
 {match:/terraform/i,name:"Terraform",logo:"terraform"},
 {match:/\baws\b|cloudwatch|amazon web/i,name:"AWS",logo:"aws"},
 {match:/mysql/i,name:"MySQL",logo:"mysql"},
 {match:/postgres/i,name:"PostgreSQL",logo:"postgresql"},
 {match:/sqlite/i,name:"SQLite",logo:"sqlite"},
 {match:/mongo/i,name:"MongoDB",logo:"mongodb"},
 {match:/git\/github|github/i,name:"GitHub",logo:"github"},
 {match:/\bgit\b/i,name:"Git",logo:"git"},
 {match:/linux/i,name:"Linux",logo:"linux"},
 {match:/bash/i,name:"Bash",logo:"bash"},
 {match:/\bgcc\b|clang|\bgdb\b|lldb/i,name:"GCC / Clang",logo:"gcc"},
 {match:/packet tracer|cisco/i,name:"Cisco Packet Tracer",logo:"cisco"},
 {match:/python/i,name:"Python",logo:"python"},
 {match:/jupyter/i,name:"Jupyter",logo:"jupyter"},
 {match:/numpy/i,name:"NumPy",logo:"numpy"},
 {match:/pandas/i,name:"pandas",logo:"pandas"},
 {match:/kubernetes|\bk8s\b/i,name:"Kubernetes",logo:"kubernetes"},
 {match:/ansible/i,name:"Ansible",logo:"ansible"},
];
export function toolLogoFor(raw:string):ToolLogo|null{
 const t=TOOLS.find(x=>x.match.test(raw));
 return t?{name:t.name,logo:"/tool-logos/"+t.logo+".svg"}:null;
}
