import React, { useState } from 'react';
import { Shield } from 'lucide-react';

interface SafeImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  fallbackLabel?: string;
  fallbackClassName?: string;
}

export function SafeImage({
  fallbackLabel,
  fallbackClassName = '',
  className = '',
  alt = '',
  onError,
  ...props
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        role="img"
        aria-label={alt || fallbackLabel || 'Image unavailable'}
        className={`flex flex-col items-center justify-center bg-[#101a2e] border border-slate-800 text-slate-400 select-none ${fallbackClassName || className}`}
      >
        <Shield className="h-5 w-5 text-cyan-400/70" />
        {fallbackLabel && (
          <span className="mt-1 text-[10px] font-medium text-center px-2 truncate max-w-full">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      {...props}
      alt={alt}
      className={className}
      referrerPolicy="no-referrer"
      onError={(e) => {
        setFailed(true);
        onError?.(e);
      }}
    />
  );
}
