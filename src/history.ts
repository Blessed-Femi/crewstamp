const key = 'crewstamp:testnet:hashes';
type Entry = { hash: string; memo?: string };
const storageKey = (address?: string) => (address ? key + ':' + address : key);

// Older demo sessions stored bare hashes. Keep them visible after migration.
function entries(address?: string): Entry[] {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey(address)) ?? '[]');
    if (!Array.isArray(data)) return [];
    return data
      .map((row) => (typeof row === 'string' ? { hash: row } : row))
      .filter((row) => typeof row?.hash === 'string' && /^[a-f0-9]{64}$/.test(row.hash))
      .slice(0, 30);
  } catch {
    return [];
  }
}
export const savedHashes = () => entries().map((item) => item.hash);
export const walletHashes = (address: string) => entries(address).map((item) => item.hash);
export const referenceHashes = (memo: string, address?: string) =>
  entries(address)
    .filter((item) => item.memo === memo)
    .map((item) => item.hash);
export function remember(hash: string, address?: string, memo?: string) {
  const next = [{ hash, memo }, ...entries(address).filter((row) => row.hash !== hash)].slice(
    0,
    30,
  );
  try {
    localStorage.setItem(storageKey(address), JSON.stringify(next));
  } catch {
    throw new Error('Enable browser storage so the app can track this submission before sending.');
  }
}
export function forgetRejected(hash: string, address?: string) {
  try {
    localStorage.setItem(
      storageKey(address),
      JSON.stringify(entries(address).filter((item) => item.hash !== hash)),
    );
  } catch {
    /* Keep unresolved submissions visible if storage failed. */
  }
}
export function receiptUrl(hash: string) {
  return '#/receipts/' + hash;
}
