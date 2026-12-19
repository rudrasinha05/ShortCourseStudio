import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,statSync} from "node:fs";
import {courseCardArtwork} from "../lib/course-card-artwork.ts";

test("SCS catalogue artwork is local, course-aware, and optimized",()=>{
 const samples=[
  ["faculty-3d7f55c0-8cca-4909-bd92-0406d276a7d7","Computer Science and Engineering","aws-pastel"],
  ["studio-e6927401-243e-4fba-a7db-b077d84d8ee5","Computer Networks","networks-pastel"],
  ["studio-f377b64f-dd8f-43e9-a4f5-c5b793c933a8","Database Management Systems","sql-pastel"],
  ["faculty-df9102dc-34e4-48b4-adce-5efcf877b220","C Programming","programming-pastel"],
  ["generic-cloud","Computer Science and Engineering","programming"],
  ["network-builder","Computer Networks","networks"],
  ["sql-masterclass","Database Management Systems","sql"],
  ["c-unmasked","C Programming","programming"],
 ];
 const liveArt=samples.slice(0,4).map(([slug,track])=>courseCardArtwork(slug,track));
 assert.equal(new Set(liveArt).size,4,"each currently offered course has distinct pastel artwork");
 for(const [slug,track,expected] of samples){
  const url=courseCardArtwork(slug,track);
  assert.equal(url,`/course-art/${expected}.webp`);
  const path=`public${url}`;
  assert.ok(statSync(path).size<180_000,`${path} is optimized`);
  assert.equal(readFileSync(path).subarray(8,12).toString(),"WEBP");
 }
 assert.equal(courseCardArtwork("new-course","Mechanical Engineering"),undefined,"unmapped subject retains original card");
});

test("Illustrated cards preserve real status and link paths, accessible Wishlist and reduced motion",()=>{
 const media=readFileSync("app/course-card-artwork.tsx","utf8");
 const card=readFileSync("app/wishlist-course-card.tsx","utf8");
 const catalogue=readFileSync("app/catalogue.tsx","utf8");
 const css=readFileSync("app/course-card-design.css","utf8");
 assert.match(media,/alt="" aria-hidden="true" width=\{1200\} height=\{500\} loading="lazy"/);
 assert.match(card,/WishlistButton student=\{student\} slug=\{slug\} title=\{title\}/);
 assert.match(card,/href=\{href\} aria-label=\{"Explore course: "\+title\}/);
 assert.match(catalogue,/Badge status=\{intakeStatus\(c\)\}/);
 assert.match(catalogue,/priceText\(c.feePaise\)/);
 assert.match(catalogue,/durationText\(c\)/);
 assert.doesNotMatch(media+card+catalogue,/Bestseller|15k\+ learners|12k\+ learners/);
 assert.match(css,/prefers-reduced-motion:\s*reduce/);
 assert.match(css,/\.grid:has\(> \[data-scs-course-card\]\)/);
});

test("Artwork wave matches the approved asymmetric reference at all widths", ()=>{
 const css=readFileSync("app/course-card-design.css","utf8");
 assert.match(css,/border-radius: 21px 21px 0 0/);
 assert.match(css,/clip-path: polygon\(/);
 assert.match(css,/97\.5% 93\.2%/);
 assert.match(css,/55% 100%/);
 assert.match(css,/7\.5% 92\.8%/);
 assert.match(css,/clip-path: shape\(/);
 assert.match(css,/curve to 8% 92\.8%/);
 assert.doesNotMatch(css,/48% 48%/);
});
