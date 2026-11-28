/* Make a Game Master password hash (v0.56). The password is read from the terminal without echo (or from stdin when piped)
   and is never written anywhere; only the hash is printed.
     npm run gm:hash                 → scrypt line for the server's GM_PASSWORD_HASH secret (docs/server/GAME_MASTER.md)
     npm run gm:hash -- --offline    → PBKDF2 line for GM_OFFLINE_HASH in src/gm.js (the browser build; public, see the note there)
   Use a different password for the server than for the offline build: the offline hash ships inside a public web page. */
import crypto = require('node:crypto');
import { hashGmPassword } from '../server/src/gm/password';

export const OFFLINE_ITER = 600000;   // OWASP 2023 figure for PBKDF2-HMAC-SHA256; src/gm.js reads the count from the line itself
export function offlineHash(pw: string, salt = crypto.randomBytes(16), iter = OFFLINE_ITER) {
  return ['pbkdf2-sha256', iter, salt.toString('base64'), crypto.pbkdf2Sync(pw.normalize('NFC'), salt, iter, 32, 'sha256').toString('base64')].join('$');
}

function readSecret(prompt: string): Promise<string> {
  const stdin = process.stdin;
  if (!stdin.isTTY) return new Promise(res => { let d = ''; stdin.setEncoding('utf8'); stdin.on('data', c => d += c); stdin.on('end', () => res(d.replace(/\r?\n$/, ''))); });
  return new Promise(res => {
    process.stderr.write(prompt); let pw = ''; stdin.setRawMode(true); stdin.resume(); stdin.setEncoding('utf8');
    const on = (ch: string) => {
      for (const c of ch) {
        if (c === '\r' || c === '\n') { stdin.setRawMode(false); stdin.pause(); stdin.off('data', on); process.stderr.write('\n'); return res(pw); }
        if (c === '\u0003') { process.stderr.write('\n'); process.exit(130); }
        if (c === '\u007f' || c === '\b') pw = pw.slice(0, -1); else pw += c;
      }
    };
    stdin.on('data', on);
  });
}

async function main() {
  const offline = process.argv.includes('--offline');
  const pw = await readSecret('Game Master password: ');
  if (process.stdin.isTTY) { const again = await readSecret('Again: '); if (again !== pw) { console.error('The two entries differ. Nothing was made.'); process.exit(1); } }
  if (pw.length < 8) { console.error('Use at least 8 characters.'); process.exit(1); }
  console.log(offline ? offlineHash(pw) : await hashGmPassword(pw));
}
if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
