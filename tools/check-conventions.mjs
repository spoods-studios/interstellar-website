#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const COMMENT_OR_STRING_RE =
  /<!--[\s\S]*?-->|\/\*[\s\S]*?\*\/|\/\/[^\n]*|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`/g;
const DRAFT_CHECK_RE = /\bstatus\s*[!=]==?\s*['"]draft['"]/;
const BASE_LITERAL_RE = /\/interstellar-website\b/;
const RAW_BASE_URL_RE = /\bimport\.meta\.env\.BASE_URL\b/g;
const SRC_EXTS = new Set(['.astro', '.ts', '.tsx', '.js', '.mjs', '.cjs']);

function stripComments(text) {
  return text.replace(COMMENT_OR_STRING_RE, (token) => {
    if (token.startsWith('//')) return '';
    if (token.startsWith('/*') || token.startsWith('<!--')) {
      return '\n'.repeat((token.match(/\n/g) || []).length);
    }
    return token;
  });
}

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, out);
    } else if (entry.isFile() && SRC_EXTS.has(path.extname(entry.name))) {
      out.push(full);
    }
  }
  return out;
}

function parseArgs(argv) {
  const opts = {
    root: path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'),
    updateBaseline: false,
    printCounts: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--root' && i + 1 < argv.length) {
      opts.root = path.resolve(argv[++i]);
    } else if (arg === '--update-baseline') {
      opts.updateBaseline = true;
    } else if (arg === '--print-counts') {
      opts.printCounts = true;
    }
  }
  return opts;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const files = walk(path.join(opts.root, 'src')).sort();
  const errors = [];
  let rawBaseUrl = 0;

  for (const file of files) {
    const rel = path.relative(opts.root, file).replace(/\\/g, '/');
    const text = stripComments(fs.readFileSync(file, 'utf8'));
    if (rel !== 'src/lib/content-guards.ts' && DRAFT_CHECK_RE.test(text)) {
      errors.push(
        `zero-violation [draft-filter]: ${rel} checks status === 'draft' outside src/lib/content-guards.ts`
      );
    }
    if (BASE_LITERAL_RE.test(text)) {
      errors.push(
        `zero-violation [base-literal]: ${rel} hardcodes /interstellar-website outside astro.config.mjs`
      );
    }
    if (rel !== 'src/lib/base.ts') {
      const matches = text.match(RAW_BASE_URL_RE);
      if (matches) rawBaseUrl += matches.length;
    }
  }

  const counts = { raw_base_url: rawBaseUrl };
  if (opts.printCounts) {
    console.log(JSON.stringify({ ratchets: counts }, null, 2));
    return 0;
  }

  const baselinePath = path.join(opts.root, '.forge', 'conventions-baseline.json');
  if (!fs.existsSync(baselinePath)) {
    errors.push(`missing conventions baseline file: ${baselinePath}`);
  } else {
    const data = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
    const baseline = data.ratchets ?? {};
    let lowered = false;
    for (const [key, actual] of Object.entries(counts)) {
      if (!(key in baseline)) {
        errors.push(`ratchet [${key}]: missing baseline entry in ${baselinePath}`);
        continue;
      }
      const limit = Number(baseline[key]);
      if (actual > limit) {
        errors.push(`ratchet [${key}]: count ${actual} exceeds baseline ${limit}`);
      } else if (actual < limit && opts.updateBaseline) {
        baseline[key] = actual;
        lowered = true;
      }
    }
    if (opts.updateBaseline && errors.length === 0 && lowered) {
      data.ratchets = baseline;
      fs.writeFileSync(baselinePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
    }
  }

  if (errors.length > 0) {
    for (const err of errors) console.error(`FAIL: ${err}`);
    return 1;
  }
  console.log('conventions OK');
  return 0;
}

process.exit(main());
