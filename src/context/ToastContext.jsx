import { createContext, useCallback, useContext, useState } from 'react'

const ToastContext = createContext(null)

let seed = 0

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const toast = useCallback((msg, isStar = false, duration = 4200) => {
    const id = ++seed
    setToasts(t => [...t, { id, msg, isStar }])
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), duration)
  }, [])

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div id="toast-root">
        {toasts.map(t => (
          <div key={t.id} className={"toast" + (t.isStar ? " star-toast" : "")}>
            {t.isStar ? "⭐ " : ""}{t.msg}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  return useContext(ToastContext)
}