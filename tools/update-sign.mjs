#!/usr/bin/env node
// Signs the desktop apps' release zips so their updaters can trust a download
// (SPEC §4.10). ECDSA P-256 over SHA-256 of the whole zip, DER, base64, in
// <zip>.sig beside it. Node, CryptoKit and .NET all verify it with no extra
// library. The public half is tools/update-key.pem (committed, stamped into
// both apps by their build scripts); the private half lives only in the
// WALLPAPERS_UPDATE_KEY secret.
//
//   node tools/update-sign.mjs keygen <private.pem>   make the pair (once, ever)
//   node tools/update-sign.mjs sign <zip>...          needs WALLPAPERS_UPDATE_KEY (PEM text)
//   node tools/update-sign.mjs verify <zip>...        against tools/update-key.pem
import { createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), 'update-key.pem');
const fail = message => { console.error(`update-sign: ${message}`); process.exit(1); };
const [command, ...files] = process.argv.slice(2);

if (command === 'keygen') {
    const [out] = files;
    if (!out) fail('keygen needs a path for the private key');
    if (existsSync(out)) fail(`${out} exists; a new key would orphan every installed app's trust`);
    const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    writeFileSync(out, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
    writeFileSync(PUBLIC, publicKey.export({ type: 'spki', format: 'pem' }));
    console.log(`private key: ${out} (keep it secret; store it as WALLPAPERS_UPDATE_KEY)`);
    console.log(`public key: ${PUBLIC} (commit it)`);
} else if (command === 'sign') {
    const pem = process.env.WALLPAPERS_UPDATE_KEY;
    if (!pem) fail('WALLPAPERS_UPDATE_KEY is not set');
    const key = createPrivateKey(pem);
    if (key.asymmetricKeyDetails?.namedCurve !== 'prime256v1') fail('WALLPAPERS_UPDATE_KEY is not a P-256 key');
    // A key that doesn't match the committed public half would ship zips no app accepts.
    const ours = createPublicKey(key).export({ type: 'spki', format: 'pem' });
    if (ours.trim() !== readFileSync(PUBLIC, 'utf8').trim()) fail('WALLPAPERS_UPDATE_KEY does not match tools/update-key.pem');
    if (!files.length) fail('nothing to sign');
    for (const file of files) {
        writeFileSync(`${file}.sig`, sign('sha256', readFileSync(file), key).toString('base64') + '\n');
        console.log(`signed ${file}`);
    }
} else if (command === 'verify') {
    const key = createPublicKey(readFileSync(PUBLIC, 'utf8'));
    if (!files.length) fail('nothing to verify');
    for (const file of files) {
        const signature = Buffer.from(readFileSync(`${file}.sig`, 'utf8').trim(), 'base64');
        if (!verify('sha256', readFileSync(file), key, signature)) fail(`${file}.sig does not verify`);
        console.log(`verified ${file}`);
    }
} else {
    fail('usage: keygen <private.pem> | sign <zip>... | verify <zip>...');
}
