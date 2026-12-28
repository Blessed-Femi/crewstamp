import { useRef, useState } from 'react';
import { Keypair } from '@stellar/stellar-sdk/base';
import {
  ArrowRight,
  Check,
  Download,
  FileUp,
  LoaderCircle,
  Pencil,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Users,
  Wallet,
  FileText,
} from 'lucide-react';
import {
  MAX_RECIPIENTS,
  STROOPS_PER_XLM,
  formatXlm,
  parseCsv,
  validateRows,
  type Row,
  parseAmount,
} from './payroll.ts';
import {
  buildPayout,
  checkRecipients,
  feeFor,
  fund,
  hashOf,
  loadAccount,
  memoBytes,
  Rejected,
  submit,
} from './stellar.ts';
import { Banner, Modal, money, short } from './ui.tsx';
import { remember, receiptUrl } from './history.ts';
import examples from './examples.json';

const empty = { name: '', address: '', amount: '' };

function Editor({
  rows,
  index,
  save,
  close,
}: {
  rows: Row[];
  index: number;
  save: (row: Row) => void;
  close: () => void;
}) {
  const [row, set] = useState(rows[index] ?? empty);
  const [tried, attempt] = useState(false);
  const next = [...rows];
  next[index] = row;
  const errors = validateRows(next).errors[index];
  return (
    <Modal title={rows[index] ? 'Edit recipient' : 'Add recipient'} close={close}>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          attempt(true);
          if (!Object.keys(errors).length) save(row);
        }}
      >
        {(['name', 'address', 'amount'] as const).map((field) => (
          <label key={field}>
            {{ name: 'Name', address: 'Stellar Testnet address', amount: 'Amount (XLM)' }[field]}
            <input
              autoComplete="off"
              spellCheck={false}
              autoFocus={field === 'name'}
              placeholder={{ name: 'Recipient name', address: 'G…', amount: '0.00' }[field]}
              inputMode={field === 'amount' ? 'decimal' : 'text'}
              value={row[field]}
              onChange={(e) =>
                set({ ...row, [field]: field === 'name' ? e.target.value : e.target.value.trim() })
              }
            />
            {tried && errors[field] && <span role="alert">{errors[field]}</span>}
          </label>
        ))}
        <p>Use an active Testnet G address. Recipient names stay in this tab.</p>
        <button className="primary">
          <Check />
          {rows[index] ? 'Save changes' : 'Add recipient'}
        </button>
      </form>
    </Modal>
  );
}

function ImportCsv({ save, close }: { save: (rows: Row[]) => void; close: () => void }) {
  const [error, setError] = useState('');
  const [data, setData] = useState<Row[]>([]);
  return (
    <Modal title="Import CSV" close={close}>
      <div className="stack">
        <p>
          Replace the current list with up to 20 recipients. Use the columns{' '}
          <code>name,address,amount</code> in that order. All amounts are in XLM.
        </p>
        <a className="link" download href="./sample.csv">
          <Download />
          Download example CSV
        </a>
        <input
          type="file"
          accept=".csv,text/csv"
          aria-label="Choose CSV"
          onChange={async (e) => {
            setData([]);
            setError('');
            const file = e.target.files?.[0];
            if (!file) return;
            try {
              if (file.size > 65536) throw new Error('Choose a CSV smaller than 64 KB.');
              setData(parseCsv(await file.text()));
            } catch (err) {
              setError((err as Error).message);
            }
          }}
        />
        {error && <span role="alert">{error}</span>}
        <button className="primary" disabled={!data.length} onClick={() => save(data)}>
          Import {data.length || ''} {data.length === 1 ? 'recipient' : 'recipients'}
        </button>
      </div>
    </Modal>
  );
}

export default function Payout() {
  const [rows, setRows] = useState<Row[]>(examples.recipients);
  const [memo, setMemo] = useState('');
  const [modal, setModal] = useState<'review' | 'import' | number | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState('');
  const wallet = useRef<Keypair | null>(null);
  const close = () => {
    setModal(null);
    setError('');
  };
  const { errors, total, valid } = validateRows(rows, wallet.current?.publicKey());
  const fee = feeFor(rows.length);
  const bytes = memoBytes(memo);
  const over = total + fee > 9999n * STROOPS_PER_XLM;
  const blocked = !valid || over || bytes > 28;
  function update(index: number, row: Row) {
    const next = [...rows];
    next[index] = row;
    setRows(next);
  }

  async function send() {
    if (blocked || busy || pending) return;
    setError('');
    let hash = '';
    try {
      setBusy('Checking recipient accounts…');
      await checkRecipients(rows);
      setBusy('Preparing demo wallet…');
      const key = wallet.current ?? Keypair.random();
      const account = wallet.current ? await loadAccount(key.publicKey()) : null;
      wallet.current = key;
      const { source, balance } = account ?? (await fund(key));
      // Fresh Friendbot accounts have no subentries and need a 1 XLM reserve.
      const available = balance - STROOPS_PER_XLM;
      if (total + fee > available)
        throw new Error(
          'This wallet has ' +
            formatXlm(available) +
            ' XLM available after reserve. Reduce the payout or refresh for a new demo wallet.',
        );
      const tx = buildPayout(source, rows, memo);
      tx.sign(key);
      hash = hashOf(tx);
      setBusy('Confirming on Stellar…');
      remember(hash);
      await submit(tx);
      setRows([]);
      setMemo('');
      close();
      location.hash = receiptUrl(hash);
    } catch (err) {
      if (hash && !(err instanceof Rejected)) {
        setPending(hash);
      } else {
        setError(
          err instanceof TypeError || err instanceof DOMException
            ? 'Testnet could not be reached. Check your connection and try again.'
            : (err as Error).message,
        );
      }
    } finally {
      setBusy('');
    }
  }
  return (
    <>
      <div className="title between">
        <div>
          <h1>New payout</h1>
          <p>Pay your team in one Stellar transaction.</p>
        </div>
        <button className="outline" onClick={() => setModal('import')}>
          <FileUp />
          Import CSV
        </button>
      </div>
      <div className="columns">
        <div className="formCol">
          <section className="card list">
            <div className="between sectionHead">
              <h2>
                <Users />
                Recipients <span className="counter">{rows.length}</span>
              </h2>
              {rows.length ? (
                <button className="subtle" onClick={() => setRows([])}>
                  Clear all
                </button>
              ) : (
                <button className="link" onClick={() => setRows(examples.recipients)}>
                  <RotateCcw />
                  Load example
                </button>
              )}
            </div>
            {rows.length > 0 && (
              <div className="grid heading">
                <span>Recipient</span>
                <span>Amount</span>
              </div>
            )}
            {rows.map((row, i) => (
              <div key={i} className="payRow">
                <div className="grid">
                  <button
                    className="person"
                    onClick={() => setModal(i)}
                    title={'Edit ' + row.name + ' · ' + row.address}
                    aria-label={'Edit ' + row.name}
                  >
                    <span className={'avatar color' + (i % 4)}>
                      {(row.name.trim() || '?')
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((part) => part[0])
                        .join('')
                        .toUpperCase()}
                    </span>
                    <span className="personText">
                      <strong>{row.name || 'Missing name'}</strong>
                      <code>{short(row.address) || 'Missing address'}</code>
                    </span>
                    <Pencil className="edit" />
                  </button>
                  <label className={'amount' + (errors[i].amount ? ' bad' : '')}>
                    <input
                      aria-label={'Amount for ' + row.name}
                      inputMode="decimal"
                      placeholder="0.00"
                      value={row.amount}
                      onChange={(e) => update(i, { ...row, amount: e.target.value })}
                      onBlur={() => {
                        const val = parseAmount(row.amount);
                        if (val) update(i, { ...row, amount: money(val).replaceAll(',', '') });
                      }}
                    />
                    <span>XLM</span>
                  </label>
                  <button
                    className="icon trash"
                    aria-label={'Remove ' + row.name}
                    onClick={() => setRows(rows.filter((_, idx) => idx !== i))}
                  >
                    <Trash2 />
                  </button>
                </div>
                {Object.keys(errors[i]).length > 0 && (
                  <button role="alert" onClick={() => setModal(i)}>
                    {Object.values(errors[i]).join(' ')} Edit
                  </button>
                )}
              </div>
            ))}
            {!rows.length && (
              <p className="empty">Add a recipient or load the example team to get started.</p>
            )}
            <button
              className="add"
              disabled={rows.length >= MAX_RECIPIENTS}
              onClick={() => setModal(rows.length)}
            >
              <Plus />
              {rows.length >= MAX_RECIPIENTS ? '20 recipient limit' : 'Add recipient'}
            </button>
          </section>
          <section className="card memo">
            <div className="between">
              <h2>
                <FileText />
                <label htmlFor="memo">Payment memo</label>
                <small>Optional</small>
              </h2>
              <span className={bytes > 28 ? 'red' : ''}>{bytes}/28 bytes</span>
            </div>
            <input
              id="memo"
              value={memo}
              placeholder="e.g. Design sprint"
              onChange={(e) => setMemo(e.target.value)}
            />
            <p>
              {bytes > 28 ? 'Shorten the memo to 28 bytes. ' : ''}Visible on Stellar. Leave out
              private information.
            </p>
          </section>
        </div>
        <aside>
          <section className="card summary">
            <Banner total={total} />
            <div className="summaryBody">
              <h2>Payout summary</h2>
              <dl>
                <div>
                  <dt>Recipients</dt>
                  <dd>{rows.length}</dd>
                </div>
                <div>
                  <dt>Paying from</dt>
                  <dd>
                    <Wallet />
                    Demo wallet
                  </dd>
                </div>
                <div>
                  <dt>Network fee</dt>
                  <dd>{formatXlm(fee)} XLM</dd>
                </div>
                <div className="total">
                  <dt>Total with fee</dt>
                  <dd>{money(total + fee)} XLM</dd>
                </div>
              </dl>
              {over && (
                <p role="alert">Lower the total to fit the demo wallet’s 9,999 XLM limit.</p>
              )}
              <button
                className="primary"
                disabled={blocked || !!busy || !!pending}
                onClick={() => setModal('review')}
              >
                Review payout <ArrowRight />
              </button>
              <p className="note">Testnet XLM only · No real funds</p>
            </div>
          </section>
          <div className="assurance">
            <ShieldCheck />
            <div>
              <strong>All or nothing</strong>
              <p>If any payment fails, nobody gets paid. You can fix the batch and retry.</p>
            </div>
          </div>
        </aside>
      </div>
      {typeof modal === 'number' && (
        <Editor
          rows={rows}
          index={modal}
          close={close}
          save={(row) => {
            update(modal, row);
            close();
          }}
        />
      )}
      {modal === 'import' && (
        <ImportCsv
          close={close}
          save={(next) => {
            setRows(next);
            close();
          }}
        />
      )}
      {modal === 'review' && (
        <Modal title="Review payout" locked={!!busy} close={close}>
          <div className="stack">
            <p>
              Check every address. We’ll use a temporary wallet funded by Stellar Friendbot. Only
              Testnet XLM will move.
            </p>
            <div>
              {rows.map((row) => (
                <div className="detail" key={row.address}>
                  <div className="between">
                    <strong>{row.name}</strong>
                    <b>{row.amount} XLM</b>
                  </div>
                  <code>{row.address}</code>
                </div>
              ))}
            </div>
            {memo && <div>Public memo · {memo}</div>}
            <div className="between">
              <strong>Total with network fee</strong>
              <b>{money(total + fee)} XLM</b>
            </div>
            {error && <span role="alert">{error}</span>}
            {pending ? (
              <div role="alert">
                Submission status unknown. Check the receipt before sending again.
                <a className="link" href={receiptUrl(pending)} onClick={close}>
                  Check receipt
                </a>
              </div>
            ) : (
              <button className="primary" disabled={!!busy} onClick={send}>
                {busy ? (
                  <>
                    <LoaderCircle className="spin" />
                    {busy}
                  </>
                ) : (
                  <>
                    Send {money(total)} XLM <ArrowRight />
                  </>
                )}
              </button>
            )}
          </div>
        </Modal>
      )}
      {pending && (
        <p role="alert">
          Submission status unknown. <a href={receiptUrl(pending)}>Check the receipt</a> before
          reloading.
        </p>
      )}
    </>
  );
}
