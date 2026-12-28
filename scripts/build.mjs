import { spawnSync } from 'node:child_process';
import { build } from 'esbuild';
const result = spawnSync(process.execPath, ['node_modules/typescript/bin/tsc','-p','tsconfig.json'], {stdio:'inherit'});
if (result.status !== 0) process.exit(result.status ?? 1);
await build({entryPoints:['src/client/main.ts'], bundle:true, outfile:'public/app.js', minify:true, sourcemap:true, target:'es2016', define:{ngDevMode:'false'}});

