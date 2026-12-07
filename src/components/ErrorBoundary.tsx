import React from 'react';
import { RefreshCw, Home, AlertTriangle } from 'lucide-react';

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
      message: error?.message || 'حدث خطأ غير متوقع أثناء عرض الصفحة.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('App ErrorBoundary caught:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="min-h-screen bg-[#fdfbf7] text-[#301809] flex items-center justify-center p-6"
          dir="rtl"
        >
          <div className="max-w-md w-full bg-white border border-[#dbc397] rounded-3xl p-8 text-center shadow-lg space-y-5">
            <div className="w-14 h-14 rounded-2xl bg-[#fae1b7]/60 border border-[#dbc397] flex items-center justify-center mx-auto text-[#b87a29]">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-xl font-thmanyah font-bold text-[#301809]">
                عذراً، حدث خلل مؤقت في الصفحة
              </h1>
              <p className="text-xs text-[#723c11]/85 mt-2 leading-relaxed">
                يمكنك تحديث الصفحة لإعادة التحميل بأمان، أو العودة إلى الصفحة الرئيسية لمنصة تواصل صحراء.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-2 px-5 h-11 rounded-xl bg-gradient-to-l from-[#b87a29] to-[#efa83f] text-[#301809] font-thmanyah font-bold text-sm shadow-xs cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>تحديث الصفحة</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, message: '' });
                  window.location.href = '/';
                }}
                className="inline-flex items-center gap-2 px-4 h-11 rounded-xl border border-[#dbc397] text-[#723c11] hover:bg-[#fae1b7]/40 font-bold text-sm cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>الرئيسية</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
