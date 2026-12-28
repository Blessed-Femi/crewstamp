import { useState } from 'react';
import { ArrowUpRight, LoaderCircle, LogOut, RefreshCw, Wallet as WalletIcon } from 'lucide-react';
import { CopyButton, Modal, money } from './ui.tsx';
import { connectWallet, disconnectWallet, refreshWallet, type Wallet } from './wallet.ts';
import './wallet.css';

type Props = {
  wallet: Wallet | null;
  onChange: (wallet: Wallet | null) => void;
};

export default function WalletControl({ wallet, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  async function update(action: 'connect' | 'refresh' | 'disconnect') {
    setError('');
    setBusy(
      { connect: 'Check Varial…', refresh: 'Refreshing…', disconnect: 'Disconnecting…' }[action],
    );
    try {
      if (action === 'disconnect') {
        const revoked = await disconnectWallet();
        onChange(null);
        if (revoked) setOpen(false);
        else
          setError(
            'Disconnected from Crewstamp. Remove this site in Varial to revoke the extension permission.',
          );
      } else {
        const next = await (action === 'connect' ? connectWallet() : refreshWallet());
        if (wallet && next.address !== wallet.address)
          throw new Error(
            'The active account changed. Disconnect and reconnect to switch accounts.',
          );
        onChange(next);
      }
    } catch (err) {
      setError(
        err instanceof TypeError || err instanceof DOMException
          ? 'Could not reach Testnet. Check your connection and retry.'
          : (err as Error).message,
      );
    } finally {
      setBusy('');
    }
  }

  return (
    <>
      <button
        className="wallet"
        aria-haspopup="dialog"
        aria-label={wallet ? 'Manage wallet' : 'Connect wallet'}
        onClick={() => {
          setError('');
          setOpen(true);
        }}
      >
        <WalletIcon />
        {wallet ? (
          <span>
            {wallet.address.slice(0, 4)}…{wallet.address.slice(-4)}
          </span>
        ) : (
          <span>
            Connect<span className="wallet-label"> wallet</span>
          </span>
        )}
      </button>
      {open && (
        <Modal
          title={wallet ? 'Connected wallet' : 'Connect wallet'}
          close={() => setOpen(false)}
          locked={!!busy}
        >
          <div className="stack">
            {wallet ? (
              <div className="wallet-card">
                <p>Varial · Stellar Testnet</p>
                <strong>{money(wallet.balance)} XLM</strong>
                <div className="between">
                  <code>{wallet.address}</code>
                  <CopyButton value={wallet.address} />
                </div>
              </div>
            ) : (
              <>
                <p>
                  Use the Varial browser extension (formerly Freighter) with a funded Testnet
                  account. You’ll approve each payout in your wallet.
                </p>
                <a
                  className="link"
                  href="https://varialwallet.com/"
                  target="_blank"
                  rel="noreferrer"
                >
                  Get Varial <ArrowUpRight />
                </a>
              </>
            )}
            {error && <p role="alert">{error}</p>}
            {busy ? (
              <div role="status" className="wallet-progress">
                <LoaderCircle className="spin" />
                {busy}
              </div>
            ) : wallet ? (
              <>
                <button className="outline" onClick={() => update('refresh')}>
                  <RefreshCw />
                  Refresh balance
                </button>
                <button className="subtle" onClick={() => update('disconnect')}>
                  <LogOut />
                  Disconnect wallet
                </button>
              </>
            ) : (
              <>
                <button className="primary" onClick={() => update('connect')}>
                  Connect with Varial
                </button>
                <button className="subtle" onClick={() => setOpen(false)}>
                  Continue with demo wallet
                </button>
              </>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
