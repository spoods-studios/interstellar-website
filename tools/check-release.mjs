#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

function parseArgs(argv) {
  let root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--root') {
      const next = argv[i + 1];
      if (!next) {
        throw new Error('--root requires a directory path');
      }
      root = path.resolve(next);
      i += 1;
    } else {
      throw new Error(`unknown argument: ${arg}`);
    }
  }
  return { root };
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function checkLocalFile(root, relPath, label, errors) {
  if (!isNonEmptyString(relPath)) {
    errors.push(`${label} must be a non-empty relative path`);
    return;
  }
  if (path.isAbsolute(relPath)) {
    errors.push(`${label} must be repo-relative: ${relPath}`);
    return;
  }
  const resolvedRoot = path.resolve(root);
  const resolved = path.resolve(resolvedRoot, relPath);
  const relative = path.relative(resolvedRoot, resolved);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    errors.push(`${label} escapes repository root: ${relPath}`);
    return;
  }
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
    errors.push(`${label} does not exist: ${relPath}`);
  }
}

function validateReleaseConfig(root) {
  const releasePath = path.join(root, '.forge', 'release.json');
  if (!fs.existsSync(releasePath)) {
    return [`missing release file: ${releasePath}`];
  }

  let data;
  try {
    data = JSON.parse(fs.readFileSync(releasePath, 'utf8'));
  } catch (err) {
    return [`invalid JSON in ${releasePath}: ${err.message}`];
  }

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return [`${releasePath} must be a JSON object`];
  }

  const errors = [];

  for (const field of ['unit', 'kind', 'audience']) {
    if (!isNonEmptyString(data[field])) {
      errors.push(`missing or empty string field: ${field}`);
    }
  }

  if (!Array.isArray(data.refs) || data.refs.length === 0) {
    errors.push('refs must be a non-empty array');
  } else if (data.refs.some((ref) => !isNonEmptyString(ref))) {
    errors.push('refs entries must be non-empty strings');
  } else if (data.kind === 'website' && (data.refs.length !== 1 || data.refs[0] !== 'main')) {
    errors.push('website releases must declare refs as ["main"] only');
  }

  if (!Array.isArray(data.keep_paths)) {
    errors.push('keep_paths must be an array');
  } else if (data.keep_paths.length > 0 && !isNonEmptyString(data.additive_check)) {
    errors.push('keep_paths requires a non-empty additive_check');
  }

  if (
    !data.release ||
    typeof data.release !== 'object' ||
    !Array.isArray(data.release.steps) ||
    data.release.steps.length === 0
  ) {
    errors.push('release.steps must be a non-empty array');
  } else {
    data.release.steps.forEach((step, idx) => {
      if (!step || typeof step !== 'object' || !isNonEmptyString(step.id)) {
        errors.push(`release.steps[${idx}] must be an object with non-empty id`);
        return;
      }
      if ('script' in step) {
        checkLocalFile(root, step.script, `release.steps[${idx}].script`, errors);
      }
      if ('workflow' in step) {
        checkLocalFile(root, step.workflow, `release.steps[${idx}].workflow`, errors);
      }
    });
  }

  if (!data.verify || typeof data.verify !== 'object') {
    errors.push('verify section is required');
  } else {
    if (!('script' in data.verify) && !('workflow' in data.verify)) {
      errors.push('verify must declare a script or workflow');
    }
    if ('script' in data.verify) {
      checkLocalFile(root, data.verify.script, 'verify.script', errors);
    }
    if ('workflow' in data.verify) {
      checkLocalFile(root, data.verify.workflow, 'verify.workflow', errors);
    }
  }

  if (
    !data.revert ||
    typeof data.revert !== 'object' ||
    !isNonEmptyString(data.revert.strategy) ||
    !Array.isArray(data.revert.steps) ||
    data.revert.steps.length === 0
  ) {
    errors.push('revert section requires strategy and non-empty steps');
  } else {
    data.revert.steps.forEach((step, idx) => {
      if (!step || typeof step !== 'object' || !isNonEmptyString(step.id)) {
        errors.push(`revert.steps[${idx}] must be an object with non-empty id`);
        return;
      }
      if ('script' in step) {
        checkLocalFile(root, step.script, `revert.steps[${idx}].script`, errors);
      }
      if ('workflow' in step) {
        checkLocalFile(root, step.workflow, `revert.steps[${idx}].workflow`, errors);
      }
    });
  }

  if (!data.urgent || typeof data.urgent !== 'object') {
    errors.push('urgent section is required');
  } else {
    if (!isNonEmptyString(data.urgent.check_command)) {
      errors.push('urgent.check_command must be a non-empty string');
    }
    if ('script' in data.urgent) {
      checkLocalFile(root, data.urgent.script, 'urgent.script', errors);
    }
    if (
      typeof data.urgent.budget_minutes !== 'number' ||
      !Number.isFinite(data.urgent.budget_minutes) ||
      data.urgent.budget_minutes <= 0 ||
      data.urgent.budget_minutes > 30
    ) {
      errors.push('urgent.budget_minutes must be a finite number in (0, 30]');
    }
    if (!isNonEmptyString(data.urgent.remedy)) {
      errors.push('urgent.remedy must be a non-empty string');
    }
  }

  if (!Array.isArray(data.production_systems) || data.production_systems.length === 0) {
    errors.push('production_systems must be a non-empty array');
  } else {
    data.production_systems.forEach((sys, idx) => {
      if (
        !sys ||
        typeof sys !== 'object' ||
        !isNonEmptyString(sys.id) ||
        !isNonEmptyString(sys.confirm)
      ) {
        errors.push(`production_systems[${idx}] must declare id and confirm`);
        return;
      }
      if ('workflow' in sys) {
        checkLocalFile(root, sys.workflow, `production_systems[${idx}].workflow`, errors);
      }
    });
  }

  return errors;
}

function main() {
  const { root } = parseArgs(process.argv.slice(2));
  const errors = validateReleaseConfig(root);
  if (errors.length > 0) {
    for (const err of errors) {
      console.error(`release config error: ${err}`);
    }
    process.exit(1);
  }
  console.log('release config OK');
}

main();
