import { writeFile } from 'node:fs/promises';
import { Keypair, Operation } from '@stellar/stellar-sdk/base';
import { buildPayout, fund, hashOf, loadAccount, submit, transaction } from '../src/stellar.ts';

const sender = Keypair.random();
const recipients = ['Amara Okafor', 'Tunde Bello', 'Zainab Yusuf'].map((name, index) => ({
  name,
  address: Keypair.random().publicKey(),
  amount: ['125.00', '80.00', '45.00'][index],
}));
console.log('Requesting Testnet XLM for', sender.publicKey());
const { source } = await fund(sender);
const setup = transaction(source);
for (const { address } of recipients)
  setup.addOperation(Operation.createAccount({ destination: address, startingBalance: '2' }));
const create = setup.setTimeout(180).build();
create.sign(sender);
console.log('Create accounts', hashOf(create));
await submit(create);

const hashes: string[] = [];
for (const [index, rows] of [
  recipients,
  recipients.slice(0, 2).map((row) => ({ ...row, amount: '12.50' })),
].entries()) {
  const account = await loadAccount(sender.publicKey());
  if (!account) throw new Error('Missing payer');
  const tx = buildPayout(account.source, rows, index ? 'Crew bonus' : 'Design sprint');
  tx.sign(sender);
  console.log('Payout', hashOf(tx));
  hashes.push(await submit(tx));
}
console.log('Confirmed both payouts. Inspect with npm run verify -- <hash>');
if (process.argv.includes('--seed')) {
  await writeFile(
    new URL('../src/examples.json', import.meta.url),
    JSON.stringify({ setup: hashOf(create), recipients, hashes }, null, 2) + '\n',
  );
  await writeFile(
    new URL('../public/sample.csv', import.meta.url),
    'name,address,amount\n' +
      recipients.map((r) => [r.name, r.address, r.amount].join(',')).join('\n') +
      '\n',
  );
}
