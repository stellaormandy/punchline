import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/global.css';

// Placeholder root; App wiring lands in task 13.
const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <main>
        <h1>Punchline</h1>
        <p>Setup in progress — UI arrives in later tasks.</p>
      </main>
    </StrictMode>,
  );
}
