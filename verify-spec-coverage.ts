#!/usr/bin/env tsx
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

type Tag = "[desired]" | "[compromise]" | "[stack-bound]" | "[aspirational]";

interface Requirement {
  tag: Tag;
  description: string;
  fullLine: string;
}

interface Result {
  requirement: Requirement;
  status: "covered" | "missing";
  matches: string[];
}

const TAGS: Tag[] = ["[desired]", "[compromise]", "[stack-bound]", "[aspirational]"];
const TAG_PATTERN = /^\s*(\[desired\]|\[compromise\]|\[stack-bound\]|\[aspirational\])\s+(.+)/;

const STOP_WORDS = new Set([
  "the", "a", "an", "is", "are", "was", "were", "be", "been", "being",
  "have", "has", "had", "do", "does", "did", "will", "would", "could",
  "should", "may", "might", "shall", "can", "to", "of", "in", "for",
  "on", "with", "at", "by", "from", "as", "into", "through", "during",
  "before", "after", "above", "below", "between", "out", "off", "over",
  "under", "again", "further", "then", "once", "here", "there", "when",
  "where", "why", "how", "all", "each", "every", "both", "few", "more",
  "most", "other", "some", "such", "no", "nor", "not", "only", "own",
  "same", "so", "than", "too", "very", "just", "also", "and", "but",
  "or", "if", "because", "until", "while", "about",
  "via", "use", "uses", "using", "get", "set", "new", "old",
  "api", "data", "user", "info", "done", "make", "need",
]);

const EXTENSIONS = new Set([
  ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs",
  ".go", ".rs", ".py", ".rb", ".java", ".kt",
  ".swift", ".c", ".cpp", ".h", ".hpp",
  ".css", ".scss", ".less", ".html", ".vue", ".svelte",
  ".json", ".yaml", ".yml", ".toml",
]);

interface Options {
  spec: string;
  code: string;
  requireTags: Tag[];
  excludeTags: Tag[];
  exitOnFail: boolean;
  format: "table" | "json" | "summary";
  threshold: number;
}

function parseArgs(): Options {
  const args = process.argv.slice(2);
  const opts: Options = {
    spec: "spec/requirements.md",
    code: "src",
    requireTags: ["[desired]", "[compromise]"],
    excludeTags: ["[aspirational]"],
    exitOnFail: true,
    format: "table",
    threshold: 0.3,
  };

  for (let i = 0; i < args.length; i++) {
    switch (args[i]) {
      case "--spec": opts.spec = args[++i]; break;
      case "--code": opts.code = args[++i]; break;
      case "--require-tags": opts.requireTags = args[++i].split(",") as Tag[]; break;
      case "--exclude-tags": opts.excludeTags = args[++i].split(",") as Tag[]; break;
      case "--exit-on-fail": opts.exitOnFail = args[++i] !== "false"; break;
      case "--format": opts.format = args[++i] as Options["format"]; break;
      case "--threshold": opts.threshold = parseFloat(args[++i]); break;
      case "--help":
      case "-h":
        console.log(`
Usage: verify-spec-coverage [options]

  --spec <path>          Spec file path (default: spec/requirements.md)
  --code <path>          Code directory (default: src)
  --require-tags <tags>  Tags that must be found (default: [desired],[compromise])
  --exclude-tags <tags>  Tags to skip (default: [aspirational])
  --exit-on-fail         Exit non-zero on missing requirements (default: true)
  --format <fmt>         Output format: table|json|summary (default: table)
  --threshold <n>        Keyword match ratio threshold (default: 0.3)
  --help                 Show this help
`);
        process.exit(0);
    }
  }
  return opts;
}

function parseSpec(path: string): Requirement[] {
  const content = readFileSync(path, "utf-8");
  const reqs: Requirement[] = [];

  for (const line of content.split("\n")) {
    const match = line.match(TAG_PATTERN);
    if (match) {
      reqs.push({
        tag: match[1] as Tag,
        description: match[2].trim(),
        fullLine: line.trim(),
      });
    }
  }
  return reqs;
}

function collectSourceFiles(dir: string): string[] {
  const files: string[] = [];
  try {
    const entries = readdirSync(dir);
    for (const entry of entries) {
      const full = join(dir, entry);
      const stat = statSync(full);
      if (stat.isDirectory()) {
        if (!entry.startsWith(".") && entry !== "node_modules") {
          files.push(...collectSourceFiles(full));
        }
      } else {
        const ext = full.substring(full.lastIndexOf("."));
        if (EXTENSIONS.has(ext)) {
          files.push(full);
        }
      }
    }
  } catch {
    // directory doesn't exist — no files
  }
  return files;
}

function extractKeywords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter(w => w.length > 3 && !STOP_WORDS.has(w));
}

function checkCoverage(reqs: Requirement[], files: string[], threshold: number): Result[] {
  const fileContents = files.map(f => ({ path: f, content: readFileSync(f, "utf-8").toLowerCase() }));

  return reqs.map(req => {
    const keywords = extractKeywords(req.description);
    const found = new Set<string>();
    const needToFind = Math.max(1, Math.floor(keywords.length * threshold));

    for (const keyword of keywords) {
      for (const file of fileContents) {
        if (file.content.includes(keyword)) {
          found.add(keyword);
          break;
        }
      }
    }

    return {
      requirement: req,
      status: found.size >= needToFind ? "covered" : "missing",
      matches: Array.from(found),
    };
  });
}

function renderTable(results: Result[], requireTags: Tag[]): void {
  const required = results.filter(r => requireTags.includes(r.requirement.tag));
  const missing = required.filter(r => r.status === "missing");
  const totalCounts = new Map<Tag, { total: number; covered: number }>();
  for (const r of results) {
    const c = totalCounts.get(r.requirement.tag) || { total: 0, covered: 0 };
    c.total++;
    if (r.status === "covered") c.covered++;
    totalCounts.set(r.requirement.tag, c);
  }

  if (results.length === 0) {
    console.log("No tagged requirements found in spec.");
    return;
  }

  console.log("\nSpec Coverage Report");
  console.log("=".repeat(60));
  for (const r of results) {
    const mark = r.status === "covered" ? "✓" : "✗";
    const tag = r.requirement.tag.padEnd(15);
    console.log(` ${mark} ${tag} ${r.requirement.description}`);
  }

  console.log("\nSummary by Tag:");
  console.log("-".repeat(40));
  for (const [tag, c] of totalCounts) {
    const label = tag.padEnd(15);
    const pct = c.total > 0 ? Math.round((c.covered / c.total) * 100) : 0;
    console.log(` ${label} ${c.covered}/${c.total} (${pct}%)`);
  }

  if (missing.length > 0) {
    console.log(`\n⚠ ${missing.length} required requirement(s) not found in code.`);
  } else {
    console.log("\n✓ All required requirements found in code.");
  }
}

function main(): void {
  const opts = parseArgs();

  const specPath = resolve(opts.spec);
  const codeDir = resolve(opts.code);

  let reqs: Requirement[];
  try {
    reqs = parseSpec(specPath);
  } catch (e) {
    console.error(`Error reading spec file: ${specPath}`, (e as Error).message);
    process.exit(1);
  }

  reqs = reqs.filter(r => !opts.excludeTags.includes(r.tag));

  if (reqs.length === 0) {
    console.log(`No non-excluded tagged requirements found in ${specPath}`);
    process.exit(0);
  }

  const files = collectSourceFiles(codeDir);

  const results = checkCoverage(reqs, files, opts.threshold);

  if (opts.format === "json") {
    console.log(JSON.stringify(results, null, 2));
  } else if (opts.format === "summary") {
    const required = results.filter(r => opts.requireTags.includes(r.requirement.tag));
    const missing = required.filter(r => r.status === "missing");
    console.log(JSON.stringify({
      total: results.length,
      covered: results.filter(r => r.status === "covered").length,
      missing: results.filter(r => r.status === "missing").length,
      requiredMissing: missing.map(r => r.requirement.description),
      pass: missing.length === 0,
    }));
  } else {
    renderTable(results, opts.requireTags);
  }

  const requiredMisses = results.filter(
    r => opts.requireTags.includes(r.requirement.tag) && r.status === "missing"
  );

  if (opts.exitOnFail && requiredMisses.length > 0) {
    process.exit(1);
  }
}

main();
