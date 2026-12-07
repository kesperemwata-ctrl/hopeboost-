import React from 'react';
import { SocialPlatformId } from '../types/hopeBoost';

interface LogoProps {
  className?: string;
  showWordmark?: boolean;
}

export const HopeBoostLogo: React.FC<LogoProps> = ({
  className = '',
  showWordmark = true,
}) => {
  return (
    <span className={`inline-flex items-center gap-3 select-none ${className}`}>
      <svg
        width="36"
        height="36"
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="hb-prism-grad" x1="4" y1="36" x2="36" y2="4" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#7C3AED" />
            <stop offset="55%" stopColor="#3B82F6" />
            <stop offset="100%" stopColor="#22D3EE" />
          </linearGradient>
          <linearGradient id="hb-beam-grad" x1="12" y1="28" x2="31" y2="9" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#A78BFA" />
            <stop offset="100%" stopColor="#67E8F9" />
          </linearGradient>
        </defs>
        <rect
          x="1.5"
          y="1.5"
          width="37"
          height="37"
          rx="10"
          fill="#091026"
          stroke="url(#hb-prism-grad)"
          strokeWidth="1.5"
        />
        <path
          d="M12 29V11H16.2V18.2H23.8V13.4L28 10.5V29H23.8V22.2H16.2V29H12Z"
          fill="white"
        />
        <path
          d="M21 15.5L29.5 8.5M29.5 8.5H24.2M29.5 8.5V13.6"
          stroke="url(#hb-beam-grad)"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {showWordmark && (
        <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          HOPE <span className="bg-gradient-to-r from-violet-400 to-cyan-300 bg-clip-text text-transparent">BOOST</span>
        </span>
      )}
    </span>
  );
};

export const SocialNetworkIcon: React.FC<{
  platform: SocialPlatformId;
  className?: string;
}> = ({ platform, className = 'w-5 h-5' }) => {
  switch (platform) {
    case 'instagram':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="12" cy="12" r="4.2" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="17.2" cy="6.8" r="1.2" fill="currentColor" />
        </svg>
      );
    case 'tiktok':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M14.5 3.5V15.2C14.5 17.5 12.6 19.4 10.3 19.4C8 19.4 6.1 17.5 6.1 15.2C6.1 12.9 8 11 10.3 11C10.9 11 11.4 11.1 11.9 11.3"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M14.5 3.5C15.2 6.2 17.2 8.1 19.8 8.5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'facebook':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M14.5 20.5V13H17.2L17.7 9.8H14.5V7.9C14.5 6.9 14.9 6.2 16.3 6.2H17.8V3.4C17.2 3.3 16.3 3.2 15.3 3.2C12.7 3.2 11 4.8 11 7.6V9.8H8.2V13H11V20.5H14.5Z"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'youtube':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="2.5" y="5.2" width="19" height="13.6" rx="4" stroke="currentColor" strokeWidth="1.8" />
          <path d="M10.2 9.2L15.6 12L10.2 14.8V9.2Z" fill="currentColor" />
        </svg>
      );
    case 'telegram':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M20.5 4.5L3.5 11.2L9.4 13.5L17.2 7.8L11.7 14.6L16.8 18.8L20.5 4.5Z"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
};
