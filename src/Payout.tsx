import { useRef, useState } from 'react';
import { Keypair } from '@stellar/stellar-sdk/base';
import {
  ArrowRight,
  Check,
  Download,
  FileUp,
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
  formatXlm,
  parseCsv,
  validateRows,
  type Row,
  parseAmount,
} from './payroll.ts';
import { feeFor, memoBytes } from './stellar.ts';
import { Banner, Modal, money, short } from './ui.tsx';
import Review from './Review.tsx';
import type { Wallet as Connected } from './wallet.ts';
import { defaultReference, validReference } from './reconcile.ts';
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

export default function Payout({
  account,
  refresh,
}: {
  account: Connected | null;
  refresh: () => void;
}) {
  const [rows, setRows] = useState<Row[]>(examples.recipients);
  const [memo, setMemo] = useState(defaultReference);
  const [modal, setModal] = useState<'review' | 'import' | number | null>(null);
  const wallet = useRef<Keypair | null>(null);
  const close = () => setModal(null);
  const { errors, total, valid } = validateRows(
    rows,
    account?.address ?? wallet.current?.publicKey(),
  );
  const fee = feeFor(rows.length);
  const bytes = memoBytes(memo);
  const blocked = !valid || !validReference(memo);
  function update(index: number, row: Row) {
    const next = [...rows];
    next[index] = row;
    setRows(next);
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
                <label htmlFor="memo">Payout reference</label>
              </h2>
              <span className={bytes > 28 ? 'red' : ''}>{bytes}/28 bytes</span>
            </div>
            <div className="refInput">
              <input
                id="memo"
                value={memo}
                placeholder="e.g. Shoot-042"
                onChange={(e) => setMemo(e.target.value)}
              />
              <button
                className="outline"
                onClick={() => setMemo(defaultReference() + '-' + crypto.randomUUID().slice(0, 8))}
                title="Generate a fresh public reference"
              >
                New reference
              </button>
            </div>
            <p>
              {!validReference(memo) ? (
                <span role="alert" className="red">
                  Use 1–28 bytes with no leading or trailing spaces.
                </span>
              ) : (
                'Reuse this reference to check prior payments. Change it for a new job. Public on Stellar.'
              )}
            </p>
          </section>
        </div>
        <aside>
          <section className="card summary">
            <Banner total={total} />
            <div className="summaryBody">
              <h2>Before reconciliation</h2>
              <dl>
                <div>
                  <dt>Recipients</dt>
                  <dd>{rows.length}</dd>
                </div>
                <div>
                  <dt>Paying from</dt>
                  <dd>
                    <Wallet />
                    {account ? short(account.address) : 'Demo wallet'}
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
              <button className="primary" disabled={blocked} onClick={() => setModal('review')}>
                Review payout <ArrowRight />
              </button>
              <p className="note">Review checks for previous payments</p>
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
        <Review
          account={account}
          rows={rows}
          memo={memo}
          demo={wallet}
          close={close}
          done={() => {
            setRows([]);
            close();
            refresh();
          }}
        />
      )}
    </>
  );
}
