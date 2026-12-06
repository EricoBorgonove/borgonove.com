import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Inter served from the site itself (no request to Google Fonts).
import '@fontsource/inter/400.css'
import '@fontsource/inter/600.css'
import '@fontsource/inter/800.css'
import '@fontsource/inter/900.css'
import './index.css'
import App from './App.jsx'
import './i18n'
import { AdminAuthProvider } from './context/AdminAuthProvider.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AdminAuthProvider>
      <App />
    </AdminAuthProvider>
  </StrictMode>,
)
