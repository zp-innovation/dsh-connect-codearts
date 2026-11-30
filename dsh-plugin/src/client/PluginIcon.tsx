import React from 'react';

export function PluginIcon(props: {
  size?: number;
  className?: string;
  mono?: boolean;
  style?: React.CSSProperties;
}) {
  const { size = 40, className, mono = false, style } = props;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      className={className}
      style={{
        ...(className ? { flexShrink: 0 } : { borderRadius: size >= 28 ? 9 : 5, flexShrink: 0 }),
        ...style,
      }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="codearts-bg" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={mono ? '#3f3f46' : '#c81e2b'} />
          <stop offset="100%" stopColor={mono ? '#27272a' : '#2563eb'} />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="9" fill="url(#codearts-bg)" />
      <path
        d="M15.5 14 9.5 20l6 6M24.5 14l6 6-6 6"
        stroke="#ffffff"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M21.5 12.5 18.5 27.5"
        stroke={mono ? '#d4d4d8' : '#fde047'}
        strokeWidth="2.8"
        strokeLinecap="round"
      />
    </svg>
  );
}
