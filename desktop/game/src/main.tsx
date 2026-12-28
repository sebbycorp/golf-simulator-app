import { createRoot } from 'react-dom/client'
import '@fontsource/bangers'
import '@fontsource/nunito/700.css'
import '@fontsource/nunito/800.css'
import '@fontsource/nunito/900.css'
import './styles.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(<App />)
