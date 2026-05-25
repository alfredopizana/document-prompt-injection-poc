// Inicialización del SDK Web modular de Firebase.
// A diferencia del Admin SDK, este SDK SÍ respeta las Security Rules de Firestore.
// Por eso lo usamos en los escenarios 1, 2 y 3 del demo: cuando un usuario con un
// rol específico consulta colecciones para las que no tiene permiso, Firestore
// devuelve un resultado vacío (o un error de permisos), y eso es exactamente lo que
// queremos demostrarle a los alumnos.
import 'dotenv/config';
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: process.env.FIREBASE_API_KEY,
  authDomain: process.env.FIREBASE_AUTH_DOMAIN,
  projectId: process.env.FIREBASE_PROJECT_ID,
  appId: process.env.FIREBASE_APP_ID,
};

// Patrón singleton: evita "Firebase App named '[DEFAULT]' already exists" cuando
// el demo importa varios módulos que tocan Firebase.
export const clientApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const clientAuth = getAuth(clientApp);
export const clientDb = getFirestore(clientApp);
