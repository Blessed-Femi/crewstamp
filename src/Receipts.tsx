import { useState, useEffect } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  BadgeCheck,
  ChevronRight,
  LoaderCircle,
  ReceiptText,
  Search,
} from 'lucide-react';
import { getReceipt, HORIZON, type Receipt } from './receipt.ts';
import { walletHashes, savedHashes, receiptUrl } from './history.ts';
import { money, short, CopyButton } from './ui.tsx';
import { parseAmount } from './payroll.ts';
import examples from './examples.json';

export function Receipts({ address }: { address?: string }) {
  const [hash, setHash] = useState('');
  const recent = address ? walletHashes(address) : savedHashes();
  return (
    <div className="narrow">
      <div className="title">
        <h1>Receipts</h1>
        <p>Look up a payout using its Stellar Testnet transaction hash.</p>
      </div>
      <form
        className="card search"
        onSubmit={(e) => {
          e.preventDefault();
          location.hash = receiptUrl(hash.trim().toLowerCase());
        }}
      >
        <input
          required
          pattern="[a-fA-F0-9]{64}"
          title="64 hexadecimal characters"
          value={hash}
          onChange={(e) => setHash(e.target.value.trim())}
          placeholder="Paste transaction hash"
          aria-label="Transaction hash"
          spellCheck={false}
        />
        <button className="primary">
          <Search />
          Verify
        </button>
      </form>
      {!!recent.length && (
        <section className="card history">
          <h2>Submitted from this browser</h2>
          {recent.map((h) => (
            <a href={receiptUrl(h)} key={h}>
              <ReceiptText />
              <code>{short(h)}</code>
              <ChevronRight />
            </a>
          ))}
        </section>
      )}
      <section className="card history">
        <h2>Example receipts</h2>
        <p>Open either payout to check it against the Stellar Testnet ledger.</p>
        {examples.hashes.map((h, i) => (
          <a href={receiptUrl(h)} key={h}>
            <ReceiptText />
            <strong>{i ? 'Crew bonus' : 'Design sprint'}</strong>
            <code>{short(h)}</code>
            <ChevronRight />
          </a>
        ))}
      </section>
    </div>
  );
}

export function Proof({ hash }: { hash: string }) {
  const [data, setData] = useState<Receipt>();
  const [error, setError] = useState('');
  const [count, retry] = useState(0);
  useEffect(() => {
    let ignore = false;
    setError('');
    getReceipt(hash)
      .then((r) => {
        if (!ignore) setData(r);
      })
      .catch((err) => {
        if (!ignore) setError(err.message);
      });
    return () => {
      ignore = true;
    };
  }, [hash, count]);
  const total = data?.payments.reduce((sum, p) => sum + parseAmount(p.amount)!, 0n);
  return (
    <div className="narrow">
      <a className="link back" href="#/receipts">
        <ArrowLeft />
        All receipts
      </a>
      <section className="card proof">
        {error ? (
          <>
            <h2>Couldn’t verify this payout</h2>
            <p role="alert">{error}</p>
            <code>{hash}</code>
            <button className="outline" onClick={() => retry(count + 1)}>
              Check again
            </button>
          </>
        ) : !data ? (
          <h2 role="status">
            <LoaderCircle className="spin" />
            Checking Stellar Testnet…
          </h2>
        ) : (
          <>
            <div className="verified">
              <BadgeCheck />
              Payout verified
            </div>
            <h1>{money(total!)} XLM</h1>
            <p>
              {data.payments.length} {data.payments.length === 1 ? 'payment' : 'payments'} · Stellar
              Testnet · {new Date(data.createdAt).toLocaleString()}
            </p>
            <div className="actions">
              <CopyButton label="Copy receipt link" value={location.href} />
              <a
                className="outline"
                href={HORIZON + '/transactions/' + hash}
                target="_blank"
                rel="noreferrer"
              >
                View on Horizon <ArrowUpRight />
              </a>
            </div>
            <h2>Payments</h2>
            {data.payments.map((p, i) => (
              <div className="detail" key={i}>
                <strong>{p.amount} XLM</strong>
                <code>{p.address}</code>
              </div>
            ))}
            <h2>Transaction details</h2>
            <div className="detail">
              <strong>Hash</strong>
              <div className="between">
                <code>{hash}</code>
                <CopyButton value={hash} />
              </div>
            </div>
            <div className="detail">
              <strong>From</strong>
              <code>{data.sender}</code>
            </div>
            {data.memo && (
              <div className="between detail">
                <strong>Memo</strong>
                {data.memo}
              </div>
            )}
            <div className="between detail">
              <strong>Fee paid</strong>
              {data.fee} XLM
            </div>
            <div className="between detail">
              <strong>Ledger</strong>
              {data.ledger}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
