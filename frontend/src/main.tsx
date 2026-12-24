import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { AuthProvider } from './auth/AuthProvider'
import { WorkspaceSettingsProvider } from './settings/WorkspaceSettingsContext'
import './index.css'
import App from './App.tsx'
import './styles/design-tokens.css'
import './styles/shared-ui.css'
import './styles/theme-compat.css'
import './styles/pel20-theme.css'
import { ThemeProvider } from './theme/ThemeProvider'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <AuthProvider>
        <WorkspaceSettingsProvider>
          <App />
        </WorkspaceSettingsProvider>
      </AuthProvider>
    </ThemeProvider>
  </StrictMode>,
)
