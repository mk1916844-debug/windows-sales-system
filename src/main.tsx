import React from 'react';
import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  error: Error | null;
}

class AppErrorBoundary extends React.Component<
  {children: React.ReactNode},
  ErrorBoundaryState
> {
  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.state = {error: null};
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {error};
  }

  render() {
    if (this.state.error) {
      return (
        <div
          dir="rtl"
          style={{
            padding: '24px',
            fontFamily: 'Tahoma, Arial, sans-serif',
            maxWidth: '640px',
            margin: '40px auto',
            background: '#fff',
            color: '#1c1917',
            border: '1px solid #e7e5e4',
            borderRadius: '12px',
          }}
        >
          <h2 style={{margin: '0 0 8px', color: '#b91c1c', fontSize: '18px'}}>
            حدث خطأ أثناء تشغيل البرنامج
          </h2>
          <pre
            dir="ltr"
            style={{
              background: '#f5f5f4',
              padding: '12px',
              borderRadius: '8px',
              overflow: 'auto',
              fontSize: '12px',
              whiteSpace: 'pre-wrap',
            }}
          >
            {this.state.error.message}
            {'\n'}
            {this.state.error.stack}
          </pre>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              marginTop: '12px',
              padding: '8px 16px',
              background: '#1c1917',
              color: '#fff',
              border: 'none',
              borderRadius: '8px',
              cursor: 'pointer',
              fontWeight: 'bold',
            }}
          >
            إعادة تحميل البرنامج
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

window.addEventListener('error', (event) => {
  const root = document.getElementById('root');
  if (root && root.childElementCount === 0) {
    root.innerHTML = `<div dir="rtl" style="padding:24px;font-family:Tahoma,Arial,sans-serif;max-width:640px;margin:40px auto;background:#fff;border:1px solid #e7e5e4;border-radius:12px"><h2 style="color:#b91c1c;margin:0 0 8px">خطأ أثناء تحميل التطبيق</h2><pre dir="ltr" style="background:#f5f5f4;padding:12px;border-radius:8px;white-space:pre-wrap;font-size:12px">${String(event.message || event.error)}</pre></div>`;
  }
});

if (window.location.protocol === 'https:' || window.location.protocol === 'http:') {
  registerSW({
    immediate: true,
    onOfflineReady() {
      window.dispatchEvent(new CustomEvent('bunn-offline-ready'));
    },
  });
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
