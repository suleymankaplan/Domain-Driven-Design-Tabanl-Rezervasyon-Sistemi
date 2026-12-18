import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';

function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.ts')) {
      results.push(fullPath);
    }
  }
  return results;
}

describe('DDD Architecture Layering Purity', () => {
  it('ensures src/domain/ has ZERO external framework, database, or outer-layer imports', () => {
    const domainDir = path.resolve(__dirname, '../../src/domain');
    const files = collectTsFiles(domainDir);
    expect(files.length).toBeGreaterThan(0);

    const importRegex =
      /(?:import\s+(?:[\s\S]*?from\s+)?|require\s*\(\s*)['"]([^'"]+)['"]/g;

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf-8');
      const matches = [...content.matchAll(importRegex)];
      for (const match of matches) {
        const specifier = match[1];
        // Only relative imports within domain/ are allowed
        expect(
          specifier.startsWith('./') || specifier.startsWith('../'),
          `Non-relative external import "${specifier}" found in domain file ${file}`
        ).toBe(true);

        const resolved = path.resolve(path.dirname(file), specifier);
        expect(
          resolved.startsWith(domainDir),
          `Outer-layer import "${specifier}" escapes domain/ in ${file}`
        ).toBe(true);
      }
    }
  });

  it('ensures src/presentation/ has ZERO direct imports from src/infrastructure/', () => {
    const presentationDir = path.resolve(__dirname, '../../src/presentation');
    const infrastructureDir = path.resolve(
      __dirname,
      '../../src/infrastructure'
    );
    const files = collectTsFiles(presentationDir);
    expect(files.length).toBeGreaterThan(0);

    const importRegex =
      /(?:import\s+(?:[\s\S]*?from\s+)?|require\s*\(\s*)['"]([^'"]+)['"]/g;

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf-8');
      const matches = [...content.matchAll(importRegex)];
      for (const match of matches) {
        const specifier = match[1];
        if (!specifier.startsWith('./') && !specifier.startsWith('../')) {
          continue;
        }
        const resolved = path.resolve(path.dirname(file), specifier);
        expect(
          resolved.startsWith(infrastructureDir),
          `Presentation file ${file} must not directly import infrastructure module "${specifier}"`
        ).toBe(false);
      }
    }
  });
});
