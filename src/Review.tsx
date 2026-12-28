import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { Keypair } from '@stellar/stellar-sdk/base';
import { ArrowRight, LoaderCircle } from 'lucide-react';
import { Modal, money, short } from './ui.tsx';
import { reviewPlan, type Plan } from './reconcile.ts';
import {
  buildPayout,
  checkRecipients,
  loadAccount,
  hashOf,
  submit,
  Rejected,
  fund,
} from './stellar.ts';
import { remember, forgetRejected, receiptUrl } from './history.ts';
import { type Row, formatXlm } from './payroll.ts';
import { signWithWallet, type Wallet } from './wallet.ts';

type Props = {
  rows: Row[];
  memo: string;
  account: Wallet | null;
  demo: MutableRefObject<Keypair | null>;
  close: () => void;
  done: () => void;
};
const message = (e: unknown) =>
  e instanceof TypeError || e instanceof DOMException
    ? 'Could not reach Testnet. Check your connection and retry.'
    : e instanceof Error
      ? e.message
      : 'Check the wallet and try again.';

export default function Review({ rows, memo, account, demo, close, done }: Props) {
  const [plan, setPlan] = useState<Plan>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [unknown, setUnknown] = useState('');
  const [ack, setAck] = useState(false);
  const [attempt, retry] = useState(0);
  const sending = useRef(false);
  const address = account?.address;
  useEffect(() => {
    let ignore = false;
    setPlan(undefined);
    setError('');
    setAck(false);
    reviewPlan(rows, memo, address)
      .then((p) => {
        if (!ignore) setPlan(p);
      })
      .catch((e) => {
        if (!ignore) setError(message(e));
      });
    return () => {
      ignore = true;
    };
  }, [rows, memo, address, attempt]);

  // Serialize submissions from this origin. Two tabs can use different demo
  // signers, so Stellar sequence numbers alone do not protect that case.
  async function send() {
    if (!navigator.locks) return sendOnce();
    try {
      await navigator.locks.request(
        'crewstamp:testnet:submit',
        { ifAvailable: true },
        async (lock) => {
          if (!lock) {
            setError('Another tab is sending a payout. Wait for it to finish and review again.');
            return;
          }
          await sendOnce();
        },
      );
    } catch {
      setError('Could not coordinate with other tabs. Close other tabs and try again.');
    }
  }

  async function sendOnce() {
    if (
      !plan ||
      plan.overpaid ||
      !plan.due.length ||
      sending.current ||
      unknown ||
      (!ack && plan.omitted.length)
    )
      return;
    sending.current = true;
    setError('');
    let submitted = '';
    try {
      setBusy('Checking recipient accounts…');
      await checkRecipients(plan.due);
      setBusy(address ? 'Checking wallet…' : 'Preparing demo wallet…');
      const key = address ? null : (demo.current ?? Keypair.random());
      const sourceAddress = address ?? key!.publicKey();
      const existing = address || demo.current ? await loadAccount(sourceAddress) : null;
      if (key) demo.current = key;
      const payer = existing ?? (key ? await fund(key) : null);
      if (!payer) throw new Error('Fund this wallet on Stellar Testnet first.');
      // Read the sequence before the final history check. Concurrent sends
      // from the same account invalidate this sequence instead of paying twice.
      setBusy('Rechecking previous payments…');
      const fresh = await reviewPlan(rows, memo, address);
      if (fresh.hashes.join() !== plan.hashes.join()) {
        setPlan(fresh);
        setAck(false);
        throw new Error('Payment history changed. Review the updated amounts before continuing.');
      }
      if (plan.total + plan.fee > payer.available)
        throw new Error(
          'Only ' +
            formatXlm(payer.available) +
            ' XLM is available after the reserve and liabilities. Reduce the amount or fund the wallet.',
        );
      const tx = buildPayout(payer.source, plan.due, memo);
      if (key) tx.sign(key);
      else setBusy('Approve in your wallet…');
      const signed = account ? await signWithWallet(tx, account) : tx;
      const hash = hashOf(signed);
      setBusy('Confirming on Stellar…');
      remember(hash, address, memo);
      submitted = hash;
      await submit(signed);
      done();
      location.hash = receiptUrl(hash);
    } catch (e) {
      if (submitted && !(e instanceof Rejected)) setUnknown(submitted);
      else {
        if (submitted && e instanceof Rejected && !e.included) forgetRejected(submitted, address);
        setError(message(e));
      }
    } finally {
      sending.current = false;
      setBusy('');
    }
  }

  return (
    <Modal title="Review payout" locked={!!busy} close={close}>
      <div className="stack reconcile">
        <p>
          {address ? 'Your wallet · ' + short(address) : 'Temporary demo wallet · Friendbot'} ·
          Stellar Testnet
        </p>
        <div className="refNote">
          <strong>Reference · {memo}</strong>
          <p>
            {address
              ? 'Checks up to 500 recent account transactions and saved submissions.'
              : 'Checks up to 30 demo submissions saved in this browser.'}{' '}
            Only payments with this exact reference count.
          </p>
        </div>
        {!plan && !error && (
          <div role="status">
            <LoaderCircle className="spin" /> Checking previous payouts…
          </div>
        )}
        {plan && (
          <>
            {!!plan.hashes.length && (
              <div className="prior">
                <strong>Previous payments found</strong>
                {plan.hashes.map((h) => (
                  <a key={h} href={receiptUrl(h)} target="_blank" rel="noreferrer" className="link">
                    Receipt {short(h)} ↗
                  </a>
                ))}
              </div>
            )}
            <div>
              {plan.items.map(({ row, prior, difference }) => (
                <div className="detail" key={row.address}>
                  <div className="between">
                    <strong>{row.name}</strong>
                    <b>{money(difference > 0n ? difference : 0n)} XLM due</b>
                  </div>
                  <code>{row.address}</code>
                  {prior > 0n && (
                    <p className={difference < 0n ? 'red' : 'paid'}>
                      {difference === 0n
                        ? 'Already paid'
                        : difference < 0n
                          ? 'Overpaid'
                          : 'Partially paid'}{' '}
                      · {money(prior)} of {row.amount} XLM
                    </p>
                  )}
                </div>
              ))}
            </div>
            {plan.overpaid ? (
              <p role="alert">
                Previous payments exceed an amount in this list. Check the reference and amounts
                before continuing.
              </p>
            ) : !plan.due.length ? (
              <div className="refNote">
                <strong>Everyone is already paid.</strong>
                <p>No transaction needed. Use a different reference for a new job.</p>
              </div>
            ) : (
              <>
                {!!plan.omitted.length && (
                  <div className="refNote">
                    <strong>Check for a changed address</strong>
                    <p>
                      These addresses were paid under this reference but are missing from your
                      current list.
                    </p>
                    {plan.omitted.map((a) => (
                      <code key={a}>{a}</code>
                    ))}
                    <label>
                      <input
                        type="checkbox"
                        checked={ack}
                        onChange={(e) => setAck(e.target.checked)}
                      />
                      I checked the new list and want to continue.
                    </label>
                  </div>
                )}
                <div>
                  <p>
                    {plan.due.length} of {rows.length} recipients due · Fee {formatXlm(plan.fee)}{' '}
                    XLM
                  </p>
                  <div className="between">
                    <strong>Total with network fee</strong>
                    <b>{money(plan.total + plan.fee)} XLM</b>
                  </div>
                </div>
              </>
            )}
          </>
        )}
        {error && <span role="alert">{error}</span>}
        {unknown ? (
          <div role="alert">
            Submission status unknown. Check the receipt before sending again.{' '}
            <a className="link" href={receiptUrl(unknown)} onClick={close}>
              Check receipt
            </a>
          </div>
        ) : plan ? (
          <button
            className="primary"
            disabled={
              !!busy || (!plan.overpaid && !!plan.due.length && !!plan.omitted.length && !ack)
            }
            onClick={plan.overpaid || !plan.due.length ? close : send}
          >
            {busy ? (
              <>
                <LoaderCircle className="spin" />
                {busy}
              </>
            ) : plan.overpaid || !plan.due.length ? (
              'Back to editor'
            ) : (
              <>
                {plan.hashes.length ? 'Pay outstanding' : 'Send'} {money(plan.total)} XLM{' '}
                <ArrowRight />
              </>
            )}
          </button>
        ) : error ? (
          <button className="outline" onClick={() => retry((n) => n + 1)}>
            Check again
          </button>
        ) : null}
      </div>
    </Modal>
  );
}
