import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  Download,
  ReceiptText,
  RefreshCw,
  Search,
} from 'lucide-react';
import type { BatchRecord } from './ledger.ts';
import { receiptUrl } from './history.ts';
import { HORIZON } from './receipt.ts';
import {
  filterBatches,
  reportBatch,
  reportCsv,
  reportTotals,
  type StatusFilter,
} from './reports.ts';
import { money, short } from './ui.tsx';
import './dashboard.css';

type DashboardProps = {
  records: BatchRecord[];
  loading: boolean;
  error: string;
  refresh: () => void;
  address?: string;
};

const statuses = {
  all: 'All statuses',
  confirmed: 'Confirmed',
  failed: 'Failed',
  unknown: 'Unknown',
};

function downloadReport(batches: ReturnType<typeof reportBatch>[]) {
  const csv = new Blob(['\uFEFF', reportCsv(batches)], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(csv);
  link.download = 'crewstamp-testnet-' + new Date().toISOString().slice(0, 10) + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function BatchRow({ batch }: { batch: ReturnType<typeof reportBatch> }) {
  const { hash, status, createdAt, fee, reference, payments, total } = batch;
  const failed = status === 'failed';
  const date = createdAt ? new Date(createdAt) : null;
  return (
    <a
      className="batch-row"
      href={failed ? HORIZON + '/transactions/' + hash : receiptUrl(hash)}
      target={failed ? '_blank' : undefined}
      rel={failed ? 'noreferrer' : undefined}
      title={failed ? 'View failed transaction on Horizon' : 'Check this receipt'}
    >
      <span className="batch-name">
        <strong dir="auto">{reference || 'No reference'}</strong>
        <code>{short(hash)}</code>
      </span>
      <span className="batch-status" data-status={status}>
        {statuses[status]}
      </span>
      <span className="batch-date">
        {date ? (
          <time dateTime={createdAt} title={date.toLocaleString()}>
            {date.toLocaleDateString(undefined, {
              year: 'numeric',
              month: 'short',
              day: 'numeric',
            })}
            <small>
              {date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
            </small>
          </time>
        ) : (
          'Date unavailable'
        )}
      </span>
      <span className="batch-sum">
        {payments.length > 0 ? (
          <>
            <strong>{money(total)} XLM</strong>
            <small>
              {payments.length} {payments.length === 1 ? 'payment' : 'payments'}
            </small>
          </>
        ) : failed ? (
          'No payment'
        ) : (
          'Unverified'
        )}
      </span>
      <span className="batch-fee">{fee ? fee + ' XLM' : '—'}</span>
      {failed ? <ArrowUpRight /> : <ChevronRight />}
    </a>
  );
}

export default function Dashboard({ records, loading, error, refresh, address }: DashboardProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<StatusFilter>('all');
  const batches = useMemo(() => records.map(reportBatch), [records]);
  const visible = filterBatches(batches, filter, search);
  const stats = reportTotals(visible);

  return (
    <div className="dashboard">
      <div className="title between">
        <div>
          <h1>Payment history</h1>
          <p>
            {address ? (
              <>
                Recent XLM payouts from the last 100 transactions and saved submissions for{' '}
                <code title={address}>{short(address)}</code>.
              </>
            ) : (
              'Up to 30 recent demo submissions saved in this browser.'
            )}
          </p>
        </div>
        <button className="outline" disabled={loading} onClick={refresh}>
          <RefreshCw className={loading ? 'spin' : ''} /> {loading ? 'Checking…' : 'Refresh'}
        </button>
      </div>
      {error && (
        <p className="card report-message" role="alert">
          {error}
        </p>
      )}
      {!records.length ? (
        loading ? (
          <p role="status">Looking up payments on Stellar Testnet…</p>
        ) : (
          !error && (
            <section className="card report-empty">
              <ReceiptText />
              <h2>No recent payouts</h2>
              <p>
                {address
                  ? 'No supported outgoing XLM payments were found for this wallet.'
                  : 'Send a payout in this browser to start tracking payments.'}
              </p>
              <div>
                <a href="#/" className="link">
                  New payout <ArrowRight />
                </a>
                <a href="#/receipts" className="subtle">
                  View example receipts
                </a>
              </div>
            </section>
          )
        )
      ) : (
        <>
          <section className="card report-stats" aria-label="Summary of matching batches">
            <div>
              <span>Total sent</span>
              <strong>
                {money(stats.total)} <small>XLM</small>
              </strong>
            </div>
            <div>
              <span>Unique recipients</span>
              <strong>{stats.recipients}</strong>
            </div>
            <div>
              <span>Confirmed</span>
              <strong>{stats.confirmed}</strong>
            </div>
            <div>
              <span>Failed</span>
              <strong>{stats.failed}</strong>
            </div>
            <div>
              <span>Unknown</span>
              <strong>{stats.unknown}</strong>
            </div>
          </section>
          <section className="card report-list" aria-label="Payout batches" aria-busy={loading}>
            <div className="report-tools">
              <label>
                <Search />
                <input
                  type="search"
                  aria-label="Search by reference, address or hash"
                  placeholder="Search by reference, address or hash"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </label>
              <select
                aria-label="Filter by status"
                value={filter}
                onChange={(e) => setFilter(e.target.value as StatusFilter)}
              >
                {Object.entries(statuses).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <button
                className="outline"
                disabled={!visible.length || loading}
                onClick={() => downloadReport(visible)}
              >
                <Download /> Export CSV
              </button>
            </div>
            <p className="report-info" aria-live="polite">
              {visible.length} of {records.length} {records.length === 1 ? 'batch' : 'batches'}.
              Totals and CSV include entire matching batches.
            </p>
            {visible.length ? (
              <>
                <div className="batch-row report-head" aria-hidden="true">
                  <span>Reference / hash</span>
                  <span>Status</span>
                  <span>Date</span>
                  <span>Sent</span>
                  <span>Network fee</span>
                </div>
                {visible.map((batch) => (
                  <BatchRow batch={batch} key={batch.hash} />
                ))}
              </>
            ) : (
              <div className="report-empty">
                <p>No matching batches.</p>
                <button
                  className="link"
                  onClick={() => {
                    setSearch('');
                    setFilter('all');
                  }}
                >
                  Clear filters
                </button>
              </div>
            )}
          </section>
          {!!stats.unknown && (
            <p className="report-info">
              Unknown means this view could not verify a saved submission. Open its receipt and
              check the hash before sending again.
            </p>
          )}
        </>
      )}
    </div>
  );
}
