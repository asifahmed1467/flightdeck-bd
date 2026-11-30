'use client';

import { Component, Fragment, type ReactNode } from 'react';

import { StatePanel } from '@/components/states/state-panel';
import { buttonClass } from '@/components/ui/button-styles';
import { useI18n } from '@/i18n/i18n-provider';

function FeatureError({ onRetry }: { onRetry: () => void }) {
  const { t } = useI18n();
  return (
    <div role="alert">
      <StatePanel tone="error" title={t.featureError.title} body={t.featureError.body}>
        <button type="button" onClick={onRetry} className={buttonClass('primary')}>
          {t.common.retry}
        </button>
      </StatePanel>
    </div>
  );
}

interface Props {
  children: ReactNode;
  /** Render nothing on failure (decoration only). */
  silent?: boolean;
}

/**
 * Keeps a crash inside one feature: the heading, navigation and other features stay usable.
 * "Try again" mounts the feature afresh.
 */
export class FeatureBoundary extends Component<Props, { crashed: boolean; attempt: number }> {
  override state = { crashed: false, attempt: 0 };

  static getDerivedStateFromError() {
    return { crashed: true };
  }

  retry = () => {
    this.setState(({ attempt }) => ({ crashed: false, attempt: attempt + 1 }));
  };

  override render() {
    if (this.state.crashed) return this.props.silent ? null : <FeatureError onRetry={this.retry} />;
    return <Fragment key={this.state.attempt}>{this.props.children}</Fragment>;
  }
}
