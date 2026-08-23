import { createContext, useContext, useEffect, useState } from 'react'
import { auth, googleProvider, isFirebaseConfigured } from '../firebase'
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!isFirebaseConfigured) {
      // MODO DEMO: usuario local automático para probar sin Firebase
      setUser({ uid: "demo-user", displayName: "Modo demo", photoURL: null })
      setLoading(false)
      return
    }
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u)
      setLoading(false)
    })
    return unsub
  }, [])

  async function login() {
    setError(null)
    try {
      await signInWithPopup(auth, googleProvider)
    } catch (e) {
      if (e.code !== "auth/popup-closed-by-user" && e.code !== "auth/cancelled-popup-request") {
        setError(e.message)
      }
    }
  }

  async function logout() {
    try {
      await signOut(auth)
    } catch {
      // Ignorar errores de red al cerrar sesión
    }
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, error, isDemo: !isFirebaseConfigured }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}