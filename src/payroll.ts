import { StrKey } from '@stellar/stellar-sdk/base';

export type Row = { name: string; address: string; amount: string };
type RowErrors = Partial<Record<keyof Row, string>>;

export const MAX_RECIPIENTS = 20;
export const STROOPS_PER_XLM = 10_000_000n;
const MAX_STROOPS = (1n << 63n) - 1n;

export function formatXlm(stroops: bigint): string {
  if (stroops < 0n) return '-' + formatXlm(-stroops);
  const whole = stroops / STROOPS_PER_XLM;
  const fraction = (stroops % STROOPS_PER_XLM).toString().padStart(7, '0').replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : whole.toString();
}

export function parseAmount(amount: string): bigint | undefined {
  if (!/^\d{1,12}(?:\.\d{1,7})?$/.test(amount)) return;
  const [whole, fraction = ''] = amount.split('.');
  const value = BigInt(whole + fraction.padEnd(7, '0'));
  if (value > 0n && value <= MAX_STROOPS) return value;
}

export function validateRows(rows: Row[], sender?: string) {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const { address } of rows) {
    if (seen.has(address)) duplicates.add(address);
    seen.add(address);
  }

  let total = 0n;
  const errors = rows.map(({ name, address, amount }, index) => {
    const error: RowErrors = {};
    if (!name.trim()) error.name = 'Enter a name.';
    else if (name.length > 48) error.name = 'Use at most 48 characters.';

    if (index >= MAX_RECIPIENTS)
      error.address = `Limit each batch to ${MAX_RECIPIENTS} recipients.`;
    else if (!StrKey.isValidEd25519PublicKey(address))
      error.address = 'Enter a valid Stellar G address.';
    else if (address === sender) error.address = 'Use a different address from the sender.';
    else if (duplicates.has(address)) error.address = 'This address appears more than once.';

    const stroops = parseAmount(amount);
    if (stroops === undefined)
      error.amount = 'Enter a positive XLM amount with up to 7 decimal places.';
    else {
      total += stroops;
      if (total > MAX_STROOPS) error.amount = 'Batch total exceeds the Stellar balance limit.';
    }
    return error;
  });

  return {
    errors,
    total,
    valid: rows.length > 0 && errors.every((error) => !Object.keys(error).length),
  };
}

function* csvRecords(input: string): Generator<string[], undefined> {
  let cells: string[] = [];
  let field = '';
  let quoted = false;
  let closed = false;
  const csv = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');

  for (const char of csv + '\n') {
    if (quoted) {
      if (char === '"') {
        quoted = false;
        closed = true;
      } else field += char;
    } else if (char === '"') {
      if (closed)
        field += '"'; // A doubled quote inside a quoted field.
      else if (field) throw new Error('Unexpected quote in CSV. Quote the entire field.');
      quoted = true;
      closed = false;
    } else if (char === ',' || char === '\n') {
      cells.push(field.trim());
      field = '';
      closed = false;
      if (char === ',') continue;
      if (cells.length !== 1 || cells[0]) yield cells;
      cells = [];
    } else if (closed) {
      throw new Error('Unexpected text after a closing quote in the CSV.');
    } else field += char;
  }
  if (quoted) throw new Error('Missing closing quote in the CSV.');
}

// Keep structurally valid rows editable even if individual payment fields need fixing.
export function parseCsv(input: string): Row[] {
  const records = csvRecords(input);
  const header = records.next().value;
  if (header?.length !== 3 || header.join(',').toLowerCase() !== 'name,address,amount') {
    throw new Error('Start the CSV with the header name,address,amount.');
  }
  const rows: Row[] = [];
  for (const cells of records) {
    if (cells.length !== 3) throw new Error(`Expected 3 columns for recipient ${rows.length + 1}.`);
    if (rows.length === MAX_RECIPIENTS)
      throw new Error(`Import at most ${MAX_RECIPIENTS} recipients.`);
    const [name = '', address = '', amount = ''] = cells;
    rows.push({ name, address, amount });
  }
  if (!rows.length) throw new Error('Include at least one recipient after the header.');
  return rows;
}
