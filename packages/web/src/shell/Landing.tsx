import { go } from './route.ts';

export function Landing() {
  return (
    <main className="page">
      <h1>Your assistant acts. Receipts proves it.</h1>
      <button type="button" className="btn" onClick={() => go('#/app')}>
        Try the live demo
      </button>
    </main>
  );
}
