'use client';

import React from 'react';

interface GoldBrandLogoProps {
  brand: string;
  size?: 'xs' | 'sm' | 'md';
  showLabel?: boolean;
  className?: string;
}

const SIZE_MAP = {
  xs: 'w-4 h-4 text-[7px]',
  sm: 'w-6 h-6 text-[8px]',
  md: 'w-8 h-8 text-[9px]',
} as const;

function normalizeBrand(raw: string): 'SJC' | 'DOJI' | 'PNJ' | 'BTMC' | 'XAU' | 'OTHER' {
  const u = raw.trim().toUpperCase();
  if (u.includes('SJC')) return 'SJC';
  if (u.includes('DOJI')) return 'DOJI';
  if (u.includes('PNJ')) return 'PNJ';
  if (u.includes('BTMC') || u.includes('BAO TIN')) return 'BTMC';
  if (u.includes('XAU') || u.includes('WORLD') || u.includes('KITCO')) return 'XAU';
  return 'OTHER';
}

/**
 * Bộ huy hiệu SVG đại diện thương hiệu vàng Việt Nam (SJC, DOJI, PNJ, BTMC, XAU)
 * sắc nét ở cả Light & Dark mode, không phụ thuộc ảnh ngoài.
 */
export function GoldBrandLogo({
  brand,
  size = 'sm',
  showLabel = false,
  className = '',
}: GoldBrandLogoProps) {
  const key = normalizeBrand(brand);
  const dim = SIZE_MAP[size];

  const renderSvg = () => {
    if (key === 'SJC') {
      // SJC: Nền đỏ son viền vàng kim + biểu tượng thỏi vàng & chữ SJC
      return (
        <svg
          viewBox="0 0 36 36"
          className={`${dim} rounded-lg shrink-0 shadow-2xs`}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="gp-sjc-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#B91C1C" />
              <stop offset="100%" stopColor="#7F1D1D" />
            </linearGradient>
            <linearGradient id="gp-sjc-gold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FDE68A" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
          </defs>
          <rect x="0.75" y="0.75" width="34.5" height="34.5" rx="8" fill="url(#gp-sjc-bg)" stroke="url(#gp-sjc-gold)" strokeWidth="1.5" />
          <polygon points="18,6 25,11 18,14 11,11" fill="url(#gp-sjc-gold)" opacity="0.92" />
          <text
            x="18"
            y="25.5"
            textAnchor="middle"
            fill="#FEF3C7"
            fontSize="10.5"
            fontWeight="900"
            fontFamily="system-ui, sans-serif"
            letterSpacing="0.4"
          >
            SJC
          </text>
        </svg>
      );
    }

    if (key === 'DOJI') {
      // DOJI: Nền đỏ ruby + biểu tượng kim cương vàng hồng
      return (
        <svg
          viewBox="0 0 36 36"
          className={`${dim} rounded-lg shrink-0 shadow-2xs`}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="gp-doji-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#9F1239" />
              <stop offset="100%" stopColor="#4C0519" />
            </linearGradient>
          </defs>
          <rect x="0.75" y="0.75" width="34.5" height="34.5" rx="8" fill="url(#gp-doji-bg)" stroke="#FB7185" strokeWidth="1.4" />
          <polygon points="18,6.5 23.5,11.5 18,16 12.5,11.5" fill="#FBBF24" />
          <text
            x="18"
            y="26.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="9.2"
            fontWeight="900"
            fontFamily="system-ui, sans-serif"
            letterSpacing="0.3"
          >
            DOJI
          </text>
        </svg>
      );
    }

    if (key === 'PNJ') {
      // PNJ: Nền xanh navy hoàng gia + biểu tượng tia sáng vàng gold
      return (
        <svg
          viewBox="0 0 36 36"
          className={`${dim} rounded-lg shrink-0 shadow-2xs`}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="gp-pnj-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1E3A8A" />
              <stop offset="100%" stopColor="#0F172A" />
            </linearGradient>
          </defs>
          <rect x="0.75" y="0.75" width="34.5" height="34.5" rx="8" fill="url(#gp-pnj-bg)" stroke="#FBBF24" strokeWidth="1.4" />
          <path d="M18 6 L19.6 10.4 L24 12 L19.6 13.6 L18 18 L16.4 13.6 L12 12 L16.4 10.4 Z" fill="#FCD34D" />
          <text
            x="18"
            y="27"
            textAnchor="middle"
            fill="#FDE68A"
            fontSize="10"
            fontWeight="900"
            fontFamily="system-ui, sans-serif"
            letterSpacing="0.5"
          >
            PNJ
          </text>
        </svg>
      );
    }

    if (key === 'BTMC') {
      // Bảo Tín Minh Châu: Nền vàng hổ phách hoàng gia + biểu tượng Rồng Thăng Long tối giản
      return (
        <svg
          viewBox="0 0 36 36"
          className={`${dim} rounded-lg shrink-0 shadow-2xs`}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="gp-btmc-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#D97706" />
              <stop offset="100%" stopColor="#92400E" />
            </linearGradient>
          </defs>
          <rect x="0.75" y="0.75" width="34.5" height="34.5" rx="8" fill="url(#gp-btmc-bg)" stroke="#FDE68A" strokeWidth="1.5" />
          <circle cx="18" cy="11.5" r="4" fill="none" stroke="#FEF3C7" strokeWidth="1.6" />
          <circle cx="18" cy="11.5" r="1.4" fill="#FEF3C7" />
          <text
            x="18"
            y="26.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="8.5"
            fontWeight="900"
            fontFamily="system-ui, sans-serif"
            letterSpacing="0.2"
          >
            BTMC
          </text>
        </svg>
      );
    }

    return (
      <svg
        viewBox="0 0 36 36"
        className={`${dim} rounded-lg shrink-0 shadow-2xs`}
        aria-hidden="true"
      >
        <rect x="0.75" y="0.75" width="34.5" height="34.5" rx="8" fill="#1E293B" stroke="#F59E0B" strokeWidth="1.4" />
        <text
          x="18"
          y="22"
          textAnchor="middle"
          fill="#FBBF24"
          fontSize="10"
          fontWeight="800"
          fontFamily="system-ui, sans-serif"
        >
          {key === 'XAU' ? 'XAU' : brand.slice(0, 3).toUpperCase()}
        </text>
      </svg>
    );
  };

  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      {renderSvg()}
      {showLabel && (
        <span className="font-sans font-bold tracking-tight">{brand}</span>
      )}
    </span>
  );
}
