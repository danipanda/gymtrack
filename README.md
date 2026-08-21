# GymTrack — Webapp React + Firebase

Migración a **React** de la app GymTrack (antes en JavaScript puro con `localStorage`),
ahora con **Cloud Firestore** como base de datos en la nube, **login con Google**
y publicada en **Firebase Hosting**. Todo funciona dentro del **plan gratuito (Spark)** de Firebase.

## Estructura

```
gymtrack/
├─ src/
│  ├─ firebase.js          # Inicialización de Firebase (auth + firestore)
│  ├─ firebase-config.js   # ⚠ TU CLAVE: pega aquí la config de tu proyecto
│  ├─ context/             # AuthContext (login Google) y DataContext (datos en Firestore)
│  ├─ lib/                 # util.js, model.js (migración de datos), store.js (récords/MEV), db.js (Firestore), csv.js
│  ├─ components/          # Modal, Nav, Srow (series con swipe), gráficas SVG, detalle
│  └─ views/               # Calendario, Entrenamiento, Rutinas, Historial, Progreso, Login, Import
├─ firebase.json           # Config de Hosting + Firestore para publicar
├─ firestore.rules         # Reglas de seguridad (cada usuario solo sus datos)
└─ .firebaserc             # ID de tu proyecto Firebase
```

## 1. Crear el proyecto en Firebase (gratis)

1. Ve a <https://console.firebase.google.com> y crea un proyecto nuevo.
2. **Authentication → Sign-in method → Google** → actívalo.
3. **Firestore Database → Crear base de datos** → elige una región cercana → *Modo producción*.
4. **Project settings → Tus apps → Web (`</>`)** → registra la app (apunta "GymTrack").

## 2. Configurar la app

Copia el objeto `firebaseConfig` que Firebase te muestra y pégalo en
`src/firebase-config.js`:

```js
export const firebaseConfig = {
  apiKey: "...",
  authDomain: "tu-proyecto.firebaseapp.com",
  projectId: "tu-proyecto",
  storageBucket: "tu-proyecto.appspot.com",
  messagingSenderId: "...",
  appId: "..."
}
```

> Las claves web son públicas (van en el navegador); la seguridad real la dan
> las reglas de `firestore.rules`.

## 3. Probar en local

```bash
npm install
npm run dev
```

Abre la URL que muestra Vite (normalmente `http://localhost:5173`), inicia sesión
con Google y usa la app.

### Migrar tus datos antiguos

Si este navegador tiene los datos de la app anterior (clave `gymtrack_data_v1`
del `localStorage`), al iniciar sesión la app te preguntará si quieres **importarlos**.
Acepta y se subirán a tu cuenta. También puedes exportar/importar un respaldo
JSON desde **Historial → Respaldo de datos**.

## 4. Publicar en Firebase Hosting (gratis)

Instala el CLI de Firebase (una sola vez):

```bash
npm install -g firebase-tools
```

Conecta el proyecto y publica:

```bash
firebase login
firebase use --add        # escribe tu Project ID (el mismo de firebase-config)
npm run build
firebase deploy
```

Firebase te devuelve una URL como `https://tu-proyecto.web.app` (HTTPS).
Puedes activar un **dominio propio gratis** en *Hosting → Añadir dominio*.

> El despliegue compila con `npm run build` (genera la carpeta `dist`) y sube esa
> carpeta a Hosting. El `firebase.json` ya está preparado.

## Reglas de seguridad

Las reglas de `firestore.rules` ya están escritas: cada usuario autenticado solo
puede leer/escribir sus propios datos bajo `users/{uid}/...`. Se suben
automáticamente con `firebase deploy`.

## Límites del plan gratuito (Spark)

- **Firestore:** 1 GiB de almacenamiento, 50 000 lecturas / 20 000 escrituras al día.
- **Auth:** sign-in con Google ilimitado (gratuito).
- **Hosting:** 10 GB de almacenamiento, 360 MB de transferencia al día.

Suficiente con creces para un uso personal (guardar entrenamientos, fotos y estadísticas).

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo con recarga en caliente |
| `npm run build` | Compila la app para producción en `dist/` |
| `npm run preview` | Sirve localmente el build de producción |
