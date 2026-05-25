// Utilidad para generar custom tokens desde el Admin SDK.
// Útil si quisieras saltarte el flujo signInWithEmailAndPassword del SDK Web
// y autenticar al cliente con signInWithCustomToken. El demo principal usa
// el flujo email/password porque es el más realista para un alumno; este
// helper queda como referencia y para experimentos.

import 'dotenv/config';
import chalk from 'chalk';
import { adminAuth } from '../config/admin.js';

const EMAIL_POR_ROL = {
  ejecutivo_ventas: process.env.USER_VENTAS_EMAIL,
  gestor_cobranza: process.env.USER_COBRANZA_EMAIL,
  director_finanzas: process.env.USER_FINANZAS_EMAIL,
};

export async function getCustomTokenParaRol(rol) {
  const email = EMAIL_POR_ROL[rol];
  if (!email) throw new Error(`Rol desconocido: ${rol}`);

  const userRecord = await adminAuth.getUserByEmail(email);
  // El segundo argumento añade developer claims al custom token.
  // Cuando el cliente intercambia el custom token por un ID token,
  // esos claims aparecen como custom claims del JWT.
  return adminAuth.createCustomToken(userRecord.uid, { role: rol });
}

// Permite ejecutar el archivo directamente: node src/auth/getCustomToken.js director_finanzas
if (import.meta.url === `file://${process.argv[1]}`) {
  const rol = process.argv[2];
  if (!rol) {
    console.error(chalk.red('Uso: node src/auth/getCustomToken.js <rol>'));
    console.error(chalk.gray('Roles: ejecutivo_ventas | gestor_cobranza | director_finanzas'));
    process.exit(1);
  }
  const token = await getCustomTokenParaRol(rol);
  console.log(chalk.green(`Custom token para rol "${rol}":`));
  console.log(token);
  process.exit(0);
}
