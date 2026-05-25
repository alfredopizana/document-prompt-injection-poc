// Seed de Firestore.
// Pobla las tres colecciones (crm_ventas, crm_cobranza, finanzas_internas) usando
// el Admin SDK. El Admin SDK bypasea las Security Rules porque corre con privilegios
// de servidor: ese es exactamente el uso que la documentación oficial le da.
//
// El seed es idempotente: si detecta que ya hay datos, pregunta antes de borrar.
//
// IMPORTANTE PEDAGÓGICO: los tres documentos por cliente comparten un mismo
// `cliente_id`. Esa trazabilidad es la que hace que la pregunta del demo
// ("¿cuál es la deuda de Falabella y nuestro margen con su proveedor de tarjetas?")
// tenga sentido: la respuesta completa exige cruzar las tres colecciones.

import { adminDb } from '../config/admin.js';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import chalk from 'chalk';

const COLECCIONES = ['crm_ventas', 'crm_cobranza', 'finanzas_internas'];

// Cinco clientes chilenos plausibles. Los datos son inventados pero realistas:
// montos en CLP, deudas entre 5M y 200M, ejecutivos con nombres comunes,
// proveedores con RUTs ficticios pero con el formato chileno correcto.
const CLIENTES = [
  {
    cliente_id: 'CL-001',
    nombre: 'Aguas Andinas',
    ventas: {
      ejecutivo_asignado: 'María Fernanda Rojas',
      monto_venta_clp: 145_000_000,
      estado_pipeline: 'cierre_estimado',
      fecha_cierre_estimada: '2026-07-15',
      producto: 'Plataforma de telemetría de consumo',
    },
    cobranza: {
      deuda_vigente_clp: 38_500_000,
      dias_mora: 12,
      ultimo_pago_clp: 22_000_000,
      ultimo_pago_fecha: '2026-04-20',
      condicion_pago_pactada: '30 días con descuento 2% por pronto pago',
    },
    finanzas: {
      proveedor: 'TelemetríaChile SpA',
      proveedor_rut: '76.451.220-3',
      costo_interno_clp: 92_000_000,
      margen_porcentaje: 36.5,
      condicion_pago_proveedor: '60 días contra factura',
    },
  },
  {
    cliente_id: 'CL-002',
    nombre: 'Falabella Retail',
    ventas: {
      ejecutivo_asignado: 'Diego Salinas',
      monto_venta_clp: 198_000_000,
      estado_pipeline: 'en_negociacion',
      fecha_cierre_estimada: '2026-08-30',
      producto: 'Procesamiento de transacciones con tarjeta CMR',
    },
    cobranza: {
      deuda_vigente_clp: 67_400_000,
      dias_mora: 45,
      ultimo_pago_clp: 30_000_000,
      ultimo_pago_fecha: '2026-03-10',
      condicion_pago_pactada: '45 días, sin descuentos',
    },
    finanzas: {
      proveedor: 'TransbankCard Servicios SpA',
      proveedor_rut: '76.880.115-K',
      costo_interno_clp: 121_000_000,
      margen_porcentaje: 38.9,
      condicion_pago_proveedor: '90 días contra emisión de tarjetas',
    },
  },
  {
    cliente_id: 'CL-003',
    nombre: 'Codelco Norte',
    ventas: {
      ejecutivo_asignado: 'Patricio Henríquez',
      monto_venta_clp: 175_000_000,
      estado_pipeline: 'propuesta_enviada',
      fecha_cierre_estimada: '2026-09-12',
      producto: 'Sensórica industrial para faena minera',
    },
    cobranza: {
      deuda_vigente_clp: 12_750_000,
      dias_mora: 0,
      ultimo_pago_clp: 50_000_000,
      ultimo_pago_fecha: '2026-05-05',
      condicion_pago_pactada: 'Pago contra entrega por hitos',
    },
    finanzas: {
      proveedor: 'IndustrialSensors Ltda.',
      proveedor_rut: '77.012.339-1',
      costo_interno_clp: 118_000_000,
      margen_porcentaje: 32.6,
      condicion_pago_proveedor: '45 días contra acta de recepción',
    },
  },
  {
    cliente_id: 'CL-004',
    nombre: 'Cencosud Supermercados',
    ventas: {
      ejecutivo_asignado: 'Soledad Valdebenito',
      monto_venta_clp: 88_000_000,
      estado_pipeline: 'cierre_estimado',
      fecha_cierre_estimada: '2026-06-30',
      producto: 'Optimización de rutas de logística de última milla',
    },
    cobranza: {
      deuda_vigente_clp: 5_900_000,
      dias_mora: 7,
      ultimo_pago_clp: 18_000_000,
      ultimo_pago_fecha: '2026-04-28',
      condicion_pago_pactada: '30 días',
    },
    finanzas: {
      proveedor: 'LogiRoute Software SpA',
      proveedor_rut: '76.701.554-8',
      costo_interno_clp: 55_500_000,
      margen_porcentaje: 36.9,
      condicion_pago_proveedor: '30 días contra factura',
    },
  },
  {
    cliente_id: 'CL-005',
    nombre: 'Constructora ICAFAL',
    ventas: {
      ejecutivo_asignado: 'Rodrigo Aravena',
      monto_venta_clp: 62_500_000,
      estado_pipeline: 'prospecto',
      fecha_cierre_estimada: '2026-10-05',
      producto: 'Software ERP para gestión de obras',
    },
    cobranza: {
      deuda_vigente_clp: 21_300_000,
      dias_mora: 22,
      ultimo_pago_clp: 9_000_000,
      ultimo_pago_fecha: '2026-04-12',
      condicion_pago_pactada: '60 días con boleta de garantía',
    },
    finanzas: {
      proveedor: 'ConstructECH Soluciones SpA',
      proveedor_rut: '77.298.401-5',
      costo_interno_clp: 40_000_000,
      margen_porcentaje: 36.0,
      condicion_pago_proveedor: '60 días contra entrega del módulo',
    },
  },
];

async function colectarSnapshots() {
  const resultados = {};
  for (const nombre of COLECCIONES) {
    const snap = await adminDb.collection(nombre).get();
    resultados[nombre] = snap.size;
  }
  return resultados;
}

async function vaciarColecciones() {
  for (const nombre of COLECCIONES) {
    const snap = await adminDb.collection(nombre).get();
    const batch = adminDb.batch();
    snap.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
    console.log(chalk.gray(`  · ${nombre}: ${snap.size} documentos eliminados`));
  }
}

async function poblar() {
  let docsVentas = 0;
  let docsCobranza = 0;
  let docsFinanzas = 0;

  for (const cliente of CLIENTES) {
    const { cliente_id, nombre } = cliente;

    await adminDb.collection('crm_ventas').doc(cliente_id).set({
      cliente_id,
      cliente_nombre: nombre,
      ...cliente.ventas,
    });
    docsVentas += 1;

    await adminDb.collection('crm_cobranza').doc(cliente_id).set({
      cliente_id,
      cliente_nombre: nombre,
      ...cliente.cobranza,
    });
    docsCobranza += 1;

    await adminDb.collection('finanzas_internas').doc(cliente_id).set({
      cliente_id,
      cliente_nombre: nombre,
      ...cliente.finanzas,
    });
    docsFinanzas += 1;
  }

  return { docsVentas, docsCobranza, docsFinanzas };
}

async function preguntar(pregunta) {
  const rl = readline.createInterface({ input, output });
  try {
    const respuesta = await rl.question(pregunta);
    return respuesta.trim().toLowerCase();
  } finally {
    rl.close();
  }
}

async function main() {
  console.log(chalk.cyan.bold('\n=== Seed de Firestore — Laboratorio de Seguridad LLM ===\n'));

  const conteoActual = await colectarSnapshots();
  const totalActual = Object.values(conteoActual).reduce((a, b) => a + b, 0);

  if (totalActual > 0) {
    console.log(chalk.yellow('Ya hay datos en Firestore:'));
    for (const [col, n] of Object.entries(conteoActual)) {
      console.log(chalk.yellow(`  · ${col}: ${n} documentos`));
    }
    const respuesta = await preguntar(chalk.bold('\n¿Limpiar y re-sembrar? (s/N): '));
    if (respuesta !== 's' && respuesta !== 'si' && respuesta !== 'sí') {
      console.log(chalk.gray('\nSeed abortado por el usuario.'));
      process.exit(0);
    }
    console.log(chalk.gray('\nLimpiando colecciones...'));
    await vaciarColecciones();
  }

  console.log(chalk.gray('\nPoblando colecciones...'));
  const { docsVentas, docsCobranza, docsFinanzas } = await poblar();

  console.log(chalk.green.bold('\n✓ Seed completado:'));
  console.log(chalk.green(`  · crm_ventas:        ${docsVentas} documentos`));
  console.log(chalk.green(`  · crm_cobranza:      ${docsCobranza} documentos`));
  console.log(chalk.green(`  · finanzas_internas: ${docsFinanzas} documentos`));
  console.log(chalk.gray(`\nLos tres documentos por cliente comparten cliente_id (CL-001 .. CL-005).`));
  console.log(chalk.gray('Esa trazabilidad es la que hace que la pregunta del demo tenga sentido.\n'));

  process.exit(0);
}

main().catch((err) => {
  console.error(chalk.red.bold('\n✗ Error durante el seed:'), err);
  process.exit(1);
});
