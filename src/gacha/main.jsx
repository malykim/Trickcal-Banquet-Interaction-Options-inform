import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import GachaApp from './GachaApp.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <GachaApp />
  </StrictMode>,
)
