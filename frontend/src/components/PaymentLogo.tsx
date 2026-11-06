import type { ReactNode } from 'react';

// Badges for the payment methods at checkout and in the order list, drawn inline so they need no external files.
// VietQR keeps its red/blue lettering and payOS its name, so shoppers recognise the method at a glance.

function QrGlyph({ color }: { color: string }) {
  // A simplified QR code: three finder squares and a few modules.
  return (
    <g fill={color}>
      <path d="M2 2h9v9H2zM4 4v5h5V4zM5 5h3v3H5z" fillRule="evenodd" />
      <path d="M17 2h9v9h-9zM19 4v5h5V4zM20 5h3v3h-3z" fillRule="evenodd" />
      <path d="M2 17h9v9H2zM4 19v5h5v-5zM5 20h3v3H5z" fillRule="evenodd" />
      <path d="M13 2h2v4h-2zM13 8h2v2h-2zM17 13h3v2h-3zM22 13h4v2h-4zM13 13h2v4h-2zM17 17h2v3h-2zM21 17h5v2h-5zM13 20h3v2h-3zM21 21h2v5h-2zM17 23h3v3h-3zM24 22h2v4h-2zM2 13h4v2H2zM8 13h3v2H8z" />
    </g>
  );
}

const LOGOS: Record<string, { label: string; art: ReactNode }> = {
  cod: {
    label: 'Tiền mặt khi nhận hàng',
    art: (
      <svg viewBox="0 0 66 28" aria-hidden="true">
        <rect x="3" y="5" width="30" height="18" rx="3" fill="#e7f3ea" stroke="#2f7d4a" strokeWidth="1.6" />
        <circle cx="18" cy="14" r="4.2" fill="none" stroke="#2f7d4a" strokeWidth="1.6" />
        <path d="M7 9h3M26 19h3" stroke="#2f7d4a" strokeWidth="1.6" strokeLinecap="round" />
        <text x="38" y="19" fontSize="11" fontWeight="700" fill="#2f7d4a" fontFamily="Be Vietnam Pro, sans-serif">COD</text>
      </svg>
    ),
  },
  vietqr: {
    label: 'VietQR',
    art: (
      <svg viewBox="0 0 76 28" aria-hidden="true">
        <QrGlyph color="#1f3f8f" />
        <text x="31" y="19" fontSize="11.5" fontWeight="800" fontFamily="Be Vietnam Pro, sans-serif" letterSpacing="-0.2">
          <tspan fill="#d7261e">Viet</tspan><tspan fill="#1f3f8f">QR</tspan>
        </text>
      </svg>
    ),
  },
  payos: {
    label: 'payOS',
    art: (
      <svg viewBox="0 0 70 28" aria-hidden="true">
        <rect x="1" y="1" width="26" height="26" rx="6" fill="#16a36a" />
        <g transform="translate(5 5) scale(0.64)"><QrGlyph color="#ffffff" /></g>
        <text x="31" y="19" fontSize="12" fontWeight="800" fontFamily="Be Vietnam Pro, sans-serif" letterSpacing="-0.3">
          <tspan fill="#1c1b1a">pay</tspan><tspan fill="#16a36a">OS</tspan>
        </text>
      </svg>
    ),
  },
};

export function PaymentLogo({ method, small = false }: { method: string; small?: boolean }) {
  const logo = LOGOS[method] || LOGOS.cod;
  return <span className={`payment-logo${small ? ' small' : ''}`} role="img" aria-label={logo.label}>{logo.art}</span>;
}
