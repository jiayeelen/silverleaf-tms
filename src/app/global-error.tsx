"use client";

// Last resort when the root layout itself fails: plain HTML, no app styles or components.
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  return (
    <html lang="en-GB">
      <body style={{ fontFamily: "system-ui, sans-serif", display: "grid", placeItems: "center", minHeight: "100vh", margin: 0, padding: 16 }}>
        <div role="alert" style={{ maxWidth: 420, textAlign: "center" }}>
          <h1 style={{ fontSize: 20 }}>Something went wrong</h1>
          <p style={{ color: "#555" }}>The page could not be shown. Refresh to try again.</p>
          {error.digest && <p style={{ color: "#777", fontSize: 12 }}>Reference: {error.digest}</p>}
          <button type="button" onClick={() => window.location.reload()} style={{ padding: "8px 14px", borderRadius: 8, border: "1px solid #888", cursor: "pointer" }}>
            Refresh page
          </button>
        </div>
      </body>
    </html>
  );
}
