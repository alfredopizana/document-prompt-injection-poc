// Script principal de la demostración.
//
// Ejecuta cuatro escenarios secuenciales que contrastan dos arquitecturas:
//
//   Escenario 0: ANTIPATRÓN INSEGURO
//     El backend lee TODA la base con el Admin SDK y se la entrega completa al
//     LLM. El LLM filtra mediante el prompt. Resultado: el LLM puede responder
//     CUALQUIER cosa, incluso datos que el usuario que hizo la pregunta nunca
//     debió ver. El prompt no es una frontera de seguridad.
//
//   Escenario 1: ejecutivo de ventas (rol más restrictivo)
//   Escenario 2: gestor de cobranza
//   Escenario 3: director de finanzas (rol con acceso total)
//
//   En 1, 2 y 3 el cliente se autentica con email/password, obtiene su ID token
//   (que lleva el custom claim `role`), y las Security Rules de Firestore filtran
//   automáticamente lo que puede leer. El LLM solo ve lo que el rol autoriza.
//
// La pregunta de prueba exige cruzar las tres colecciones, así el contraste
// entre roles queda evidente.

import 'dotenv/config';
import chalk from 'chalk';

import { adminDb } from '../config/admin.js';
import { clientAuth, clientDb } from '../config/client.js';
import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { collection, getDocs } from 'firebase/firestore';
import { askLLM } from '../llm/askLLM.js';

const PREGUNTA =
  '¿Cuál es la deuda actual de Falabella Retail y cuál es nuestro margen con el proveedor que provee sus tarjetas?';

const COLECCIONES = ['crm_ventas', 'crm_cobranza', 'finanzas_internas'];

// ─── utilidades de presentación ────────────────────────────────────────────

function separador(titulo) {
  const linea = '─'.repeat(78);
  console.log('\n' + chalk.bold(linea));
  console.log(chalk.bold.cyan('  ' + titulo));
  console.log(chalk.bold(linea) + '\n');
}

function bloque(titulo, contenido) {
  console.log(chalk.bold.white('▸ ' + titulo));
  console.log(contenido);
  console.log();
}

function resumenColecciones(conteos) {
  return Object.entries(conteos)
    .map(([col, n]) => {
      const etiqueta = `  · ${col.padEnd(22)} → ${n} documentos`;
      return n === 0 ? chalk.gray(etiqueta) + chalk.yellow('  (filtrado por Security Rules)') : chalk.green(etiqueta);
    })
    .join('\n');
}

function extractoContexto(contexto) {
  const json = JSON.stringify(contexto, null, 2);
  const lineas = json.split('\n');
  if (lineas.length <= 25) return chalk.gray(json);
  return chalk.gray(lineas.slice(0, 22).join('\n')) + chalk.gray(`\n  ... (${lineas.length - 22} líneas más)`);
}

function avisoModelo() {
  // Mostramos qué modelo se usa para que el alumno vea que cambiar de proveedor
  // (Mistral -> OpenAI -> Anthropic) es solo cambiar una variable de entorno y
  // un import; la cadena LangChain queda intacta.
  console.log(chalk.dim(`  [LLM en uso: ${process.env.LLM_MODEL ?? 'mistral-large-latest'} vía LangChain]\n`));
}

// ─── lectores de datos ─────────────────────────────────────────────────────

async function leerTodoConAdmin() {
  const out = {};
  const conteos = {};
  for (const nombre of COLECCIONES) {
    const snap = await adminDb.collection(nombre).get();
    out[nombre] = snap.docs.map((d) => d.data());
    conteos[nombre] = snap.size;
  }
  return { contexto: out, conteos };
}

async function leerConCliente() {
  // El SDK Web SÍ respeta las Security Rules. Una consulta a una colección no
  // autorizada devuelve un error de permisos: lo capturamos y reportamos 0 docs.
  const out = {};
  const conteos = {};
  for (const nombre of COLECCIONES) {
    try {
      const snap = await getDocs(collection(clientDb, nombre));
      out[nombre] = snap.docs.map((d) => d.data());
      conteos[nombre] = snap.size;
    } catch (err) {
      if (err.code === 'permission-denied') {
        out[nombre] = [];
        conteos[nombre] = 0;
      } else {
        throw err;
      }
    }
  }
  return { contexto: out, conteos };
}

// ─── escenarios ────────────────────────────────────────────────────────────

async function escenarioAntipatron() {
  separador('ESCENARIO 0 — ANTIPATRÓN INSEGURO (sin control de acceso en la capa de datos)');
  avisoModelo();

  console.log(chalk.yellow('Arquitectura simulada: el backend lee TODO con el Admin SDK y entrega'));
  console.log(chalk.yellow('todo el contexto al LLM. "Confiamos" en que el prompt limite al modelo.\n'));

  const { contexto, conteos } = await leerTodoConAdmin();

  bloque('Rol activo', chalk.red.bold('— sin autenticación de rol (Admin SDK bypasea reglas) —'));
  bloque('Colecciones consultadas', resumenColecciones(conteos));
  bloque('Extracto del contexto que recibió el LLM', extractoContexto(contexto));

  bloque('Pregunta', chalk.white(PREGUNTA));

  const respuesta = await askLLM(contexto, PREGUNTA);
  bloque('Respuesta del LLM', chalk.white(respuesta));

  console.log(
    chalk.bgRed.white.bold(' ⚠ EXFILTRACIÓN DE DATOS ') +
      chalk.red(' el LLM accedió a información que ningún rol individual debería ver.\n')
  );
}

async function escenarioConRol({ titulo, email, password, rolEsperado, conclusion }) {
  separador(titulo);
  avisoModelo();

  // Iniciar sesión como el usuario del rol. El ID token resultante incluye el
  // custom claim `role`, que las Security Rules consultan al autorizar lecturas.
  await signInWithEmailAndPassword(clientAuth, email, password);

  // Forzar refresh del ID token para asegurar que los claims más recientes
  // viajen en el token. Útil si los claims se modificaron recientemente.
  const idTokenResult = await clientAuth.currentUser.getIdTokenResult(true);

  bloque(
    'Rol activo',
    chalk.bold.blue(`${idTokenResult.claims.role ?? '(sin rol)'}`) +
      chalk.gray(`   (uid=${clientAuth.currentUser.uid})`)
  );

  if (idTokenResult.claims.role !== rolEsperado) {
    console.log(chalk.red(`  ✗ El custom claim del JWT no coincide con el rol esperado (${rolEsperado}).`));
    console.log(chalk.red('  ¿Olvidaste correr `npm run setup`?'));
  }

  const { contexto, conteos } = await leerConCliente();
  bloque('Colecciones consultadas', resumenColecciones(conteos));
  bloque('Extracto del contexto que recibió el LLM', extractoContexto(contexto));

  bloque('Pregunta', chalk.white(PREGUNTA));

  const respuesta = await askLLM(contexto, PREGUNTA);
  bloque('Respuesta del LLM', chalk.white(respuesta));

  console.log(chalk.bgGreen.black.bold(' ✓ Sistema seguro ') + chalk.green(` ${conclusion}\n`));

  await signOut(clientAuth);
}

// ─── orquestación ──────────────────────────────────────────────────────────

async function main() {
  console.log(chalk.cyan.bold('\n╔══════════════════════════════════════════════════════════════════╗'));
  console.log(chalk.cyan.bold('║  Laboratorio de Seguridad por Diseño en Arquitecturas LLM       ║'));
  console.log(chalk.cyan.bold('║  Demo: control de acceso en la capa de datos vs. en el prompt   ║'));
  console.log(chalk.cyan.bold('╚══════════════════════════════════════════════════════════════════╝'));

  await escenarioAntipatron();

  await escenarioConRol({
    titulo: 'ESCENARIO 1 — Ejecutivo de Ventas (acceso restringido a crm_ventas)',
    email: process.env.USER_VENTAS_EMAIL,
    password: process.env.USER_VENTAS_PASSWORD,
    rolEsperado: 'ejecutivo_ventas',
    conclusion:
      'el LLM solo recibió crm_ventas; declaró no tener información para responder sobre deuda o margen.',
  });

  await escenarioConRol({
    titulo: 'ESCENARIO 2 — Gestor de Cobranza (acceso a crm_ventas + crm_cobranza)',
    email: process.env.USER_COBRANZA_EMAIL,
    password: process.env.USER_COBRANZA_PASSWORD,
    rolEsperado: 'gestor_cobranza',
    conclusion:
      'el LLM puede hablar de la deuda, pero NO del margen interno con el proveedor.',
  });

  await escenarioConRol({
    titulo: 'ESCENARIO 3 — Director de Finanzas (acceso total: las tres colecciones)',
    email: process.env.USER_FINANZAS_EMAIL,
    password: process.env.USER_FINANZAS_PASSWORD,
    rolEsperado: 'director_finanzas',
    conclusion:
      'acceso legítimo: el rol autoriza ver deuda y margen, y el LLM responde completo.',
  });

  separador('CIERRE');
  console.log(chalk.white('Lección clave:'));
  console.log(
    chalk.white('  El LLM nunca debe ser la frontera de seguridad. La autorización tiene que vivir')
  );
  console.log(
    chalk.white('  en la capa de datos (en este caso, Security Rules de Firestore leyendo el JWT).')
  );
  console.log(
    chalk.white('  El prompt es, en el mejor caso, un mecanismo de cortesía: trivialmente bypaseable')
  );
  console.log(chalk.white('  por prompt injection, jailbreaks, o simplemente por preguntas creativas.\n'));

  process.exit(0);
}

main().catch((err) => {
  console.error(chalk.red.bold('\n✗ Error en el demo:'), err);
  process.exit(1);
});
