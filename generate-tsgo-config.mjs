#!/usr/bin/env node

/**
 * Generates tsgo-compatible tsconfigs from Kibana's configs without modifying the repo.
 *
 * TypeScript 7 (tsgo) removed baseUrl. Since Kibana's baseUrl is "." at the repo root,
 * all path mappings just need "./" prefixes. Include/exclude/rootDir are rewritten to
 * absolute paths so the generated configs can live outside the Kibana tree.
 */

import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join, dirname, resolve, isAbsolute } from 'path';
import { parseArgs } from 'util';

const { values } = parseArgs({
  options: {
    'kibana-root': { type: 'string', default: join(dirname(new URL(import.meta.url).pathname), '..', 'kibana') },
    'output-dir': { type: 'string', default: join(dirname(new URL(import.meta.url).pathname), 'generated') },
    'project': { type: 'string' },
  },
});

const kibanaRoot = resolve(values['kibana-root']);
const outputDir = resolve(values['output-dir']);

function stripJsonComments(text) {
  return text.replace(/\/\/.*$/gm, '').replace(/,(\s*[}\]])/g, '$1');
}

function readJsonc(filePath) {
  const raw = readFileSync(filePath, 'utf8');
  return JSON.parse(stripJsonComments(raw));
}

function prefixPaths(paths) {
  const result = {};
  for (const [key, values] of Object.entries(paths)) {
    result[key] = values.map(v => v.startsWith('.') ? v : `./${v}`);
  }
  return result;
}

function toAbsolute(p, base) {
  return isAbsolute(p) ? p : resolve(base, p);
}

function generateBaseConfig() {
  const base = readJsonc(join(kibanaRoot, 'tsconfig.base.json'));
  const { baseUrl, ...compilerOptions } = base.compilerOptions;

  if (compilerOptions.paths) {
    const abs = {};
    for (const [key, vals] of Object.entries(compilerOptions.paths)) {
      abs[key] = vals.map(v => toAbsolute(v, kibanaRoot));
    }
    compilerOptions.paths = abs;
  }

  if (compilerOptions.rootDir) {
    compilerOptions.rootDir = toAbsolute(compilerOptions.rootDir, kibanaRoot);
  }

  const output = { compilerOptions };
  const outPath = join(outputDir, 'tsconfig.base.json');
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(output, null, 2));
  console.log(`wrote ${outPath}`);
  return outPath;
}

function generateProjectConfig(projectPath) {
  const absProject = resolve(kibanaRoot, projectPath);
  const projectDir = dirname(absProject);
  const config = readJsonc(absProject);

  const newConfig = {};

  newConfig.extends = join(outputDir, 'tsconfig.base.json');

  if (config.compilerOptions) {
    const { baseUrl, ...rest } = config.compilerOptions;
    newConfig.compilerOptions = { ...rest };
    if (rest.outDir) {
      newConfig.compilerOptions.outDir = toAbsolute(rest.outDir, projectDir);
    }
    if (rest.rootDir) {
      newConfig.compilerOptions.rootDir = toAbsolute(rest.rootDir, projectDir);
    }
    if (rest.paths) {
      const abs = {};
      for (const [key, vals] of Object.entries(rest.paths)) {
        abs[key] = vals.map(v => toAbsolute(v, projectDir));
      }
      newConfig.compilerOptions.paths = abs;
    }
  }

  if (config.include) {
    newConfig.include = config.include.map(p => toAbsolute(p, projectDir));
  }
  if (config.exclude) {
    newConfig.exclude = config.exclude.map(p => toAbsolute(p, projectDir));
  }
  if (config.files) {
    newConfig.files = config.files.map(p => toAbsolute(p, projectDir));
  }

  const outPath = join(outputDir, projectPath);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(newConfig, null, 2));
  console.log(`wrote ${outPath}`);
  return outPath;
}

const basePath = generateBaseConfig();

if (values.project) {
  const configPath = generateProjectConfig(values.project);
  console.log(`\nRun: tsgo --project ${configPath}`);
} else {
  console.log(`\nBase config generated at ${basePath}`);
  console.log('Use --project <relative/tsconfig.json> to also generate a project config.');
}
