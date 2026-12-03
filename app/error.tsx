'use client';

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <main>
      <h1>Something went wrong</h1>
      <p className="sub">Please try again. If it keeps happening, contact support.</p>
      <button onClick={() => reset()}>Try again</button>
    </main>
  );
}
