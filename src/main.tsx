import { createRoot } from 'react-dom/client';
import { useState, useEffect } from 'react';
import { CircleHelp, Send, ReceiptText } from 'lucide-react';
import Payout from './Payout.tsx';
import { Receipts, Proof } from './Receipts.tsx';
import { Modal } from './ui.tsx';
import './style.css';

function App() {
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
            <a href="#/" aria-current={!history ? 'page' : undefined}>
              <Send />
              New payout
            </a>
            <a href="#/receipts" aria-current={history ? 'page' : undefined}>
              <ReceiptText />
              Receipts
            </a>
          </nav>
          <div className="network">
            <i />
            Stellar Testnet
          </div>
          <button className="help" aria-label="How it works" onClick={() => show(true)}>
            <CircleHelp />
            <span>How it works</span>
          </button>
        </div>
      </header>
      <main className="wrap">
        <div hidden={history}>
          <Payout />
        </div>
        {history && (hash ? <Proof key={hash} hash={hash} /> : <Receipts />)}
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
                Confirm each amount and address. Friendbot funds a temporary payer in this tab.
                Closing or refreshing the page discards the key.
              </p>
            </div>
            <div>
              <strong>3. Share the receipt</strong>
              <p>
                Anyone can check all addresses, amounts and the memo using the transaction hash.
                Names stay private. Testnet resets can erase history.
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
