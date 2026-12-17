// Turns text pulled from a PDF / .txt question paper into draft multiple-choice questions.
// Tolerant on purpose (Q1. / 1) / Q: ..., A) / (a) / a., "Answer: B" / "Ans - b"). Pure functions, no imports,
// so the browser builder and the tests share the exact same code.
export type DraftQuestion={q:string;options:string[];answer:number};
export type ImportResult={questions:DraftQuestion[];notes:string[]};

const QUESTION=/^(?:Q(?:uestion)?\s*\.?\s*\d*\s*[:.)\-]|\d{1,3}\s*[.)])\s*(.+)$/i;
const OPTION=/^\(?([A-F])\s*[).:\-]\s*(.+)$/i;
const ANSWER=/^(?:correct\s+)?(?:answer|ans|key)\s*(?:is)?\s*[:=\-]?\s*\(?([A-F])\)?\b/i;

export function importQuestions(raw:string):ImportResult{
 const lines=raw.replace(/\r/g,"").replace(/\u00a0/g," ").split("\n").map(l=>l.replace(/\s+/g," ").trim()).filter(Boolean);
 const out:DraftQuestion[]=[],notes:string[]=[];
 let cur:DraftQuestion|null=null,last:"q"|"o"|null=null;
 const flush=()=>{
  if(!cur)return;
  if(cur.options.length>=2)out.push(cur);
  else notes.push("Skipped \""+cur.q.slice(0,50)+"\": it needs at least two options.");
  cur=null;last=null;
 };
 for(const line of lines){
  const a=ANSWER.exec(line);
  if(a&&cur){cur.answer=a[1].toUpperCase().charCodeAt(0)-65;last=null;continue;}
  const o=OPTION.exec(line);
  if(o&&cur&&o[1].toUpperCase().charCodeAt(0)-65===cur.options.length){cur.options.push(o[2].trim());last="o";continue;}
  const q=QUESTION.exec(line);
  // "Q..." always starts a new question; a bare "1." line only does once the current one has options (so wrapped text is not split).
  if(q&&(!cur||/^Q/i.test(line)||cur.options.length>=2)){flush();cur={q:q[1].trim(),options:[],answer:-1};last="q";continue;}
  if(cur){
   if(last==="o"&&cur.options.length)cur.options[cur.options.length-1]+=" "+line;
   else cur.q+=" "+line;
  }
 }
 flush();
 const limited=out.slice(0,30);
 if(out.length>30)notes.push("Only the first 30 questions were kept (the limit for one test).");
 for(const [i,q] of limited.entries()){
  q.q=q.q.slice(0,400);q.options=q.options.slice(0,6).map(o=>o.slice(0,200));
  if(q.answer>=q.options.length)q.answer=-1;
  if(q.answer<0)notes.push("Question "+(i+1)+" has no answer yet. Pick the correct option.");
 }
 if(!limited.length)notes.push("No questions found. Use the layout: Q: question, A) option, B) option, Answer: B.");
 return {questions:limited,notes};
}

export const draftToText=(qs:DraftQuestion[])=>qs.map(q=>"Q: "+q.q+"\n"+q.options.map((o,i)=>String.fromCharCode(65+i)+") "+o).join("\n")+"\nAnswer: "+String.fromCharCode(65+q.answer)).join("\n\n");

export const sampleQuestionPaper=`Q: What does HTML stand for?
A) HyperText Markup Language
B) High Tech Modern Language
C) Home Tool Markup Language
Answer: A

Q: Which tag creates a hyperlink?
A) <link>
B) <a>
Answer: B
`;
