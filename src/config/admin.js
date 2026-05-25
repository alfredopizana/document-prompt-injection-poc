// Inicialización del Firebase Admin SDK.
// El Admin SDK opera con privilegios de servidor: BYPASEA las Security Rules.
// Por eso lo usamos únicamente para tareas administrativas (seed, crear usuarios,
// asignar custom claims) y para simular el "antipatrón inseguro" del Escenario 0.
import 'dotenv/config';
import admin from 'firebase-admin';

// La FIREBASE_PRIVATE_KEY se guarda en .env como una sola línea con \n literales.
// Aquí restauramos los saltos de línea reales que el SDK necesita para parsear
// correctamente la clave PEM. Este es un escollo clásico al usar Firebase Admin.
const privateKey = (process.env.FIREBASE_PRIVATE_KEY ?? '').replace(/\\n/g, '\n');

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey,
    }),
  });
}

export const adminApp = admin.app();
export const adminAuth = admin.auth();
export const adminDb = admin.firestore();
export default admin;
