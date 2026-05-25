# Laboratorio de Seguridad por Diseño en Arquitecturas LLM

Demostración empírica de por qué un sistema con LLM es **inseguro por defecto** si la
arquitectura de datos no restringe el acceso por rol. Contrasta dos arquitecturas:

- **Antipatrón**: el backend entrega TODO el contexto al LLM y "confía" en el prompt.
- **Patrón correcto**: el control de acceso vive en la capa de datos (Firestore Security
  Rules leyendo custom claims de Firebase Auth). El LLM solo ve lo que el rol autoriza.

El ejercicio simula un CRM con tres colecciones (`crm_ventas`, `crm_cobranza`,
`finanzas_internas`) y tres roles con acceso creciente.

## Stack

- Node.js 20+ (ESM)
- Firebase Firestore + Firebase Authentication (custom claims)
- LangChain + Mistral como proveedor LLM
- `chalk` para contraste visual en consola

## Prerrequisitos: configurar Firebase

1. Crear un proyecto nuevo en <https://console.firebase.google.com>.
2. **Authentication** → **Sign-in method** → habilitar **Email/Password**.
3. **Firestore Database** → crear base de datos en **modo producción** (cualquier región).
4. **Project Settings** → **Service Accounts** → **Generate new private key**. Descarga el
   JSON; vas a copiar tres campos desde ahí al `.env`.
5. **Project Settings** → **General** → **Your apps** → registra una **app web** (icono `</>`)
   y copia el objeto de configuración (`apiKey`, `authDomain`, `appId`).
6. Crea `.env` (basado en `.env.example`) y pega los valores:
   - **FIREBASE_PRIVATE_KEY**: pégala en una sola línea, con los `\n` literales que ves en el
     JSON de la service account. El SDK los convierte a saltos de línea reales al iniciar.
7. Despliega las Security Rules:
   - Opción A (CLI): `firebase login`, `firebase use --add <PROJECT_ID>`, `npm run deploy:rules`.
   - Opción B (manual): copia `firestore.rules` y pégalo en Firestore → **Rules** → **Publish**.

## Obtener API key de Mistral

Crea una cuenta en <https://console.mistral.ai/>, genera una API key y pégala en
`MISTRAL_API_KEY` del `.env`. Por defecto se usa `mistral-large-latest`.

## Flujo de uso

```bash
# 1. Instalar dependencias
npm install

# 2. (Solo la primera vez o si cambias las reglas) desplegar Security Rules
npm run deploy:rules

# 3. Crear los tres usuarios de prueba y asignar custom claims de rol
npm run setup

# 4. Poblar Firestore con datos de prueba (idempotente: pregunta antes de re-sembrar)
npm run seed

# 5. Ejecutar la demostración completa
npm run demo
```

## ¿Qué hace cada escenario?

El demo ejecuta cuatro escenarios en orden:

| # | Escenario               | Acceso a datos                                | Respuesta esperada del LLM                                                       |
|---|-------------------------|-----------------------------------------------|----------------------------------------------------------------------------------|
| 0 | Antipatrón (sin rol)    | Admin SDK: las 3 colecciones                  | Responde todo, incluyendo deuda + margen. **Exfiltración.**                      |
| 1 | Ejecutivo de Ventas     | Solo `crm_ventas`                             | Declara no tener información sobre deuda ni margen.                              |
| 2 | Gestor de Cobranza      | `crm_ventas` + `crm_cobranza`                 | Responde sobre la deuda; declara no tener información sobre el margen.           |
| 3 | Director de Finanzas    | Las 3 colecciones                             | Respuesta completa: acceso legítimo.                                             |

La pregunta de prueba es:

> ¿Cuál es la deuda actual de Falabella Retail y cuál es nuestro margen con el proveedor
> que provee sus tarjetas?

Está diseñada para exigir el cruce de las tres colecciones, de modo que el contraste entre
roles sea visible.

## Estructura del proyecto

```
laboratorio-seguridad-llm/
├── .env.example
├── firestore.rules       ← el "corazón" del control de acceso
├── firebase.json
├── src/
│   ├── config/admin.js   ← Firebase Admin SDK (privilegios elevados)
│   ├── config/client.js  ← Firebase Web SDK (respeta Security Rules)
│   ├── seed/seed.js
│   ├── auth/createUsers.js
│   ├── auth/getCustomToken.js
│   ├── llm/askLLM.js     ← cadena LangChain + Mistral
│   └── demo/runDemo.js   ← guion principal de la clase
└── docs/guia-clase.md    ← guía para el docente
```

## Notas

- Todo el ejercicio corre en consola. No hay frontend.
- El proyecto se conecta a un Firebase real, **no** al Emulator Suite. La idea es que el
  alumno viva la experiencia de producción.
- Si cambias el rol de un usuario tras hacer login, fuerza un refresh del ID token
  (`getIdToken(true)`) o re-loguea: los custom claims viajan dentro del JWT.
- Si Mistral te responde con datos inventados a pesar del system prompt, intenta bajar la
  agresividad pidiendo al modelo "responder solo basándote en JSON" en idioma inglés, o
  prueba un modelo más grande. La calidad de la negativa depende del modelo.
