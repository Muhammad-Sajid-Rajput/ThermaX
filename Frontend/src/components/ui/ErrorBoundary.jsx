import React from 'react';
import { AlertCircle } from 'lucide-react';
import { Button } from './Button';
import { recoverFromChunkError } from '../../utils/chunkRecovery.js';

// App-root safety net: a render crash anywhere below shows a calm
// fallback with a reload action instead of a blank page. Error details
// go to the console only, never to the user.
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, recovering: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    // Stale chunk after a deploy: reload once for the new hashes and
    // show a calm updating note instead of the error card. The guard
    // inside recoverFromChunkError stops a reload loop; if it declines,
    // the normal fallback below shows.
    if (recoverFromChunkError(error)) {
      this.setState({ recovering: true });
      return;
    }
    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.recovering) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
          <p role="status" className="text-sm text-slate-600">
            ThermaX was updated. Reloading the page.
          </p>
        </div>
      );
    }
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
          <div
            role="alert"
            className="w-full max-w-md rounded-md border border-slate-200 bg-white p-6 text-center"
          >
            <AlertCircle
              className="mx-auto mb-4 h-10 w-10 text-red-500"
              aria-hidden="true"
            />
            <h1 className="mb-2 text-lg font-semibold text-slate-900">
              Something went wrong
            </h1>
            <p className="mb-5 text-sm text-slate-600">
              ThermaX hit an unexpected problem and could not show this page.
              Reloading usually fixes it.
            </p>
            <Button type="button" onClick={this.handleReload}>
              Reload page
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
