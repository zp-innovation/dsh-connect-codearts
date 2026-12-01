import React from 'react';
import { ICON } from '../icon.mjs';

export function PluginIcon(props: {
  size?: number;
  className?: string;
  mono?: boolean;
  style?: React.CSSProperties;
}) {
  const { size = 40, className, mono = false, style } = props;
  return (
    <img
      src={ICON}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={className}
      style={{
        borderRadius: size >= 28 ? 9 : 5,
        objectFit: 'cover',
        flexShrink: 0,
        filter: mono ? 'grayscale(1)' : undefined,
        ...style,
      }}
    />
  );
}
