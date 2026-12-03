export default function Loading() {
  return (
    <main className="wide" aria-busy="true" aria-label="Loading">
      <div className="skeleton" style={{ width: 220, height: 30, marginBottom: 10 }} />
      <div className="skeleton" style={{ width: 360, height: 16, marginBottom: 28 }} />
      <div className="stats">
        <div className="skeleton" style={{ height: 96 }} />
        <div className="skeleton" style={{ height: 96 }} />
        <div className="skeleton" style={{ height: 96 }} />
      </div>
      <div className="skeleton" style={{ height: 64, marginBottom: 10 }} />
      <div className="skeleton" style={{ height: 64, marginBottom: 10 }} />
      <div className="skeleton" style={{ height: 64 }} />
    </main>
  );
}
