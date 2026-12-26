import { Component, ReactNode } from 'react';

/** One page that fails must not blank the whole portal: the menu stays and the page can be tried again. */
export class PageErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error('Page failed:', error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <div role="alert" style={{ padding: '48px 24px', textAlign: 'center', color: '#334155' }}>
      <h2 style={{ margin: '0 0 8px', fontSize: '1.15rem' }}>This page could not be shown</h2>
      <p style={{ margin: '0 0 20px', color: '#64748b' }}>Check your internet connection and try again. The other pages still work.</p>
      <button onClick={() => window.location.reload()}
        style={{ padding: '10px 20px', borderRadius: '10px', border: 0, background: '#4f46e5', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>Try again</button>
    </div>;
  }
}
