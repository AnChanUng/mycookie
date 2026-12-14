import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './styles/ds.css'
import App from './App'
import StagingBadge from './components/StagingBadge'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
    <StagingBadge />
  </StrictMode>,
)
