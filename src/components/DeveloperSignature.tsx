import React from 'react';
import { Code } from 'lucide-react';

interface DeveloperSignatureProps {
  className?: string;
}

export const DeveloperSignature: React.FC<DeveloperSignatureProps> = ({ className = '' }) => {
  return (
    <div
      className={`no-print flex items-center justify-center py-1.5 ${className}`}
    >
      <div className="group inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-slate-200/80 dark:border-slate-800/80 bg-white/70 dark:bg-slate-900/60 backdrop-blur-xs text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 shadow-2xs hover:border-slate-300 dark:hover:border-slate-700 hover:bg-white/95 dark:hover:bg-slate-900/90 transition-all duration-200">
        <Code className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 group-hover:text-[#1B5EA8] dark:group-hover:text-sky-400 transition-colors duration-200 shrink-0" />
        
        <span className="anim-text-subtle inline-flex items-center gap-1">
          <span>تطوير بواسطه</span>
          <strong className="anim-text-shine font-bold font-display tracking-tight text-slate-800 dark:text-slate-100">
            كيرلس صفوت
          </strong>
        </span>
      </div>
    </div>
  );
};
