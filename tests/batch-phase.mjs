import test from "node:test";
import assert from "node:assert/strict";
import {admissionState,attendanceEligibility,autoOpens,batchPhase,isLocked,lateAdmitted,minStudentsAlert,parseExtras,validPass} from "../lib/batch-phase.ts";

const day=86400000,now=Date.parse("2027-01-10T00:00:00Z");
const course=(o={})=>({status:"open",startAt:Date.parse("2027-01-20T10:00:00+05:30"),...o});

test("settings JSON is parsed safely and bad values are dropped",()=>{
 assert.deepEqual(parseExtras(null),{});
 assert.deepEqual(parseExtras("not json"),{});
 assert.deepEqual(parseExtras("[1,2]"),{});
 const x=parseExtras(JSON.stringify({opensAt:"2027-01-01T00:00:00Z",minStudents:5,attendanceMin:75,completedAt:"nope",passes:[{h:"a",email:"x@y.z",exp:"2027-01-12T00:00:00Z"},{h:1}],lateApps:["SCS-1",2]}));
 assert.equal(x.minStudents,5);assert.equal(x.attendanceMin,75);assert.equal(x.completedAt,undefined);
 assert.equal(x.passes.length,1);assert.deepEqual(x.lateApps,["SCS-1"]);
 assert.equal(parseExtras(JSON.stringify({minStudents:0,attendanceMin:150})).minStudents,undefined);
 assert.equal(parseExtras(JSON.stringify({attendanceMin:150})).attendanceMin,undefined);
});

test("phase follows the batch life: scheduled, running, completed, archived, cancelled",()=>{
 assert.equal(batchPhase(course(),{},now),"scheduled");
 assert.equal(batchPhase(course({startAt:Date.parse("2027-01-05T10:00:00+05:30")}),{},now),"running");
 assert.equal(batchPhase(course({visibility:"draft"}),{},now),"draft");
 const done=new Date(now-10*day).toISOString();
 assert.equal(batchPhase(course(),{completedAt:done},now),"completed");
 assert.equal(batchPhase(course(),{completedAt:new Date(now-91*day).toISOString()},now),"archived");
 assert.equal(batchPhase(course(),{cancelledAt:done,completedAt:done},now),"cancelled");
 assert.equal(isLocked({completedAt:done}),true);assert.equal(isLocked({}),false);
});

test("admission state is a separate meter from the batch phase",()=>{
 assert.equal(admissionState(course(),{}),"open");
 assert.equal(admissionState(course({status:"soon"}),{}),"not-yet-open");
 assert.equal(admissionState(course({status:"closed"}),{}),"closed");
 assert.equal(admissionState(course({intakePaused:true}),{}),"paused");
 assert.equal(admissionState(course({intakeConstraint:"deadline"}),{}),"closed");
 assert.equal(admissionState(course({intakeConstraint:"full"}),{}),"full");
 assert.equal(admissionState(course(),{completedAt:new Date(now).toISOString()}),"closed");
});

test("admission opens by itself only for a saved 'soon' batch whose time has come",()=>{
 const past=new Date(now-day).toISOString(),future=new Date(now+day).toISOString();
 assert.equal(autoOpens("soon",{opensAt:past},now),true);
 assert.equal(autoOpens("soon",{opensAt:future},now),false);
 assert.equal(autoOpens("soon",{},now),false);
 assert.equal(autoOpens("closed",{opensAt:past},now),false,"never reopens a closed batch");
 assert.equal(autoOpens("soon",{opensAt:past,completedAt:past},now),false);
 assert.equal(autoOpens("soon",{opensAt:past,cancelledAt:past},now),false);
});

test("minimum students alert appears only close to or after the deadline",()=>{
 const close=(d)=>new Date(now+d*day).toISOString();
 assert.equal(minStudentsAlert({minStudents:10},4,close(10),now),null);
 assert.equal(minStudentsAlert({minStudents:10},4,close(2),now),"deadline-near");
 assert.equal(minStudentsAlert({minStudents:10},4,close(-1),now),"deadline-passed");
 assert.equal(minStudentsAlert({minStudents:10},10,close(-1),now),null);
 assert.equal(minStudentsAlert({},0,close(-1),now),null);
 assert.equal(minStudentsAlert({minStudents:10},4,"",now),null);
});

test("attendance rule decides certificate eligibility",()=>{
 assert.deepEqual(attendanceEligibility(3,5,undefined),{eligible:true,percent:60,min:0});
 assert.equal(attendanceEligibility(3,5,75).eligible,false);
 assert.equal(attendanceEligibility(4,5,75).eligible,true);
 assert.equal(attendanceEligibility(0,0,75).eligible,true);
});

test("a late pass works once, for one email, before it expires",()=>{
 const x={passes:[{h:"abc",email:"s@x.in",exp:new Date(now+day).toISOString()}]};
 assert.equal(validPass(x,"abc","S@x.in",now),true);
 assert.equal(validPass(x,"abc","other@x.in",now),false);
 assert.equal(validPass(x,"zzz","s@x.in",now),false);
 assert.equal(validPass(x,"abc","s@x.in",now+2*day),false);
 assert.equal(validPass({passes:[{...x.passes[0],app:"SCS-1"}]},"abc","s@x.in",now),false,"already used");
 assert.equal(lateAdmitted({lateApps:["SCS-1"]},"SCS-1"),true);
 assert.equal(lateAdmitted({},"SCS-1"),false);
});

import {describeTimeChange,justConfirmed,lifecycle,shouldAutoClose,shouldAutoComplete,tickDue} from "../lib/batch-phase.ts";
test("automatic steps only fire when asked and only once",()=>{
 const start=Date.parse("2027-01-10T10:00:00+05:30");
 assert.equal(shouldAutoClose("open",{autoClose:true},start,start+1),true);
 assert.equal(shouldAutoClose("open",{autoClose:true},start,start-1),false,"not before the start");
 assert.equal(shouldAutoClose("open",{},start,start+1),false,"off by default");
 assert.equal(shouldAutoClose("closed",{autoClose:true},start,start+1),false);
 assert.equal(shouldAutoClose("open",{autoClose:true,closedAtStart:"2027-01-10T05:00:00Z"},start,start+1),false,"never twice");
 const end=Date.parse("2027-01-15T20:00:00+05:30");
 assert.equal(shouldAutoComplete({autoComplete:true},end,start,end+23*3600000),false,"waits 24 hours");
 assert.equal(shouldAutoComplete({autoComplete:true},end,start,end+24*3600000),true);
 assert.equal(shouldAutoComplete({},end,start,end+99*3600000),false);
 assert.equal(shouldAutoComplete({autoComplete:true,completedAt:"2027-01-16T00:00:00Z"},end,start,end+99*3600000),false);
 assert.equal(shouldAutoComplete({autoComplete:true},undefined,start,end+99*3600000),false,"no classes, no auto completion");
});
test("batch confirmed fires once when the minimum is reached",()=>{
 assert.equal(justConfirmed({minStudents:3},2),false);
 assert.equal(justConfirmed({minStudents:3},3),true);
 assert.equal(justConfirmed({minStudents:3,confirmedAt:"2027-01-01T00:00:00Z"},9),false);
 assert.equal(justConfirmed({},9),false);
 assert.equal(parseExtras(JSON.stringify({autoClose:true,autoComplete:"yes",confirmedAt:"2027-01-01T00:00:00Z"})).autoComplete,undefined);
 assert.equal(parseExtras(JSON.stringify({autoClose:true})).autoClose,true);
});
test("the tick is throttled and the timeline marks the current stage",()=>{
 assert.equal(tickDue(undefined,1e9),true);
 assert.equal(tickDue(1e9,1e9+5*60000),false);
 assert.equal(tickDue(1e9,1e9+10*60000),true);
 const t=lifecycle("running","closed");
 assert.deepEqual(t.map(s=>s.state),["done","done","done","now","next","next"]);
 assert.equal(lifecycle("cancelled","closed").every(s=>s.state==="next"),true);
});
test("class time changes are described, new times are not 'changes'",()=>{
 const a=[{day:1,starts_at:"2027-01-10T18:00",ends_at:"2027-01-10T19:00"},{day:2,starts_at:"",ends_at:""}];
 const b=[{day:1,starts_at:"2027-01-10T19:00",ends_at:"2027-01-10T20:00"},{day:2,starts_at:"2027-01-11T18:00",ends_at:"2027-01-11T19:00"}];
 const d=describeTimeChange(a,b);
 assert.equal(d.length,1);assert.match(d[0],/Day 1/);
 assert.deepEqual(describeTimeChange(a,a),[]);
});

import {passGivesSeat} from "../lib/batch-phase.ts";
test("only a pass issued with the seat option gives a seat",()=>{
 const x=parseExtras(JSON.stringify({passes:[{h:"a",email:"a@b.c",exp:"2027-02-01T00:00:00Z",seat:true},{h:"b",email:"b@b.c",exp:"2027-02-01T00:00:00Z"}]}));
 assert.equal(passGivesSeat(x,"a"),true);
 assert.equal(passGivesSeat(x,"b"),false);
 assert.equal(passGivesSeat(x,"zzz"),false);
});

// ---- batch flow and application window ----
import {batchFlow,windowError} from "../lib/batch-phase.ts";
test("batch flow reads in one direction and marks the current stage",()=>{
 const now=Date.parse("2027-01-10T00:00:00Z"),day=86400000;
 const flow=(o)=>batchFlow({status:"open",enrolled:0,now,...o}).map(s=>s.state).join(",");
 assert.equal(flow({status:"soon"}),"next,todo,todo,todo,todo");
 assert.equal(flow({status:"open",closesAt:new Date(now+3*day).toISOString()}),"now,next,todo,todo,todo");
 assert.equal(flow({status:"closed"}),"done,done,now,next,todo");
 assert.equal(flow({status:"open",closesAt:new Date(now-day).toISOString()}),"done,done,now,next,todo");
 assert.equal(flow({status:"closed",startAt:now-day}),"done,done,done,now,next");
 assert.equal(flow({status:"closed",startAt:now-5*day,completedAt:new Date(now-day).toISOString()}),"done,done,done,done,done");
 assert.equal(flow({status:"open",cancelledAt:new Date(now).toISOString()}),"todo,todo,todo,todo,todo");
 const s=batchFlow({status:"closed",enrolled:12,closesAt:"2027-01-09T18:30:00.000Z",now});
 assert.equal(s[1].detail,"10 Jan 2027, 12:00 AM IST");assert.equal(s[2].detail,"12 students enrolled");assert.equal(s[3].detail,"To be announced");
});
test("a new batch needs a close date and an open time",()=>{
 const now=Date.parse("2027-01-10T00:00:00Z");
 assert.match(windowError(true,"","",now),/close date/);
 assert.match(windowError(true,"","2027-01-05T10:00",now),/future/);
 assert.match(windowError(false,"","2027-02-05T10:00",now),/when applications open/);
 assert.match(windowError(false,"2027-02-06T10:00","2027-02-05T10:00",now),/close after they open/);
 assert.match(windowError(true,"","2027-02-30T10:00",now),/valid/);
 assert.equal(windowError(true,"","2027-02-05T10:00",now),null);
 assert.equal(windowError(false,"2027-01-20T10:00","2027-02-05T10:00",now),null);
});
