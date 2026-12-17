import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/anton';
import '@fontsource/archivo/400.css';
import '@fontsource/archivo/700.css';
import '@fontsource/bowlby-one';
import '@fontsource/pinyon-script';
import { App } from './ui/App';
import './ui/app.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
