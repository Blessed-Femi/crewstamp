import { createRoot } from 'react-dom/client';
import { useState, useEffect } from 'react';
import { CircleHelp, Send, ReceiptText, History } from 'lucide-react';
import Payout from './Payout.tsx';
import { Receipts, Proof } from './Receipts.tsx';
import { Modal } from './ui.tsx';
import './style.css';

import WalletControl from './WalletControl.tsx';
import { refreshWallet, type Wallet } from './wallet.ts';
import Dashboard from './Dashboard.tsx';
import { loadHistory, type BatchRecord } from './ledger.ts';
import './integration.css';

function HistoryPage({ address }: { address?: string }) {
  const [records, setRecords] = useState<BatchRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    loadHistory(address)
      .then((data) => {
        if (active) setRecords(data);
      })
      .catch((e) => {
        if (active) {
          setRecords([]);
          setError(e.message);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [address, attempt]);
  return (
    <Dashboard
      records={records}
      loading={loading}
      error={error}
      address={address}
      refresh={() => retry((n) => n + 1)}
    />
  );
}

function App() {
  const [wallet, connect] = useState<Wallet | null>(null);
  function refresh() {
    if (wallet)
      void refreshWallet()
        .then((next) =>
          connect((current) =>
            current === wallet && next.address === current.address ? next : current,
          ),
        )
        .catch(() => {
          /* A failed refresh must never trigger a second payment. */
        });
  }
  const [path, setPath] = useState(location.hash);
  const [guide, show] = useState(false);
  useEffect(() => {
    function route() {
      setPath(location.hash);
      window.scrollTo(0, 0);
    }
    window.addEventListener('hashchange', route);
    return () => window.removeEventListener('hashchange', route);
  }, []);
  const history = path.startsWith('#/receipts');
  const dashboard = path === '#/history';
  const hash = path.split('/')[2];
  return (
    <>
      <header>
        <div className="wrap bar">
          <a className="brand" href="#/">
            <img src="./mark.svg" alt="" />
            Crewstamp
          </a>
          <nav>
            <a href="#/" aria-current={!history && !dashboard ? 'page' : undefined}>
              <Send />
              New payout
            </a>
            <a href="#/history" aria-current={dashboard ? 'page' : undefined}>
              <History />
              History
            </a>
            <a href="#/receipts" aria-current={history ? 'page' : undefined}>
              <ReceiptText />
              Receipts
            </a>
          </nav>
          <div className="network">
            <i />
            <span>Stellar </span>Testnet
          </div>
          <WalletControl wallet={wallet} onChange={connect} />
          <button className="help" aria-label="How it works" onClick={() => show(true)}>
            <CircleHelp />
            <span>How it works</span>
          </button>
        </div>
      </header>
      <main className="wrap">
        <div hidden={history || dashboard}>
          <Payout account={wallet} refresh={refresh} />
        </div>
        {dashboard && <HistoryPage key={wallet?.address ?? 'demo'} address={wallet?.address} />}
        {history &&
          (hash ? <Proof key={hash} hash={hash} /> : <Receipts address={wallet?.address} />)}
      </main>
      {guide && (
        <Modal title="How Crewstamp works" close={() => show(false)}>
          <div className="stack guide">
            <p>
              For team leads paying freelancers or event crews, Crewstamp turns a list of payments
              into one Stellar transaction.
            </p>
            <div>
              <strong>1. Prepare your list</strong>
              <p>
                Try the sample team, click a name to edit it, or import a CSV. Use up to 20 active
                Testnet G addresses.
              </p>
            </div>
            <div>
              <strong>2. Review and send</strong>
              <p>
                Choose a public reference for the job. Review subtracts prior payments under that
                exact reference from each address’s target. Change it for a new job. Use a temporary
                Friendbot wallet or connect Varial on Testnet.
              </p>
            </div>
            <div>
              <strong>3. Share the receipt</strong>
              <p>
                Anyone can check all addresses, amounts and the memo using the transaction hash.
                Names stay in this tab. Use History to export a CSV. Testnet resets can erase
                history.
              </p>
            </div>
            <a className="primary" href="#/receipts" onClick={() => show(false)}>
              Explore verified examples
            </a>
          </div>
        </Modal>
      )}
    </>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
