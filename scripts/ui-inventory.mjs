#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import ts from "typescript";

const ROOT = process.cwd();
const SCAN_DIRS = ["app", "components"];
const EXTENSIONS = new Set([".tsx", ".jsx", ".ts", ".js"]);
const DEFAULT_OUT = "docs/swarm2/ui-inventory-before.json";

function walk(dir, results = []) {
 if (!fs.existsSync(dir)) return results;
 for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
  if (entry.name.startsWith(".") || entry.name === "node_modules" || entry.name === "dist") continue;
  const full = path.join(dir, entry.name);
  if (entry.isDirectory()) walk(full, results);
  else if (EXTENSIONS.has(path.extname(entry.name))) results.push(full);
 }
 return results;
}

function normalizeSpace(value) {
 return String(value ?? "").replace(/\s+/g, " ").trim();
}

function exprText(sf, node) {
 if (!node) return "";
 if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
 if (ts.isJsxExpression(node)) return node.expression ? exprText(sf, node.expression) : "";
 if (ts.isTemplateExpression(node)) {
  const parts = [node.head.text];
  for (const span of node.templateSpans) {
   parts.push("${" + normalizeSpace(span.expression.getText(sf)) + "}" + span.literal.text);
  }
  return parts.join("");
 }
 if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
  const left = exprText(sf, node.left);
  const right = exprText(sf, node.right);
  return left + right;
 }
 return "{" + normalizeSpace(node.getText(sf)) + "}";
}

function attrValue(sf, attributes, name) {
 for (const prop of attributes.properties) {
  if (!ts.isJsxAttribute(prop)) continue;
  if (prop.name.text !== name) continue;
  if (!prop.initializer) return "true";
  return normalizeSpace(exprText(sf, prop.initializer));
 }
 return undefined;
}

function jsxChildrenLabel(sf, children) {
 const parts = [];
 for (const child of children) {
  if (ts.isJsxText(child)) {
   const t = normalizeSpace(child.getText(sf));
   if (t) parts.push(t);
  } else if (ts.isJsxExpression(child) && child.expression) {
   if (ts.isStringLiteral(child.expression) || ts.isNoSubstitutionTemplateLiteral(child.expression)) {
    const t = normalizeSpace(child.expression.text);
    if (t) parts.push(t);
   } else {
    parts.push("{" + normalizeSpace(child.expression.getText(sf)) + "}");
   }
  } else if (ts.isJsxElement(child)) {
   const inner = jsxChildrenLabel(sf, child.children);
   if (inner) parts.push(inner);
  } else if (ts.isJsxFragment(child)) {
   const inner = jsxChildrenLabel(sf, child.children);
   if (inner) parts.push(inner);
  }
 }
 return normalizeSpace(parts.join(" "));
}

function isInternalHref(href) {
 if (!href) return false;
 if (/^(https?:|mailto:|tel:|javascript:)/i.test(href)) return false;
 if (href.startsWith("/") || href.startsWith("#") || href.startsWith("?")) return true;
 if (href.includes("adminTarget(") || href.includes("portalLoginPath(") || href.includes("appUrl(") || href.includes("statusHref") || href.includes("returnTo")) return true;
 if (href.startsWith("{") && !/https?:/i.test(href)) return true;
 return false;
}

function extractFromFile(filePath) {
 const rel = path.relative(ROOT, filePath).replace(/\\/g, "/");
 const code = fs.readFileSync(filePath, "utf8");
 const kind = filePath.endsWith(".tsx") ? ts.ScriptKind.TSX
  : filePath.endsWith(".jsx") ? ts.ScriptKind.JSX
  : filePath.endsWith(".ts") ? ts.ScriptKind.TS
  : ts.ScriptKind.JS;
 const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.Latest, true, kind);

 const forms = [];
 const buttons = [];
 const internalLinks = [];

 function visit(node) {
  let tagName;
  let attrs;
  let children = [];
  if (ts.isJsxElement(node)) {
   tagName = node.openingElement.tagName.getText(sf);
   attrs = node.openingElement.attributes;
   children = node.children;
  } else if (ts.isJsxSelfClosingElement(node)) {
   tagName = node.tagName.getText(sf);
   attrs = node.attributes;
  }

  if (tagName && attrs) {
   const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
   if (tagName === "form") {
    const action = attrValue(sf, attrs, "action") ?? "(no-action)";
    const method = (attrValue(sf, attrs, "method") ?? "get").toLowerCase();
    forms.push({action, method, line});
   } else if (tagName === "button") {
    const textLabel = jsxChildrenLabel(sf, children);
    const ariaLabel = attrValue(sf, attrs, "aria-label");
    const title = attrValue(sf, attrs, "title");
    const type = attrValue(sf, attrs, "type");
    const label = textLabel || ariaLabel || title || "(unlabelled)";
    buttons.push({
     label,
     ...(ariaLabel && ariaLabel !== label ? {ariaLabel} : {}),
     ...(type ? {type} : {}),
     line,
    });
   } else if (tagName === "a") {
    const href = attrValue(sf, attrs, "href");
    if (href && isInternalHref(href)) {
     const label = jsxChildrenLabel(sf, children) || attrValue(sf, attrs, "aria-label") || attrValue(sf, attrs, "title") || "";
     internalLinks.push({href, ...(label ? {label} : {}), line});
    }
   }
  }
  ts.forEachChild(node, visit);
 }

 visit(sf);
 return {rel, forms, buttons, internalLinks};
}

export function buildInventory() {
 const files = SCAN_DIRS.flatMap(d => walk(path.join(ROOT, d))).sort();
 const entries = {};
 let formsTotal = 0;
 let buttonsTotal = 0;
 let linksTotal = 0;
 for (const f of files) {
  const {rel, forms, buttons, internalLinks} = extractFromFile(f);
  if (forms.length || buttons.length || internalLinks.length) {
   entries[rel] = {forms, buttons, internalLinks};
   formsTotal += forms.length;
   buttonsTotal += buttons.length;
   linksTotal += internalLinks.length;
  }
 }
 return {
  generatedFrom: SCAN_DIRS,
  summary: {
   filesScanned: files.length,
   filesWithUi: Object.keys(entries).length,
   forms: formsTotal,
   buttons: buttonsTotal,
   internalLinks: linksTotal,
  },
  files: entries,
 };
}

function multisetDiff(beforeItems, afterItems, keyFn) {
 const afterCounts = new Map();
 for (const item of afterItems) {
  const k = keyFn(item);
  afterCounts.set(k, (afterCounts.get(k) ?? 0) + 1);
 }
 const removed = [];
 for (const item of beforeItems) {
  const k = keyFn(item);
  const c = afterCounts.get(k) ?? 0;
  if (c > 0) afterCounts.set(k, c - 1);
  else removed.push(item);
 }
 return removed;
}

export function diffInventories(before, after) {
 const removed = {files: [], forms: [], buttons: [], internalLinks: []};
 for (const [file, data] of Object.entries(before.files)) {
  const next = after.files[file];
  if (!next) {
   removed.files.push(file);
   continue;
  }
  for (const f of multisetDiff(data.forms, next.forms, x => `${x.method}::${x.action}`)) {
   removed.forms.push({file, ...f});
  }
  for (const b of multisetDiff(data.buttons, next.buttons, x => x.label)) {
   removed.buttons.push({file, ...b});
  }
  for (const l of multisetDiff(data.internalLinks, next.internalLinks, x => x.href)) {
   removed.internalLinks.push({file, ...l});
  }
 }
 return removed;
}

const args = process.argv.slice(2);
if (args[0] === "--diff") {
 const [, beforePath, afterPath] = args;
 if (!beforePath || !afterPath) {
  console.error("Usage: node scripts/ui-inventory.mjs --diff <before.json> [after.json]");
  process.exit(2);
 }
 const before = JSON.parse(fs.readFileSync(beforePath, "utf8"));
 const after = afterPath === "--live" ? buildInventory() : JSON.parse(fs.readFileSync(afterPath, "utf8"));
 const removed = diffInventories(before, after);
 console.log(JSON.stringify(removed, null, 2));
 const totalRemoved = removed.files.length + removed.forms.length + removed.buttons.length + removed.internalLinks.length;
 process.exit(totalRemoved > 0 ? 1 : 0);
} else {
 const outIdx = args.indexOf("--out");
 const outPath = outIdx >= 0 && args[outIdx + 1] ? args[outIdx + 1] : DEFAULT_OUT;
 const inventory = buildInventory();
 if (outPath === "-") {
  process.stdout.write(JSON.stringify(inventory, null, 2) + "\n");
 } else {
  const absOut = path.resolve(ROOT, outPath);
  fs.mkdirSync(path.dirname(absOut), {recursive: true});
  fs.writeFileSync(absOut, JSON.stringify(inventory, null, 2) + "\n", "utf8");
  console.log(`Wrote ${outPath}: ${JSON.stringify(inventory.summary)}`);
 }
}
