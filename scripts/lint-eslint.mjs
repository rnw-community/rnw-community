import { spawn } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const eslintBinary = path.join(root, 'node_modules/eslint/bin/eslint.js');
const maxProcesses = 4;

const packageSources = async () => {
    const entries = await readdir(path.join(root, 'packages'), { withFileTypes: true });
    const sources = [];
    for (const entry of entries.filter(item => item.isDirectory())) {
        const source = path.join('packages', entry.name, 'src');
        const hasSource = await readdir(path.join(root, source)).then(
            () => true,
            () => false
        );
        if (hasSource) {
            sources.push(source);
        }
    }

    return sources.sort();
};

const lintPackage = (source, eslintArguments) =>
    new Promise(resolve => {
        const child = spawn(process.execPath, [eslintBinary, ...eslintArguments, source], { cwd: root });
        const output = [];
        child.stdout.on('data', chunk => output.push(chunk));
        child.stderr.on('data', chunk => output.push(chunk));
        child.on('close', (status, signal) => {
            process.stdout.write(Buffer.concat(output));
            if (signal !== null) {
                process.stderr.write(`eslint ${source} terminated by ${signal}\n`);
            }
            resolve(signal === null ? status : 1);
        });
    });

const sources = await packageSources();
const eslintArguments = process.argv.slice(2);
const statuses = [];
const worker = async () => {
    for (let source = sources.shift(); source !== undefined; source = sources.shift()) {
        statuses.push(await lintPackage(source, eslintArguments));
    }
};
await Promise.all(Array.from({ length: Math.min(maxProcesses, availableParallelism()) }, worker));
process.exitCode = Math.max(0, ...statuses);
