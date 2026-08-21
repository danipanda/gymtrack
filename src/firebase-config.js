/* ============================================================
   CONFIGURACIÓN DE FIREBASE
   ============================================================
   1. Crea un proyecto gratis en https://console.firebase.google.com
   2. Activa: Authentication → Sign-in method → Google.
   3. Activa: Firestore Database → Crear base de datos → Modo producción.
   4. Activa: Hosting (se hace al publicar, ver README).
   5. En Project settings → Tus apps → Web (</>) → registra la app
      y copia aquí el objeto firebaseConfig.

   ⚠ Estas claves son públicas (van en el navegador). No es un secreto.
   La seguridad real la dan las reglas de Firestore (firestore.rules).
   ============================================================ */
export const firebaseConfig = {
  apiKey: "AIzaSyBqPj3Yvvwt3EJBUmE5BN6wvdfpo838M38",
  authDomain: "gymtrack-panda.firebaseapp.com",
  projectId: "gymtrack-panda",
  storageBucket: "gymtrack-panda.firebasestorage.app",
  messagingSenderId: "1093295372465",
  appId: "1:1093295372465:web:0b3859be1f994079008a90"
}
