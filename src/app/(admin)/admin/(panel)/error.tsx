'use client';

export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="adm-card" role="alert">
      <h1>Something went wrong</h1>
      <p className="adm-muted">
        {process.env.NODE_ENV === 'development' ? error.message : 'The action could not be completed. Nothing was changed on the website.'}
        {error.digest ? ` (reference ${error.digest})` : ''}
      </p>
      <button type="button" className="adm-btn" onClick={reset}>
        Try again
      </button>
    </div>
  );
}
