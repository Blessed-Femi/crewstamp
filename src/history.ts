const key = 'crewstamp:testnet:hashes';
export function savedHashes(): string[] {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(data)
      ? data.filter((h) => typeof h === 'string' && /^[a-f0-9]{64}$/.test(h))
      : [];
  } catch {
    return [];
  }
}
export function remember(hash: string) {
  try {
    localStorage.setItem(
      key,
      JSON.stringify([hash, ...savedHashes().filter((h) => h !== hash)].slice(0, 30)),
    );
  } catch {
    /* Receipt URLs work without local storage. */
  }
}
export function receiptUrl(hash: string) {
  return '#/receipts/' + hash;
}
