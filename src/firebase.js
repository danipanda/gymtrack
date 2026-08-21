import { initializeApp } from 'firebase/app'
import {
  getAuth, GoogleAuthProvider, setPersistence, browserLocalPersistence
} from 'firebase/auth'
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore'
import { firebaseConfig } from './firebase-config'

/* Si las claves aún son placeholders, la app funciona en MODO DEMO:
   login automático y datos guardados solo en localStorage. Al pegar la
   configuración real de Firebase, se usa Auth + Firestore de verdad.
   El parámetro ?demo=1 fuerza el modo demo (para smoke tests). */
const forceDemo = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("demo") === "1"
export const isFirebaseConfigured = !forceDemo && !String(firebaseConfig.apiKey || "").startsWith("AQUI-")

let _app = null
let _auth = null
let _db = null
let _googleProvider = null

if (isFirebaseConfigured) {
  _app = initializeApp(firebaseConfig)
  _auth = getAuth(_app)
  _googleProvider = new GoogleAuthProvider()
  // Persistencia en localStorage: evita el fallo "Database is closing/hidden"
  // del SDK (IndexedDB se cierra cuando la pestaña queda en segundo plano).
  setPersistence(_auth, browserLocalPersistence).catch(() => {})
  _db = initializeFirestore(_app, {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
      cacheSizeBytes: 100 * 1024 * 1024,
    }),
  })
}

export const app = _app
export const auth = _auth
export const db = _db
export const googleProvider = _googleProvider