import { getReceipt } from '../src/receipt.ts';
import { formatXlm, parseAmount } from '../src/payroll.ts';
import examples from '../src/examples.json' with { type: 'json' };
import assert from 'node:assert/strict';

const inputs = process.argv.slice(2);
for (const hash of inputs.length ? inputs : examples.hashes) {
  const receipt = await getReceipt(hash);
  if (!inputs.length) {
    const first = hash === examples.hashes[0];
    const rows = first ? examples.recipients : examples.recipients.slice(0, 2);
    assert.deepStrictEqual(
      receipt.payments,
      rows.map((row) => ({
        address: row.address,
        amount: first ? formatXlm(parseAmount(row.amount)!) : '12.5',
      })),
    );
    assert.equal(receipt.memo, first ? 'Design sprint' : 'Crew bonus');
  }
  console.log('Verified Stellar Testnet transaction', hash);
  console.log(receipt);
}
