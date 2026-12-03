'use client';

import { Component, type ReactNode } from 'react';
import { Icon } from '../icons';
import { useOwnerT } from './i18n';

/**
 * Keeps one broken screen from taking the whole workspace down. The sidebar, top bar and theme
 * keep working; "Try again" redraws just this page (no browser refresh). The shell gives it a new
 * key on every navigation, so moving to another page always starts clean.
 */
export class OwnerBoundary extends Component<{ children: ReactNode }, { failed: boolean; attempt: number }> {
  state = { failed: false, attempt: 0 };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error('Owner page error', error);
  }

  private retry = () => this.setState((s) => ({ failed: false, attempt: s.attempt + 1 }));

  render() {
    if (this.state.failed) return <Fallback onRetry={this.retry} />;
    return <div key={this.state.attempt}>{this.props.children}</div>;
  }
}

function Fallback({ onRetry }: { onRetry: () => void }) {
  const { t } = useOwnerT();
  return (
    <div className="owner-panel rise-in mx-auto mt-6 flex max-w-lg flex-col items-center gap-3 p-8 text-center">
      <span className="owner-stat-ic tone-gold h-12 w-12">
        <Icon name="error" className="!text-[22px]" />
      </span>
      <h2 className="font-display text-[20px] font-bold text-on-surface">{t('boundary.title')}</h2>
      <p className="text-[14px] text-on-surface-variant">{t('boundary.text')}</p>
      <button type="button" onClick={onRetry} className="owner-btn-primary btn-press mt-2 inline-flex h-11 items-center gap-2 rounded-xl px-5 font-semibold">
        <Icon name="refresh" className="!text-[18px]" /> {t('common.retry')}
      </button>
    </div>
  );
}
