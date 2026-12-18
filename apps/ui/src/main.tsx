import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

// Fail loudly during development if index.html ever loses its mount point.
const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Tabular could not start: #root element is missing.');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
