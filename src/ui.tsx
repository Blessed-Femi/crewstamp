import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { formatXlm } from './payroll.ts';

export function money(value: bigint) {
  const [whole, frac = ''] = formatXlm(value).split('.');
  return BigInt(whole).toLocaleString('en-US') + '.' + frac.padEnd(2, '0');
}
export function short(value: string) {
  return value.length > 18 ? value.slice(0, 8) + '…' + value.slice(-6) : value;
}

export function Modal({
  title,
  children,
  close,
  locked = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  locked?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        if (!locked) close();
      }}
    >
      <div className="between">
        <h2>{title}</h2>
        <button className="icon" disabled={locked} onClick={close} aria-label="Close">
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function CopyButton({ value, label }: { value: string; label?: string }) {
  const [state, set] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      set('Copied');
    } catch {
      set('Copy unavailable');
    }
    setTimeout(() => set(''), 2200);
  }
  return (
    <button
      className={label ? 'outline' : 'icon'}
      title={state || 'Copy'}
      aria-label={state || label || 'Copy ' + value}
      onClick={copy}
    >
      {state === 'Copied' ? <Check /> : <Copy />}
      {state || label}
    </button>
  );
}

export function Banner({ total }: { total: bigint }) {
  const value = money(total);
  return (
    <div className="banner">
      <svg viewBox="0 0 400 156" preserveAspectRatio="none" className="lines" aria-hidden="true">
        {Array.from({ length: 36 }, (_, i) => (
          <path
            key={i}
            d={`M-30 ${107 + 3 * i} C 175 ${220 - i * 3.1}, 190 ${100 + i * 5}, 425 ${-45 + i * 4.4}`}
            stroke="white"
            strokeWidth=".7"
            opacity={0.11 + i * 0.004}
            fill="none"
          />
        ))}
      </svg>
      <svg viewBox="0 0 140 140" className="coin" aria-hidden="true">
        <defs>
          <linearGradient id="edge" x2=".2" y2="1">
            <stop stopColor="#dbd2ff" />
            <stop offset=".42" stopColor="#957af2" />
            <stop offset=".68" stopColor="#5035b4" />
            <stop offset=".82" stopColor="#b5a1ff" />
            <stop offset="1" stopColor="#7153cc" />
          </linearGradient>
          <linearGradient id="face" x2=".9" y2="1">
            <stop stopColor="#ffffff" />
            <stop offset=".44" stopColor="#e8e4ff" />
            <stop offset=".8" stopColor="#b9a6fd" />
            <stop offset="1" stopColor="#efeaff" />
          </linearGradient>
        </defs>
        <g transform="rotate(24 70 70)">
          <ellipse cx="76" cy="71" rx="43" ry="53" fill="url(#edge)" />
          <ellipse
            cx="68"
            cy="71"
            rx="43"
            ry="53"
            fill="url(#face)"
            stroke="#fff"
            strokeWidth="1.3"
          />
          <ellipse cx="68" cy="71" rx="38" ry="47" fill="url(#face)" stroke="#a999e9" />
          <g
            transform="translate(68 71) scale(.81 1) rotate(-23)"
            stroke="#6848dc"
            strokeWidth="5"
            fill="none"
          >
            <path d="M-23 6A24 24 0 0 1 20 -13M23 -6A24 24 0 0 1-20 13M-31 10L31-21M-31 21L31-10" />
          </g>
        </g>
        <path
          fill="white"
          d="M25 10q1 9 9 10-8 1-9 10-1-9-9-10 8-1 9-10M116 93q1 12 11 13-10 1-11 13-1-12-11-13 10-1 11-13"
        />
      </svg>
      <span>Total payout</span>
      <div
        className="sum"
        style={{ fontSize: value.length > 10 ? '21px' : value.length > 7 ? '29px' : undefined }}
      >
        {value} <small>XLM</small>
      </div>
    </div>
  );
}
