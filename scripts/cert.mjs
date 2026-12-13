// Gets a Let's Encrypt certificate for HTTPS_DOMAIN by hand: you add one TXT record to your DNS, nothing else touches your DNS.
// Usage: pnpm cert [--staging]
import "dotenv/config";
import fs from "node:fs";
import readline from "node:readline/promises";
import acme from "acme-client";
import { config } from "../src/server/utilities/index.js";
import { certFiles, readCert, daysLeft } from "../src/server/services/https.js";

const domain = config.HTTPS_DOMAIN;
const staging = process.argv.includes(`--staging`);

if (!domain) {
  console.log(`Set HTTPS_DOMAIN in .env first, like HTTPS_DOMAIN=party.example.com`);
  process.exit(1);
}

const files = certFiles();
fs.mkdirSync(config.TLS_DIR, { recursive: true });

const existing = readCert();
if (existing) console.log(`Current certificate expires ${existing.expires.toDateString()} (${daysLeft(existing.expires)} days left).`);

const ask = async question => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  await rl.question(question);
  rl.close();
};

let accountKey;
if (fs.existsSync(files.account)) {
  accountKey = fs.readFileSync(files.account);
} else {
  accountKey = await acme.crypto.createPrivateKey();
  fs.writeFileSync(files.account, accountKey, { mode: 0o600 });
}

const client = new acme.Client({
  directoryUrl: staging ? acme.directory.letsencrypt.staging : acme.directory.letsencrypt.production,
  accountKey
});

const [key, csr] = await acme.crypto.createCsr({ altNames: [domain] });

console.log(`\nAsking Let's Encrypt${staging ? ` (staging)` : ``} for a certificate for ${domain}.`);
console.log(`By continuing you agree to the Let's Encrypt Subscriber Agreement: https://letsencrypt.org/repository/\n`);

const cert = await client.auto({
  csr,
  termsOfServiceAgreed: true,
  challengePriority: [`dns-01`],
  challengeCreateFn: async (authz, challenge, value) => {
    const name = `_acme-challenge.${authz.identifier.value}`;
    console.log(`Add this TXT record in your DNS (in Cloudflare the name is just the part before your domain):\n`);
    console.log(`  Type:    TXT`);
    console.log(`  Name:    ${name}`);
    console.log(`  Content: ${value}\n`);
    await ask(`Press Enter once it's saved. `);
    console.log(`Checking the record, this can take a minute...`);
  },
  challengeRemoveFn: async authz => {
    console.log(`Done with the TXT record. You can delete _acme-challenge.${authz.identifier.value} now.`);
  }
});

fs.writeFileSync(`${files.key}.new`, key, { mode: 0o600 });
fs.writeFileSync(`${files.cert}.new`, cert);
fs.renameSync(`${files.key}.new`, files.key);
fs.renameSync(`${files.cert}.new`, files.cert);

const saved = readCert();
console.log(`\nSaved. The certificate is good until ${saved.expires.toDateString()}.`);
console.log(`A running server picks it up within 12 hours, or restart it to use it right away.`);
