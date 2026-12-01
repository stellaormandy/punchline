/**
 * App.tsx — root shell: tab bar / segmented control + page routing.
 * Full navigation lands in task 13; for now we show the Compose page
 * behind the shell so it's visible at npm run dev.
 */

import { useState } from 'react';
import { Zap, ScanLine, BookOpen } from 'lucide-react';
import { Compose } from './pages/Compose.js';

type Tab = 'punch' | 'decode' | 'learn';

const TABS: { id: Tab; label: string; Icon: typeof Zap }[] = [
  { id: 'punch', label: 'Punch', Icon: Zap },
  { id: 'decode', label: 'Decode', Icon: ScanLine },
  { id: 'learn', label: 'Learn', Icon: BookOpen },
];

export function App() {
  const [activeTab, setActiveTab] = useState<Tab>('punch');

  return (
    <div className="app">
      {/* Main content area */}
      <main className="app__main" id="main-content">
        {activeTab === 'punch' && <Compose />}
        {activeTab === 'decode' && (
          <div className="page page--coming">
            <header className="page__header">
              <h1 className="page__title">Decode</h1>
              <p className="page__subtitle">Upload a deck image to decode it.</p>
            </header>
            <p className="coming-soon">Coming in the next task wave.</p>
          </div>
        )}
        {activeTab === 'learn' && (
          <div className="page page--coming">
            <header className="page__header">
              <h1 className="page__title">Learn</h1>
              <p className="page__subtitle">Explore the Hollerith encoding table.</p>
            </header>
            <p className="coming-soon">Coming in the next task wave.</p>
          </div>
        )}
      </main>

      {/* Bottom tab bar (mobile) */}
      <nav className="tab-bar" aria-label="Main navigation">
        {TABS.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            className={`tab-bar__item ${activeTab === id ? 'is-active' : ''}`}
            onClick={() => setActiveTab(id)}
            aria-current={activeTab === id ? 'page' : undefined}
          >
            <Icon size={22} className="tab-bar__icon" aria-hidden="true" />
            <span className="tab-bar__label">{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
