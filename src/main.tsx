import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from '@/app/App';
import { ErrorBoundary } from '@/app/ErrorBoundary';
import { WorkspaceProvider } from '@/app/WorkspaceProvider';
import { initializeDatabase } from '@/storage/db';
import '@/styles/global.css';
import '@/styles/layout.css';
import '@/styles/components.css';

async function main(): Promise<void> {
  const rootElement = document.getElementById('root');
  if (!rootElement) throw new Error('Application root is missing');
  try {
    await initializeDatabase();
  } catch (error) {
    rootElement.textContent = error instanceof Error ? error.message : 'Unable to initialise local storage';
    return;
  }
  createRoot(rootElement).render(
    <StrictMode>
      <ErrorBoundary>
        <BrowserRouter>
          <WorkspaceProvider>
            <App />
          </WorkspaceProvider>
        </BrowserRouter>
      </ErrorBoundary>
    </StrictMode>,
  );
}

void main();
