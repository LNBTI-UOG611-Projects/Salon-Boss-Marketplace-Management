'use client';

/**
 * Last line of defence: shown only if the whole layout fails. It replaces the root layout,
 * so it carries its own minimal page and styles.
 */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: 'system-ui, sans-serif', background: 'linear-gradient(160deg,#eef4ff,#f8faff)', color: '#0f2042' }}>
        <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
          <div style={{ maxWidth: 440, textAlign: 'center', background: '#fff', borderRadius: 20, padding: 32, boxShadow: '0 20px 50px -24px rgba(15,32,66,.35)' }}>
            <h1 style={{ fontSize: 22, margin: '0 0 8px' }}>Something went wrong</h1>
            <p style={{ margin: '0 0 4px', color: '#475569' }}>Please try again. Your cart is saved.</p>
            <p style={{ margin: '0 0 20px', color: '#475569' }}>කරුණාකර නැවත උත්සාහ කරන්න.</p>
            <button
              type="button"
              onClick={reset}
              style={{ minHeight: 44, padding: '0 22px', border: 0, borderRadius: 12, background: '#1756A9', color: '#fff', fontSize: 15, fontWeight: 600, cursor: 'pointer' }}
            >
              Try again
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
