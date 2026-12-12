import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { startAdapter } from './bench';
import '@fontsource/roboto/400.css';
import '@fontsource/roboto/500.css';
import '@fontsource/noto-sans-kr/400.css';
import '@fontsource/noto-sans-kr/500.css';
import 'material-symbols/outlined.css';
import './theme.css';
import './styles.css';

startAdapter();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
