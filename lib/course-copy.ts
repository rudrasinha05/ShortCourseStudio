import type {Course, Day} from "./courses";

export const NETWORK_BUILDER = "studio-e6927401-243e-4fba-a7db-b077d84d8ee5";
const AWS_CLOUD = "faculty-3d7f55c0-8cca-4909-bd92-0406d276a7d7";
export const C_UNMASKED = "faculty-df9102dc-34e4-48b4-adce-5efcf877b220";

const AWS_CLOUD_SUMMARY = "Containerise an app with Docker. Automate its deployment with Jenkins and Terraform. Verify the release on AWS.";
const C_UNMASKED_SUMMARY = "Trace pointers and inspect memory. Debug allocation errors. Verify how C programs behave with guided labs.";

const C_UNMASKED_DAYS:Day[]=[
 ["Inside a C program","Step through a small program and map each variable to the memory it uses."],
 ["Pointers: From values to addresses","Use a debugger to inspect addresses, dereference pointers and explain changes to memory."],
 ["Pointer arithmetic and safe traversal","Walk an array with pointers and check where valid access ends."],
 ["Operators, expressions and loop tracing","Predict the output of expressions and loops, then run the code to test your reasoning."],
 ["Arrays and multidimensional memory layout","Inspect how a matrix is laid out in memory and trace an element from its indices to its address."],
 ["Strings, buffers and memory operations","Diagnose a missing terminator and fix a buffer boundary error."],
 ["Functions, stack frames and dynamic memory","Trace a function call, then allocate and free a buffer while checking its lifetime."],
 ["Structures, unions, padding and bit operations","Measure struct padding, inspect shared union storage and use bit masks to update flags."],
 ["Function pointers, callbacks and generic code","Pass a comparison function to a reusable sorting routine and test it with different inputs."],
 ["Compiler optimisation, debugging and assessment","Compare builds with different optimisation settings, use diagnostics to fix a defect and complete the practical assessment."],
];

const NETWORK_BUILDER_DAYS:Day[]=[
 ["Meet the devices in a network","Explore routers, switches and end devices in Packet Tracer. Compare common layouts and choose the right connection for each device."],
 ["Build your first LAN","Connect PCs to a switch, assign addresses and trace a successful ping in Simulation mode."],
 ["IPv4, subnet masks and gateways","Plan IP addresses, configure a gateway and use ping to pinpoint a connectivity fault."],
 ["Switch CLI, MAC tables and VLANs","Inspect how a switch learns MAC addresses, then configure VLANs and verify which devices can communicate."],
 ["Connect two LANs with a router","Configure router interfaces and default gateways. Test traffic between two local networks."],
 ["Static routes and routing protocols","Add static routes, inspect the routing table and compare manually configured routes with routes learned by a protocol."],
 ["DHCP and DNS services","Set up automatic addressing and name resolution, then verify both services from a client PC."],
 ["Build and troubleshoot an office network","Assemble an office network, diagnose a configuration fault and document your connectivity tests."],
];

export function applyCourseCopy<T extends Course>(course:T,savedIntroduction?:string|null):T{
 // Legacy editorial copy is a default, never an override of a saved admin introduction.
 if(course.slug===AWS_CLOUD){
  return {
   ...course,
   title:course.title==="AWS Cloud & DevOps"?"AWS Cloud & DevOps: Build, Automate, Deploy":course.title,
   blurb:savedIntroduction??AWS_CLOUD_SUMMARY,
   level:course.level.replace(/^Basic front-end technologies and a basic understanding of how AI works\.?$/i,"Familiarity with front-end technologies and core AI concepts"),
  };
 }
 if(course.slug===C_UNMASKED){
  return {
   ...course,
   title:course.title.replace(/C Unmasked: C Programming Internals and Technical Interview Preparation/i,"C Unmasked: Trace, Debug and Understand C"),
   blurb:savedIntroduction??C_UNMASKED_SUMMARY,
   // Expand the original paired-session syllabus while respecting independently edited day plans.
   days:course.days.length===5&&course.days.every(([title])=>/^Sessions?\s+\d+\s*[-–]\s*\d+/i.test(title))
    ?C_UNMASKED_DAYS:course.days,
  };
 }
 if(course.slug===NETWORK_BUILDER&&course.days.length===5&&
  course.days.every(([title],i)=>title.startsWith(["Days 1-2:","Day 3:","Day 4:","Days 5-6:","Days 7-8:"][i]))){
  return {...course,days:NETWORK_BUILDER_DAYS};
 }
 return course;
}
