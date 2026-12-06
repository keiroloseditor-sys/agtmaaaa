import React from 'react';

interface BrandMarkProps {
  className?: string;
}

export const BrandMark: React.FC<BrandMarkProps> = ({ className = 'w-9 h-9' }) => {
  return (
    <div
      className={`${className} rounded-full bg-white/10 border border-white/25 flex items-center justify-center shrink-0 shadow-xs`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 32 32"
        fill="none"
        className="w-5 h-5 text-white"
      >
        <path
          d="M7 26V14.5C7 9.52944 11.0294 5.5 16 5.5C20.9706 5.5 25 9.52944 25 14.5V26"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
        <path
          d="M16 10V22M11.5 14.5H20.5"
          stroke="#FCD34D"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
};
