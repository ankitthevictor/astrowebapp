import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  {children: React.ReactNode},
  ErrorBoundaryState
> {
  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.state = {hasError: false};
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return {hasError: true};
  }

  componentDidCatch(error: Error): void {
    console.error('Unhandled UI error:', error.message);
  }

  handleReload = (): void => {
    window.location.reload();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flow flow-step" style={{minHeight: '100dvh'}}>
          <div className="flow-inner" style={{maxWidth: '460px', textAlign: 'center'}}>
            <div className="card">
              <h1 className="big" style={{fontSize: '22px'}}>
                Something went wrong
              </h1>
              <p className="cs" style={{marginTop: '8px'}}>
                Your details are safe. Reload the app to continue where you left off.
              </p>
              <button
                type="button"
                className="btn"
                style={{marginTop: '18px'}}
                onClick={this.handleReload}
              >
                Reload
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
