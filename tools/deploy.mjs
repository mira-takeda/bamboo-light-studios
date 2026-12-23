// Builds the site and publishes dist/ to the gh-pages branch of this repository only.
import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
const run = (cmd, args, cwd = '.') => execFileSync(cmd, args, { cwd, stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim();
const origin = run('git', ['remote', 'get-url', 'origin']);
if (!/bamboo-light-studios(\.git)?$/.test(origin)) throw new Error(`Unexpected remote: ${origin}`);
const name = run('git', ['config', 'user.name']), email = run('git', ['config', 'user.email']);
const rev = run('git', ['rev-parse', '--short', 'HEAD']);
rmSync('dist', { recursive: true, force: true });
run(process.execPath, ['node_modules/vite/bin/vite.js', 'build']);
run('git', ['init', '-q', '-b', 'gh-pages'], 'dist');
run('git', ['-c', 'core.autocrlf=false', 'add', '-A'], 'dist');
run('git', ['-c', `user.name=${name}`, '-c', `user.email=${email}`, 'commit', '-q', '-m', `Publish ${rev}`, '-m', 'Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>'], 'dist');
run('git', ['push', '-q', '--force', origin, 'gh-pages'], 'dist');
rmSync('dist/.git', { recursive: true, force: true });
console.log(`Published ${rev} to gh-pages`);
