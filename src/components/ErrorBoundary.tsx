import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || '예기치 않은 오류가 발생했습니다.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0E1015] text-[#F4F4F0] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#171A21] border border-white/15 rounded-xl p-6 text-center space-y-4">
            <h2 className="text-lg font-bold">화면을 불러오는 중 문제가 발생했습니다</h2>
            <p className="text-xs text-zinc-400 break-words font-mono-num">{this.state.message}</p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="px-4 py-2 text-xs font-semibold bg-[#E53935] hover:bg-[#D32F2F] text-white rounded-lg cursor-pointer"
            >
              다시 시도
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
