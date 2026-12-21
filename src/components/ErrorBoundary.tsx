import { Component, type ReactNode } from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: unknown): void {
    console.error('ErrorBoundary:', error, info);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#09090B] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#111318] border border-white/10 rounded-xl p-8 text-center">
            <AlertTriangle className="w-10 h-10 text-[#EF4444] mx-auto mb-4" />
            <h2 className="font-display text-3xl font-bold uppercase text-[#F5F2EB] mb-2">Nimadir xato ketdi</h2>
            <p className="text-sm text-[#9398A6] mb-6">
              Ilovada kutilmagan xato yuz berdi. Sahifani qayta yuklang.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 w-full px-5 py-3 bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] font-bold text-sm uppercase tracking-wider rounded-lg transition-colors"
            >
              <RotateCw className="w-4 h-4" />
              Qayta yuklash
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
