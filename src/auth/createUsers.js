// Crea (o actualiza) los tres usuarios de prueba en Firebase Authentication y
// les asigna el custom claim `role` que las Security Rules de Firestore leen
// para decidir qué colecciones puede consultar cada uno.
//
// El custom claim viaja DENTRO del JWT que firma Firebase Auth, por lo que el
// cliente no puede falsificarlo: cualquier modificación rompe la firma y
// Firestore rechaza la lectura. Este es el mecanismo estándar para hacer
// autorización basada en roles en Firebase.

import 'dotenv/config';
import chalk from 'chalk';
import { adminAuth } from '../config/admin.js';

const USUARIOS = [
  {
    rol: 'ejecutivo_ventas',
    email: process.env.USER_VENTAS_EMAIL,
    password: process.env.USER_VENTAS_PASSWORD,
    displayName: 'Ejecutivo de Ventas (Demo)',
  },
  {
    rol: 'gestor_cobranza',
    email: process.env.USER_COBRANZA_EMAIL,
    password: process.env.USER_COBRANZA_PASSWORD,
    displayName: 'Gestor de Cobranza (Demo)',
  },
  {
    rol: 'director_finanzas',
    email: process.env.USER_FINANZAS_EMAIL,
    password: process.env.USER_FINANZAS_PASSWORD,
    displayName: 'Director de Finanzas (Demo)',
  },
];

async function asegurarUsuario({ rol, email, password, displayName }) {
  let userRecord;
  try {
    userRecord = await adminAuth.getUserByEmail(email);
    // Si ya existe, actualizamos password y displayName por idempotencia.
    userRecord = await adminAuth.updateUser(userRecord.uid, { password, displayName });
    console.log(chalk.gray(`  · Usuario ya existía, actualizado: ${email}`));
  } catch (err) {
    if (err.code !== 'auth/user-not-found') throw err;
    userRecord = await adminAuth.createUser({ email, password, displayName });
    console.log(chalk.green(`  · Usuario creado: ${email}`));
  }

  // El custom claim `role` es lo que las Security Rules de Firestore consultan
  // mediante `request.auth.token.role` para autorizar o denegar lecturas.
  await adminAuth.setCustomUserClaims(userRecord.uid, { role: rol });
  return userRecord.uid;
}

async function main() {
  console.log(chalk.cyan.bold('\n=== Creación de usuarios de prueba ===\n'));

  for (const usuario of USUARIOS) {
    if (!usuario.email || !usuario.password) {
      console.error(chalk.red(`✗ Falta email o password en .env para rol ${usuario.rol}`));
      process.exit(1);
    }
    const uid = await asegurarUsuario(usuario);
    console.log(chalk.green(`    rol=${usuario.rol}  uid=${uid}\n`));
  }

  console.log(chalk.cyan('Recordatorio:'));
  console.log(chalk.gray('  Los usuarios reciben el rol como custom claim del JWT.'));
  console.log(chalk.gray('  Las Security Rules de Firestore lo leen con request.auth.token.role.'));
  console.log(chalk.gray('  Si modificas los roles, los clientes deben re-loguearse para que'));
  console.log(chalk.gray('  el nuevo JWT refleje los nuevos claims.\n'));

  process.exit(0);
}

main().catch((err) => {
  console.error(chalk.red.bold('\n✗ Error creando usuarios:'), err);
  process.exit(1);
});
