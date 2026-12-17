import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import ts from "typescript";
const src=ts.transpileModule(readFileSync("lib/question-import.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {importQuestions,draftToText,sampleQuestionPaper}=await import("data:text/javascript;base64,"+Buffer.from(src).toString("base64"));

test("question paper import accepts the documented format and round-trips to the strict saver format",()=>{
 const r=importQuestions(sampleQuestionPaper);
 assert.equal(r.questions.length,2);assert.deepEqual(r.notes,[]);
 assert.equal(r.questions[0].answer,0);
 assert.equal(draftToText(r.questions).split("\n\n").length,2);assert.match(draftToText(r.questions),/^Q: What does HTML stand for\?\nA\) HyperText Markup Language\nB\) .*\nC\) .*\nAnswer: A\n\nQ:/);
});
test("import tolerates numbered questions, (a) options, wrapped lines and Ans: keys; flags missing answers",()=>{
 const r=importQuestions("1. What is 2+2?\n(a) 3\n(b) 4\n(c) 5\nAns: b\n2) Capital of India\nwrapped\nA. Delhi\nB. Mumbai\nCorrect answer: (A)\n3. No answer\nA) x\nB) y");
 assert.equal(r.questions.length,3);
 assert.equal(r.questions[0].answer,1);assert.equal(r.questions[1].q,"Capital of India wrapped");assert.equal(r.questions[2].answer,-1);
 assert.ok(r.notes.some(n=>/Question 3 has no answer/.test(n)));
 assert.equal(importQuestions("hello world").questions.length,0);
});
test("pdf.js is self-hosted for the builder, no third-party script",()=>{
 assert.ok(existsSync("public/vendor/pdfjs/pdf.min.js")&&existsSync("public/vendor/pdfjs/pdf.worker.min.js"));
 assert.doesNotMatch(readFileSync("app/test-builder.tsx","utf8"),/https?:\/\/(?!www\.w3)/);
});
