import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from './features/auth/AuthContext'
import { SyncProvider } from './features/sync/SyncContext'
import App from './App'
import ErrorBoundary from './components/ErrorBoundary'
import './index.css'

import { version } from '../package.json';

console.log(`Ember v${version} loaded`);

import { SettingsProvider } from './hooks/SettingsContext';
import { ThemeProvider } from './hooks/ThemeContext';
import { installChunkLoadRecovery } from './utils/chunkLoadRecovery';

installChunkLoadRecovery(version);

ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
        <ErrorBoundary>
            <BrowserRouter>
                <AuthProvider>
                    <SyncProvider>
                        <ThemeProvider>
                            <SettingsProvider>
                                <App />
                            </SettingsProvider>
                        </ThemeProvider>
                    </SyncProvider>
                </AuthProvider>
            </BrowserRouter>
        </ErrorBoundary>
    </React.StrictMode>,
)
