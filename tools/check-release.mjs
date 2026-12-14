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

function isContained(parentDir, candidatePath) {
  const rel = path.relative(parentDir, candidatePath);
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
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
  const realRoot = fs.realpathSync(root);
  const resolved = path.resolve(realRoot, relPath);
  if (!isContained(realRoot, resolved)) {
    errors.push(`${label} escapes repository root: ${relPath}`);
    return;
  }
  if (!fs.existsSync(resolved)) {
    errors.push(`${label} does not exist: ${relPath}`);
    return;
  }
  const realTarget = fs.realpathSync(resolved);
  if (!isContained(realRoot, realTarget)) {
    errors.push(`${label} resolves outside repository root: ${relPath}`);
    return;
  }
  if (!fs.statSync(realTarget).isFile()) {
    errors.push(`${label} is not a file: ${relPath}`);
  }
}

function validateSteps(root, steps, label, errors) {
  steps.forEach((step, idx) => {
    if (!step || typeof step !== 'object' || !isNonEmptyString(step.id)) {
      errors.push(`${label}[${idx}] must be an object with non-empty id`);
      return;
    }
    const hasAction = 'command' in step || 'script' in step || 'workflow' in step;
    if (!hasAction) {
      errors.push(`${label}[${idx}] must declare command, script, or workflow`);
    }
    if ('command' in step && !isNonEmptyString(step.command)) {
      errors.push(`${label}[${idx}].command must be a non-empty string`);
    }
    if ('script' in step) {
      checkLocalFile(root, step.script, `${label}[${idx}].script`, errors);
    }
    if ('workflow' in step) {
      checkLocalFile(root, step.workflow, `${label}[${idx}].workflow`, errors);
    }
  });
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

  for (const field of ['unit', 'audience', 'cadence']) {
    if (!isNonEmptyString(data[field])) {
      errors.push(`missing or empty string field: ${field}`);
    }
  }

  if (data.kind !== 'website') {
    errors.push('kind must be "website"');
  }

  if (data.maturity !== 'mature' && data.maturity !== 'early') {
    errors.push('maturity must be "mature" or "early"');
  }

  if (typeof data.dark_only_confirm !== 'boolean') {
    errors.push('dark_only_confirm must be a boolean');
  }

  if (!Array.isArray(data.refs) || data.refs.length !== 1 || data.refs[0] !== 'main') {
    errors.push('refs must be ["main"] only');
  }

  if (!Array.isArray(data.keep_paths)) {
    errors.push('keep_paths must be an array');
  } else {
    data.keep_paths.forEach((entry, idx) => {
      if (!isNonEmptyString(entry) || path.isAbsolute(entry) || entry.split('/').includes('..')) {
        errors.push(`keep_paths[${idx}] must be a safe repo-relative path`);
      }
    });
    if (data.keep_paths.length > 0 && !isNonEmptyString(data.additive_check)) {
      errors.push('keep_paths requires a non-empty additive_check');
    }
  }

  if (
    !data.release ||
    typeof data.release !== 'object' ||
    !Array.isArray(data.release.steps) ||
    data.release.steps.length === 0
  ) {
    errors.push('release.steps must be a non-empty array');
  } else {
    if (!isNonEmptyString(data.release.hold_key)) {
      errors.push('release.hold_key must be a non-empty string');
    }
    validateSteps(root, data.release.steps, 'release.steps', errors);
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
    validateSteps(root, data.revert.steps, 'revert.steps', errors);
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
      if (!sys || typeof sys !== 'object' || !isNonEmptyString(sys.id)) {
        errors.push(`production_systems[${idx}] must declare id`);
        return;
      }
      if (sys.confirm !== 'operator') {
        errors.push(`production_systems[${idx}].confirm must be "operator"`);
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
