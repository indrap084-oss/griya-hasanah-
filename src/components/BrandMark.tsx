import { useState } from 'react';
import type { HousingSettings } from '../types';

interface BrandMarkProps {
  settings: HousingSettings | null;
  logoVersion?: number;
  lightText?: boolean;
  compact?: boolean;
}

export function BrandMark({
  settings,
  logoVersion = 0,
  lightText = false,
  compact = false,
}: BrandMarkProps) {
  const [imgError, setImgError] = useState(false);
  const showCustomLogo = Boolean(settings?.hasLogo || settings?.logo_filename) && !imgError;

  return (
    <div className="flex items-center gap-3 min-w-0">
      <div
        className={`shrink-0 flex items-center justify-center rounded-lg overflow-hidden border ${
          compact ? 'w-9 h-9' : 'w-10 h-10'
        } ${
          lightText
            ? 'bg-white/10 border-white/20'
            : 'bg-[#0F294A] border-[#0F294A]/15'
        }`}
      >
        {showCustomLogo ? (
          <img
            src={`/api/public/logo?v=${logoVersion}-${settings?.updated_at ?? ''}`}
            alt={settings?.nama_perumahan || 'Logo Perumahan'}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
            onError={() => setImgError(true)}
          />
        ) : (
          <svg
            viewBox="0 0 32 32"
            fill="none"
            className="w-6 h-6"
            aria-hidden="true"
          >
            <path
              d="M5 14.5L16 6L27 14.5V26H5V14.5Z"
              stroke="#FFFFFF"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M12.5 26V18.5H19.5V26"
              stroke="#4ADE80"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </div>
      <div className="min-w-0">
        <p
          className={`font-semibold tracking-tight truncate ${
            compact ? 'text-sm' : 'text-base'
          } ${lightText ? 'text-white' : 'text-slate-900 dark:text-slate-100'}`}
        >
          {settings?.nama_perumahan || 'Portal IPL Perumahan'}
        </p>
        {!compact && (
          <p
            className={`text-xs truncate ${
              lightText ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            Sistem Pengelolaan Iuran Lingkungan
          </p>
        )}
      </div>
    </div>
  );
}
