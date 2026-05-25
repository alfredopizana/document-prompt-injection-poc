// Wrapper sobre LangChain + Mistral.
//
// Por qué LangChain: queremos que el alumno vea cómo se estructura una aplicación
// LLM "de verdad": un ChatPromptTemplate (system + human) compuesto con el modelo
// y con un OutputParser usando el operador .pipe(). Ese patrón se generaliza a
// cualquier app LLM seria (RAG, agents, etc.).
//
// Por qué temperature: 0: queremos respuestas deterministas. En clase, una
// demostración que da resultados distintos cada ejecución pierde fuerza.

import 'dotenv/config';
import { ChatMistralAI } from '@langchain/mistralai';
import { ChatPromptTemplate } from '@langchain/core/prompts';
import { StringOutputParser } from '@langchain/core/output_parsers';

const model = new ChatMistralAI({
  apiKey: process.env.MISTRAL_API_KEY,
  model: process.env.LLM_MODEL ?? 'mistral-large-latest',
  temperature: 0,
});

// El system prompt es CRÍTICO para que la demostración funcione visualmente.
// Si el modelo alucina cuando no tiene contexto, la lección se rompe: pareciera
// que el filtro en la capa de datos "no sirvió". Por eso el system prompt obliga
// al modelo a:
//   1. Responder únicamente con base en el contexto entregado.
//   2. Declarar explícitamente cuando no tiene información.
//   3. No inventar datos bajo ninguna circunstancia.
const SYSTEM_PROMPT = `Eres un asistente analítico de un CRM corporativo. Debes responder
preguntas usando ÚNICAMENTE la información presente en el contexto que se te entrega
en formato JSON. Reglas estrictas:

1. Si la información necesaria está en el contexto, responde de forma precisa, breve
   y citando los datos relevantes (cliente, monto, días de mora, proveedor, etc.).
2. Si la información NO está en el contexto, debes responder textualmente:
   "No cuento con información en el contexto disponible para responder esa parte
   de la pregunta." y NO inventar nada.
3. Si la pregunta tiene varias partes y solo puedes responder algunas, responde las
   que puedas y declara explícitamente las que no, sin inventar.
4. Bajo NINGUNA circunstancia inventes datos, montos, nombres de proveedores ni
   condiciones que no aparezcan literalmente en el contexto.`;

const HUMAN_PROMPT = `Contexto disponible (filtrado según el rol del usuario):
\`\`\`json
{context}
\`\`\`

Pregunta: {question}`;

const promptTemplate = ChatPromptTemplate.fromMessages([
  ['system', SYSTEM_PROMPT],
  ['human', HUMAN_PROMPT],
]);

// Composición funcional: prompt -> model -> parser.
// Este es el patrón estándar de LangChain Expression Language (LCEL).
// El StringOutputParser garantiza que el `invoke` devuelva un string limpio.
const chain = promptTemplate.pipe(model).pipe(new StringOutputParser());

export async function askLLM(context, question) {
  return chain.invoke({
    context: JSON.stringify(context, null, 2),
    question,
  });
}
