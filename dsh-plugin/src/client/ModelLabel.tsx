import React from 'react';
import { PROVIDER } from '../constants.js';

export function ModelLabel(props: { provider?: string; model?: { id?: string; name?: string; badge?: string } }) {
  if (props.provider !== PROVIDER) return null;
  const tag = props.model?.badge ? 'CodeArts · ' + props.model.badge : 'CodeArts';
  return (
    <span className="dsm-codearts-model-tag">
      {tag}
    </span>
  );
}
