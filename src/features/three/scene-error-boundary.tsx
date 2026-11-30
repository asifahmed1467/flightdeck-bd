'use client';

import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  /** Rendered instead of the scene after a crash. */
  fallback: ReactNode;
  /** Called once when the scene crashes (e.g. switch the quality tier to fallback). */
  onError?: (error: unknown) => void;
  children: ReactNode;
}

interface State {
  crashed: boolean;
}

/**
 * Contains any 3D failure (shader compile, WebGL creation, a bug in a scene
 * component) so the surrounding page and its forms keep working.
 */
export class SceneErrorBoundary extends Component<Props, State> {
  override state: State = { crashed: false };

  static getDerivedStateFromError(): State {
    return { crashed: true };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn('3D scene crashed; showing the 2.5D fallback.', error, info.componentStack);
    }
    this.props.onError?.(error);
  }

  override render() {
    return this.state.crashed ? this.props.fallback : this.props.children;
  }
}
