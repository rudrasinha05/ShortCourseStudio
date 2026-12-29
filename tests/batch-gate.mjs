import test from "node:test";
import assert from "node:assert/strict";
import {batchGate,canApply,applicationsOpen,CLOSED_PAYMENT_MESSAGE} from "../lib/batch-gate.ts";

const open={status:"open",schedule:"1 Jan 2027, 10:00 am",mode:"online",batch:"batch-1",intakeConstraint:null};
const as=(o)=>({...open,...o});

test("open batch accepts apply, pay and slip",()=>{
 for(const a of ["apply","pay","slip"])assert.equal(batchGate(open,a,"batch-1").ok,true);
 assert.equal(canApply(open),true);
});
test("deadline closes apply, payment and offline slip with the same wording",()=>{
 const c=as({intakeConstraint:"deadline"});
 const apply=batchGate(c,"apply","batch-1");
 assert.equal(apply.ok,false);assert.equal(apply.code,"deadline");
 for(const a of ["pay","slip"]){const g=batchGate(c,a,"batch-1");assert.equal(g.ok,false);assert.equal(g.code,"deadline");assert.equal(g.message,CLOSED_PAYMENT_MESSAGE);}
});
test("full batch closes new applications but still lets an applied student pay",()=>{
 const c=as({intakeConstraint:"full"});
 assert.equal(batchGate(c,"apply","batch-1").code,"full");
 assert.equal(batchGate(c,"pay","batch-1").ok,true);
});
test("paused, closed and announced states give distinct codes",()=>{
 assert.equal(batchGate(as({intakePaused:true}),"apply").code,"paused");
 assert.equal(batchGate(as({status:"closed"}),"apply").code,"closed");
 assert.equal(batchGate(as({status:"soon"}),"apply").code,"not-open");
 assert.equal(batchGate(null,"apply").code,"not-open");
});
test("a different batch never blocks money for an older batch, and cannot apply to a stale batch",()=>{
 const c=as({batch:"batch-2",intakeConstraint:"deadline"});
 assert.equal(batchGate(c,"pay","batch-1").ok,true);
 assert.equal(batchGate(as({batch:"batch-2"}),"apply","batch-1").ok,false);
});
test("unpublished batches are not open",()=>{
 assert.equal(canApply(as({visibility:"draft"})),false);
 // Class start date and mode are announced after applications close, so they no longer gate opening.
 assert.equal(applicationsOpen(as({schedule:" "})),true);
 assert.equal(applicationsOpen(as({mode:""})),true);
 assert.equal(applicationsOpen(as({status:"soon"})),false);
});

test("a seat pass lets one student into a full batch; a plain late pass does not",()=>{
 const full={status:"open",schedule:"s",mode:"Online",intakeConstraint:"full",batch:"b1"};
 assert.equal(batchGate(full,"apply","b1",{latePass:true}).ok,false);
 assert.equal(batchGate(full,"apply","b1",{latePass:true,seatPass:true}).ok,true);
 const paused={...full,intakePaused:true};
 assert.equal(batchGate(paused,"apply","b1",{latePass:true,seatPass:true}).ok,false,"pause still wins");
 const deadline={...full,intakeConstraint:"deadline"};
 assert.equal(batchGate(deadline,"apply","b1",{seatPass:true}).ok,false,"seat pass does not skip the deadline");
});
