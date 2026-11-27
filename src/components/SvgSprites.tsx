import React from 'react';

export const SvgSprites: React.FC = () => (
  <svg width="0" height="0" style={{position: 'absolute'}} aria-hidden="true">
    <defs>
      <symbol id="logo" viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" strokeWidth="2.4" />
        <path
          d="M50 18 L57 43 L82 50 L57 57 L50 82 L43 57 L18 50 L43 43 Z"
          fill="#F2A93B"
        />
        <circle cx="74" cy="26" r="4" fill="#F4C9B8" />
        <circle cx="50" cy="50" r="3.4" fill="#1C1F4D" />
      </symbol>
      <symbol id="i-home" viewBox="0 0 24 24">
        <path d="M4 11l8-7 8 7v9H4z" />
        <path d="M10 20v-5h4v5" />
      </symbol>
      <symbol id="i-plan" viewBox="0 0 24 24">
        <rect x="5" y="4" width="14" height="17" rx="2" />
        <path d="M9 4V3h6v1M9 11h6M9 15h4" />
      </symbol>
      <symbol id="i-guide" viewBox="0 0 24 24">
        <path d="M4 5h16v11H9l-5 4z" />
        <path d="M8 10h8M8 13h5" />
      </symbol>
      <symbol id="i-more" viewBox="0 0 24 24">
        <rect x="4" y="4" width="7" height="7" rx="1.500" />
        <rect x="13" y="4" width="7" height="7" rx="1.500" />
        <rect x="4" y="13" width="7" height="7" rx="1.500" />
        <rect x="13" y="13" width="7" height="7" rx="1.500" />
      </symbol>
      <symbol id="i-user" viewBox="0 0 24 24">
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c1-4 4-6 8-6s7 2 8 6" />
      </symbol>
      <symbol id="i-lock" viewBox="0 0 24 24">
        <rect x="5" y="11" width="14" height="9" rx="2" />
        <path d="M8 11V8a4 4 0 018 0v3" />
      </symbol>
      <symbol id="i-check" viewBox="0 0 24 24">
        <path d="M5 12.500l4.500 4.500L19 7.500" />
      </symbol>
      <symbol id="i-chev" viewBox="0 0 24 24">
        <path d="M9 5l7 7-7 7" />
      </symbol>
      <symbol id="i-back" viewBox="0 0 24 24">
        <path d="M15 5l-7 7 7 7" />
      </symbol>
      <symbol id="i-cal" viewBox="0 0 24 24">
        <rect x="3" y="5" width="18" height="15" rx="2" />
        <path d="M3 10h18M8 3v4M16 3v4" />
      </symbol>
      <symbol id="i-bell" viewBox="0 0 24 24">
        <path d="M6 17h12l-1.500-2v-4a4.500 4.500 0 00-9 0v4zM10 20a2 2 0 004 0" />
      </symbol>
      <symbol id="i-phone" viewBox="0 0 24 24">
        <path d="M5 4h4l2 5-2.500 1.500a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z" />
      </symbol>
      <symbol id="i-mic" viewBox="0 0 24 24">
        <rect x="9" y="3" width="6" height="11" rx="3" />
        <path d="M5 11a7 7 0 0014 0M12 18v3" />
      </symbol>
      <symbol id="i-chart" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="4" />
        <path d="M12 3v5M12 16v5M3 12h5M16 12h5" />
      </symbol>
      <symbol id="i-doc" viewBox="0 0 24 24">
        <path d="M6 3h9l4 4v14H6z" />
        <path d="M14 3v5h5M9 13h7M9 17h5" />
      </symbol>
      <symbol id="i-people" viewBox="0 0 24 24">
        <circle cx="9" cy="9" r="3.500" />
        <circle cx="17" cy="10" r="2.500" />
        <path d="M3 20c.8-3.500 3.200-5 6-5s5.200 1.500 6 5M16 15c2.500 0 4.200 1.200 5 4" />
      </symbol>
      <symbol id="i-scale" viewBox="0 0 24 24">
        <path d="M12 3v18M5 21h14M5 7h14M5 7l-3 7a3.500 3.500 0 006 0zM19 7l-3 7a3.500 3.500 0 006 0z" />
      </symbol>
      <symbol id="i-leaf" viewBox="0 0 24 24">
        <path d="M5 19c0-8 5-14 15-14 0 10-6 15-14 15zM5 19l8-8" />
      </symbol>
      <symbol id="i-briefcase" viewBox="0 0 24 24">
        <rect x="3" y="8" width="18" height="12" rx="2" />
        <path d="M9 8V5h6v3M3 13h18" />
      </symbol>
      <symbol id="i-heart" viewBox="0 0 24 24">
        <path d="M12 20s-7-4.400-7-10a4 4 0 017-2.400A4 4 0 0119 10c0 5.600-7 10-7 10z" />
      </symbol>
      <symbol id="i-coin" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="9" />
        <path d="M9 9.500c0-1.200 1.300-2 3-2s3 .8 3 2-1.300 1.700-3 2-3 .8-3 2 1.300 2 3 2 3-.8 3-2M12 6v1.500M12 16.500V18" />
      </symbol>
      <symbol id="i-fork" viewBox="0 0 24 24">
        <path d="M12 3v6M12 9L5 20M12 9l7 11" />
      </symbol>
      <symbol id="i-pause" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="9" />
        <path d="M10 9v6M14 9v6" />
      </symbol>
      <symbol id="i-house" viewBox="0 0 24 24">
        <path d="M4 11l8-7 8 7v9H4z" />
      </symbol>
      <symbol id="i-flame" viewBox="0 0 24 24">
        <path d="M12 2c1 4 5 6 5 11a5 5 0 01-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-4-1-6 1-10z" />
      </symbol>
      <symbol id="i-ask" viewBox="0 0 24 24">
        <path d="M12 3l1.800 5.200L19 10l-5.200 1.800L12 17l-1.800-5.200L5 10l5.200-1.800zM18 16l.8 2.200L21 19l-2.200.8L18 22l-.8-2.200L15 19l2.200-.8z" />
      </symbol>
      <symbol id="i-close" viewBox="0 0 24 24">
        <path d="M6 6l12 12M18 6L6 18" />
      </symbol>
      <symbol id="i-spk" viewBox="0 0 24 24">
        <path d="M4 9v6h4l5 4V5L8 9zM16 8a5 5 0 010 8" />
      </symbol>
    </defs>
  </svg>
);

export const Icon: React.FC<{name: string; className?: string}> = ({name, className = ''}) => (
  <svg className={`ic ${className}`.trim()} aria-hidden="true">
    <use href={`#i-${name}`} />
  </svg>
);

export const LogoSvg: React.FC<{className?: string}> = ({className}) => (
  <svg className={className} aria-hidden="true">
    <use href="#logo" />
  </svg>
);
