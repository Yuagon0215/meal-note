"use client";
export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <div className="page-wrap"><section className="error-card"><h1>読み込めませんでした</h1><p>通信状況を確認して、もう一度お試しください。</p><button className="primary" onClick={reset}>もう一度試す</button></section></div>;
}
