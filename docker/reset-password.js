// Gives an account a new random password, for someone who forgot theirs. It prints the password and
// writes the SQL that sets it, which goes to the database:
//
//   docker compose exec -T app node reset-password.js <username> | docker compose exec -T db psql -U puzzlebox -d puzzlebox
import process from 'node:process';

const username = (process.argv[2] ?? '').trim().toLowerCase();
// Same rule as sign-up. It also keeps anything unexpected out of the SQL.
if (!/^[a-z0-9_-]{3,20}$/.test(username)) {
	console.error('Usage: node reset-password.js <username>');
	process.exit(1);
}

// No look-alikes (0/o, 1/l/i), since someone will read this out or type it in.
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
const toHex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');

const password = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => LETTERS[b % LETTERS.length]).join('');
// Same format as hashPassword() in apps/web/src/lib/server/accounts.ts.
const rounds = 600_000;
const salt = crypto.getRandomValues(new Uint8Array(16));
const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
const hash = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, key, 256);

// The password goes to the screen (stderr), not into the pipe.
console.error(`New password for ${username}: ${password}\nIt works if the next line says UPDATE 1. UPDATE 0 means there's no such account.`);
console.log(`update accounts set password = 'pbkdf2:${rounds}:${toHex(salt)}:${toHex(new Uint8Array(hash))}' where username = '${username}';`);
