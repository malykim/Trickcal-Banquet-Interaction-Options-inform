import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import GachaApp from './GachaApp.jsx'

// 이스터에그: F12 콘솔을 연 사람에게만 보이는 멘트 (그림은 HTML 맨 위 주석)
console.log('%c어라, 굴을 파다 보니 여기까지 와버렸네용~.', 'color: #e0485a; font-size: 18px; font-weight: 800;')

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <GachaApp />
  </StrictMode>,
)
