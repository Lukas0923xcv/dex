import React from 'react';

/** App mark: four tiles, one still empty (the one you have not caught yet) */
export const LogoMark: React.FC<{ size?: number }> = ({ size = 28 }) => (
  <span
    className="grid place-items-center rounded-[9px] bg-accent text-on-accent flex-none"
    style={{ width: size, height: size }}
    aria-hidden="true"
  >
    <svg viewBox="0 0 24 24" width={size * 0.66} height={size * 0.66} fill="currentColor">
      <rect x="3" y="3" width="8" height="8" rx="2" />
      <rect x="13" y="3" width="8" height="8" rx="2" />
      <rect x="3" y="13" width="8" height="8" rx="2" />
      <rect x="14" y="14" width="6" height="6" rx="1.5" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  </span>
);
