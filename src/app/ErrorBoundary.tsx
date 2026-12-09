import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: unknown): State {
    return { hasError: true, message: error instanceof Error ? error.message : 'Unexpected application error' };
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    void error;
    void info;
  }

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;
    return (
      <main className="recovery" role="alert">
        <h1>Something went wrong</h1>
        <p>The application stopped while rendering this view. No data was sent outside your browser.</p>
        <p className="muted">{this.state.message}</p>
        <div className="button-row">
          <button type="button" onClick={() => this.setState({ hasError: false, message: '' })}>Try again</button>
          <button type="button" onClick={() => window.location.assign('/')}>Return home</button>
        </div>
      </main>
    );
  }
}
