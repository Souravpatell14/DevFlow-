import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertOctagon, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected UI error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Unhandled React boundary error:', error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#090B10] p-6 text-[#F4F5F7]">
        <div className="w-full max-w-md space-y-4 rounded-xl border border-[#EF4444]/35 bg-[#11141C] p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#EF4444]/35 bg-[#EF4444]/10 text-[#EF4444]">
            <AlertOctagon className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h1 className="text-lg font-semibold text-[#F4F5F7]">Unexpected Application Error</h1>
            <p className="text-xs text-[#A1A7B5]">{this.state.message}</p>
          </div>
          <Button
            onClick={() => {
              this.setState({ hasError: false, message: '' });
              window.location.assign('/dashboard');
            }}
          >
            <RotateCcw className="h-4 w-4" />
            <span>Reload Workspace</span>
          </Button>
        </div>
      </div>
    );
  }
}
