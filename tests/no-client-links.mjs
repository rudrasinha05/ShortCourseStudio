import test from "node:test";
import assert from "node:assert/strict";
import {readdirSync,readFileSync,statSync} from "node:fs";
import {join} from "node:path";
function walk(d){return readdirSync(d).flatMap(n=>{const p=join(d,n);return statSync(p).isDirectory()?walk(p):[p]});}
test("pages use plain anchors; next/link client navigation is dead on the live host",()=>{
 const bad=[...walk("app"),...walk("lib")].filter(f=>/\.(tsx|ts)$/.test(f)&&/from\s+["']next\/link["']/.test(readFileSync(f,"utf8")));
 assert.deepEqual(bad,[]);
});
