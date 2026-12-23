// `bun test --coverage` reports only the files the specs load, so an untested file leaves the percentages untouched.
// Run from a package directory after it: fails when a source file with runtime code is missing from the report.
import path from 'node:path';

const NOT_COUNTED = /\.(?:spec|test|mock|web)\.tsx?$|\.d\.ts$/u;
// Re-exports and imports: all that is left of a barrel, or of a type-only file, once types are stripped.
const MODULE_WIRING =
    /^(?:export|import)\s*(?:\*(?:\s+as\s+\w+)?|\{[^}]*\})?\s*(?:from\s*)?["'][^"']+["'];?$|^export\s*\{\s*\};?$/gmu;

const transpilers = { '.ts': new Bun.Transpiler({ loader: 'ts' }), '.tsx': new Bun.Transpiler({ loader: 'tsx' }) };
const report = await Bun.file('coverage/lcov.info').text();
const covered = new Set(Array.from(report.matchAll(/^SF:(.+)$/gmu), match => path.resolve(match[1])));

const missing = [];
let counted = 0;
for await (const file of new Bun.Glob('src/**/*.{ts,tsx}').scan('.')) {
    if (NOT_COUNTED.test(file)) {
        continue;
    }
    const source = await Bun.file(file).text();
    const code = transpilers[path.extname(file)].transformSync(source).replace(MODULE_WIRING, '');
    if (code.trim() !== '') {
        counted++;
        if (!covered.has(path.resolve(file))) {
            missing.push(file);
        }
    }
}

if (counted === 0) {
    console.error('assert-coverage-files: found no source files under src/');
    process.exit(1);
}
if (missing.length > 0) {
    console.error(`assert-coverage-files: no test loads these source files, so coverage does not count them:`);
    missing.sort().forEach(file => console.error(`  FAIL ${file}`));
    process.exit(1);
}
console.log(`assert-coverage-files: all ${counted} source files with runtime code are in the coverage report`);
