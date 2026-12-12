import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Pretendard (SIL OFL 1.1), split by unicode-range so only the glyphs in use load.
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './theme.css';
import './styles.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
