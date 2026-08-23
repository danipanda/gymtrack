/* ============================================================
   CONFIGURACIÓN DE FIREBASE
   ============================================================
   1. Crea un proyecto gratis en https://console.firebase.google.com
   2. Activa: Authentication → Sign-in method → Google.
   3. Activa: Firestore Database → Crear base de datos → Modo producción.
   4. Activa: Hosting (se hace al publicar, ver README).
   5. En Project settings → Tus apps → Web (</>) → registra la app
      y crea un archivo `.env` en la raíz del proyecto con tus claves.

   ⚠ Las claves van en `.env` (no se sube a git). La seguridad real
   la dan las reglas de Firestore (firestore.rules).
   ============================================================ */
export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || ""
}
