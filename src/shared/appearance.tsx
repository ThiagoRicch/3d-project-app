import { Moon, Sun } from 'lucide-react'
import { useState, useSyncExternalStore } from 'react'

function preference(key: string, fallback: boolean) {
  try {
    const saved = localStorage.getItem('aurora.' + key)
    if (saved !== null) return saved === 'true'
  } catch {
    /* O navegador pode bloquear armazenamento local. */
  }
  return fallback
}

function remember(key: string, value: boolean) {
  try {
    localStorage.setItem('aurora.' + key, String(value))
  } catch {
    /* Mantém a seleção nesta sessão. */
  }
}

const smallScreen = matchMedia('(max-width: 940px)')
function onResize(update: () => void) {
  smallScreen.addEventListener('change', update)
  return () => smallScreen.removeEventListener('change', update)
}

export function usePanel(id: string) {
  const mobile = useSyncExternalStore(onResize, () => smallScreen.matches)
  const [desktopOpen, setDesktop] = useState(() => preference(id, true))
  const [mobileOpen, setMobile] = useState(() => preference(id + '-mobile', false))
  const open = mobile ? mobileOpen : desktopOpen
  function toggle() {
    remember(mobile ? id + '-mobile' : id, !open)
    if (mobile) setMobile(!open)
    else setDesktop(!open)
  }
  return { open, toggle, mobile }
}

document.documentElement.dataset.theme = preference('dark', matchMedia('(prefers-color-scheme: dark)').matches)
  ? 'dark'
  : 'light'

export function ThemeButton({ withLabel = false }: { withLabel?: boolean } = {}) {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark')
  const label = dark ? 'Usar tema claro' : 'Usar tema escuro'
  function toggle() {
    document.documentElement.dataset.theme = dark ? 'light' : 'dark'
    remember('dark', !dark)
    setDark(!dark)
  }
  return (
    <button type="button" className="icon-btn theme-button" onClick={toggle} title={label} aria-label={label}>
      {dark ? <Sun size={18} /> : <Moon size={18} />}
      {withLabel && <span className="nav-label">{dark ? 'Tema claro' : 'Tema escuro'}</span>}
    </button>
  )
}
