// Creates the admin login, or gives an existing one a new password.
//   npm run admin           on this computer
//   npm run admin -- --remote   on the live site
import { randomBytes, createHmac } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import readline from 'node:readline';
import { loginKey } from '../src/key.js';
const ask = (q, hide) => new Promise(ok => { const r = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true }); r.question(q, a => { r.close(); if (hide) console.log(); ok(a); }); if (hide) r._writeToOutput = () => {}; });
const username = (process.env.ADMIN_USER ?? await ask('Username: ')).trim().toLowerCase();
if (!/^[a-z0-9._-]{3,40}$/.test(username)) { console.error('Use 3 to 40 letters, numbers, dots or dashes.'); process.exit(1); }
const password = process.env.ADMIN_PASS ?? await ask('Password (at least 10 characters, not shown): ', true);
if (password.length < 10) { console.error('Use at least 10 characters.'); process.exit(1); }
if (!process.env.ADMIN_PASS && password !== await ask('Password again: ', true)) { console.error('The two passwords are different.'); process.exit(1); }
const salt = randomBytes(16).toString('hex'), hash = createHmac('sha256', salt).update(await loginKey(username, password)).digest('hex');
const sql = `INSERT INTO admins (username, salt, hash) VALUES ('${username}', '${salt}', '${hash}') ON CONFLICT (username) DO UPDATE SET salt = excluded.salt, hash = excluded.hash; DELETE FROM sessions WHERE username = '${username}'`;
const r = spawnSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'd1', 'execute', 'anugraha', process.argv.includes('--remote') ? '--remote' : '--local', '--yes', '--command', sql], { stdio: ['inherit', 'ignore', 'inherit'] });
console.log(r.status === 0 ? `Ready. "${username}" can log in now.` : 'This did not work. See the message above.'); process.exit(r.status ?? 1);
