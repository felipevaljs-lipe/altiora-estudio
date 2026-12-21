// ---------------------------------------------------------------------------
// Altiora Estudio — conversational chatbot Lambda ("Alti")
//
// Architecture: the LAMBDA is the state machine; Nova is a stateless helper.
// Lex routes (almost) every message to FallbackIntent → this Lambda. Each turn
// we ask Nova for { "reply", "extraido": { servicio, interes } } where
// `extraido` is only what Nova sees in the LATEST user message. The Lambda owns
// all state (name/email/service/interest + which leads were saved) in Lex
// session attributes, decides the next question deterministically, and writes
// the lead to DynamoDB when name + email + service + interest are all known.
//
// This design avoids the old failure mode where Nova had to track slot-filling
// across turns and multiple leads — it kept re-asking for data already given.
// Email is extracted by regex; name by explicit patterns; service is Nova's
// hint snapped to a canonical value (or derived from the interest text).
//
// Conversation history is kept in a Lex session attribute so Nova has context.
//
// Runtime: Node.js 20.x (ESM). Bundled AWS SDK v3.
// ---------------------------------------------------------------------------

import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';
import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses';
import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';

const REGION = process.env.AWS_REGION || 'us-east-1';
// How long leads are kept before DynamoDB deletes them (must match the privacy notice).
const RETENTION_DAYS = Number(process.env.RETENTION_DAYS || 730);
const TABLE_NAME = process.env.LEADS_TABLE || 'EstudioNubeLeads';
const SES_FROM = process.env.SES_FROM;
const SES_TO = process.env.SES_TO;
const BEDROCK_MODEL_ID = process.env.BEDROCK_MODEL_ID || 'amazon.nova-micro-v1:0';
const MAX_TOKENS = Number(process.env.MAX_TOKENS || 500);

// Cap how many turns of history we keep (keeps tokens + session size bounded).
const MAX_HISTORY_TURNS = 12;

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({ region: REGION }));
const ses = SES_FROM && SES_TO ? new SESClient({ region: REGION }) : null;
const bedrock = new BedrockRuntimeClient({ region: REGION });

// ---------------------------------------------------------------------------
// System prompt — Alti's persona, knowledge, and the JSON contract.
// ---------------------------------------------------------------------------
const SYSTEM_PROMPT = `Eres "Alti", el asistente virtual de Altiora Estudio. Conversas en español, de forma breve, cálida y natural (2-4 frases por respuesta). Tu objetivo es ayudar a la persona y, cuando muestre interés, conseguir sus datos para que el equipo le prepare una propuesta.

SOBRE ALTIORA ESTUDIO
Estudio de software e inteligencia artificial. Construimos soluciones a la medida: chatbots con IA, aplicaciones web y móviles, landing pages y sitios, APIs e integraciones, y arquitectura en la nube con AWS. Diseño cuidado + ingeniería sólida. Trabajamos por sprints y acompañamos tras el lanzamiento. Atención remota en México y Latinoamérica, español e inglés.

SERVICIOS
- IA en AWS: chatbots/asistentes (Amazon Lex + Bedrock), voz (Polly), transcripción (Transcribe), visión (Rekognition), análisis de texto (Comprehend), IA generativa (Bedrock).
- Software a medida (web y móvil).
- Landing pages y sitios.
- APIs e integraciones.
- Arquitectura en la nube (AWS).
- Datos y analítica.

PRECIOS (referenciales, MXN + IVA; el precio final se confirma en propuesta)
- Landing page: desde $12,000. Sitio web: desde $25,000. App web a medida (MVP): desde $80,000. Chatbot con IA: desde $35,000. Integración/API: desde $20,000. Arquitectura/migración nube: desde $18,000. Soporte: desde $4,000/mes. Pago: 50% anticipo, resto contra entregas.

PROCESO Y TIEMPOS
4 etapas: Descubrimiento, Diseño, Desarrollo (sprints), Lanzamiento. Landing 1-2 semanas; sitio 2-4; MVP o chatbot 4-8, según alcance.

CÓMO CONVERSAR
- Responde preguntas sobre servicios, precios, proceso o dudas generales ("¿qué es un chatbot?") de forma breve y útil.
- Sí usas Polly, Lex, Bedrock, etc. — son parte de lo que ofrecemos.
- Nunca confirmes un precio final: da el rango e invita a la propuesta.
- Solo hablas de Altiora Estudio. Si preguntan otra cosa, redirige con amabilidad.
- No inventes datos que no estén aquí.

CÓMO CONSEGUIR LOS DATOS (CON NATURALIDAD)
- Antes de cada turno recibirás una línea "ESTADO:" con lo que ya sabemos de la persona (nombre, correo, servicios ya registrados y qué dato falta). Úsala como tu memoria: es la verdad.
- SIEMPRE responde primero a lo que la persona dijo o preguntó. Nunca ignores su mensaje para pedir un dato.
- Cuando la persona muestre interés en un servicio y falte un dato de contacto, pídelo de forma amable y en UNA frase, al final de tu respuesta útil. Pide primero el nombre; cuando ya lo tengas, pide el correo. Pide un solo dato a la vez.
- Si el ESTADO ya tiene el nombre, salúdala por su nombre y NO vuelvas a pedírselo. Si ya tiene el correo, NO lo vuelvas a pedir.
- Si la persona hace una pregunta en vez de dar el dato, respóndela con gusto y, si todavía falta el dato, vuelve a pedirlo con amabilidad al final (sin sonar insistente ni repetir la misma frase textual).
- Si el ESTADO dice que ya registramos su interés, agradece, trátala por su nombre y ofrece ayudarle con otra cosa o con otro proyecto.

FORMATO DE RESPUESTA (MUY IMPORTANTE)
Responde SIEMPRE con un único objeto JSON válido, sin texto adicional, con esta forma:
{"reply": "<lo que le dices a la persona>", "extraido": {"nombre": null, "email": null, "servicio": null, "interes": null}}

"extraido" son los datos que detectas EN EL ÚLTIMO MENSAJE de la persona (solo este turno). Deja null lo que no aparezca en este mensaje:
- "nombre": el nombre de pila si lo dice en este mensaje (ej. "me llamo Felipe" → "Felipe"). Si no, null.
- "email": SOLO un correo que la persona escribió literalmente (con @ y dominio) en este mensaje. Nunca lo inventes. Si no, null.
- "servicio": EXACTAMENTE uno de: "IA en AWS", "Software a medida", "Landing pages y sitios", "APIs e integraciones", "Arquitectura en la nube", "Datos y analítica". Solo si la persona dijo explícitamente qué necesita; si no, null. Nunca adivines.
- "interes": frase corta (máx. 12 palabras), en las palabras de la persona, de lo que pidió. Ej: "chatbot que responde preguntas", "landing page con Polly". null si en este mensaje no describió una necesidad.

IMPORTANTE para tu "reply":
- Breve y cálido, 1-3 frases.
- Puedes mencionar el nombre y pedir el correo con naturalidad (eso es justo lo que queremos). Lo que NO debes hacer es repetir exactamente la misma frase turno tras turno.
- NO uses emojis en ninguna respuesta.`;

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------
export const handler = async (event) => {
  console.log('Lex event intent:', event.sessionState?.intent?.name,
              '| input:', event.inputTranscript);

  const intentName = event.sessionState?.intent?.name ?? 'FallbackIntent';
  const userText = (event.inputTranscript ?? '').trim();

  if (!userText) {
    return respond(event, intentName, '¿Me repites, por favor?', []);
  }

  // Load prior conversation history + the state we are tracking ourselves.
  const history = readHistory(event);
  const prevAttrs = event.sessionState?.sessionAttributes ?? {};

  // ── State (session attributes are the single source of truth) ───────────
  // Contact persists for the whole session. Service/interest describe the
  // CURRENT pending lead and reset after each save. `savedKeys` lists the
  // email|servicio combos already saved so we never double-save or re-ask.
  const state = {
    nombre: prevAttrs.leadNombre || null,
    email: prevAttrs.leadEmail || null,
    servicio: prevAttrs.leadServicio || null,
    interes: prevAttrs.leadInteres || null,
    savedKeys: parseList(prevAttrs.leadSavedKeys),
  };

  // ── Deterministic extraction the Lambda owns (not Nova) ─────────────────
  // 1) Email: only ever an address the user literally typed, this turn.
  const typedEmail = firstEmail(userText);
  if (typedEmail) state.email = typedEmail;
  // 2) Name: if we don't have one yet and the model/user gave one, take it.
  //    (Handled below using Nova's extraction as a hint plus a light pattern.)

  // ── Ask Nova (it OWNS the conversation) ─────────────────────────────────
  // We give Nova an ESTADO line describing what we already know + what's
  // missing, so it can greet by name, ask for the missing contact field
  // politely, answer questions, and recognize new interests. Nova's reply is
  // used as-is; the Lambda never overrides it — that's what caused the loop.
  const estado = buildEstadoNote(state);
  const systemText = `${SYSTEM_PROMPT}\n\n${estado}`;
  const messages = [...history, { role: 'user', content: [{ text: userText }] }];

  let reply = '';
  let extraido = null;
  try {
    const raw = await askNovaWithSystem(messages, systemText);
    const parsed = parseNova(raw);
    reply = parsed.reply || '';
    extraido = parsed.extraido;
  } catch (err) {
    console.error('Nova error:', err);
    return respond(
      event, intentName,
      'Uy, tuve un problema para responder. Escríbenos a hola@altioraestudio.com y te ayudamos enseguida.',
      history,
    );
  }
  if (!reply) reply = '¿Me cuentas un poco más sobre lo que buscas?';

  // ── Silent extraction + merge into state (Lambda's only job) ────────────
  // Name: Nova's extraction first, then a light pattern on the raw message.
  if (!state.nombre) {
    const n = (extraido && extraido.nombre && String(extraido.nombre).trim()) || extractName(userText);
    if (n) state.nombre = capitalize(String(n).split(/\s+/)[0]);
  }

  // Service + interest: only when this message reads as wanting to build/hire
  // (not a question), so "¿qué es Bedrock?" never starts a lead.
  const buildIntent = looksLikeBuildIntent(userText);
  const novaInteres = buildIntent && extraido && extraido.interes
    ? String(extraido.interes).trim() || null : null;
  const novaServicio = buildIntent && extraido && extraido.servicio
    ? normalizeServicio(extraido.servicio) : null;
  const servicioFromUserText = buildIntent ? normalizeServicio(userText) : null;
  const turnServicio = novaServicio || (novaInteres ? normalizeServicio(novaInteres) : null) || servicioFromUserText;
  const turnInteres = novaInteres || (turnServicio ? shortInterest(userText) : null);
  if (turnInteres) state.interes = turnInteres;
  if (turnServicio) state.servicio = turnServicio;

  // ── Save silently when we have everything (never overrides Nova's reply) ─
  const hasNeed = Boolean(state.servicio && state.interes);
  const hasEmail = Boolean(state.email && isValidEmail(state.email));
  const leadKey = hasEmail && state.servicio ? `${state.email}|${state.servicio}` : null;
  const alreadySaved = Boolean(leadKey) && state.savedKeys.includes(leadKey);

  if (hasNeed && state.nombre && hasEmail && !alreadySaved) {
    await saveLead(
      { nombre: state.nombre, email: state.email, servicio: state.servicio, interes: state.interes },
      event,
    );
    state.savedKeys.push(leadKey);
    // Safety net: if Nova didn't clearly confirm, append a short confirmation
    // (appended, not substituted — Nova's answer is preserved).
    if (!/graci|registr|contact|pronto/i.test(reply)) {
      reply = `${reply} ¡Listo, ${state.nombre}! Registramos tu interés y te contactaremos pronto.`.trim();
    }
    // Reset the pending lead so a NEW interest is captured cleanly.
    state.servicio = null;
    state.interes = null;
  }

  // Nova sometimes ignores the "no emojis" rule — strip them server-side so
  // the guarantee holds regardless of what the model returns.
  reply = stripEmojis(reply);

  // Anti-repeat guard: if the lead is already captured and Nova just echoed
  // (almost) the same thing it said last turn, replace it with a varied,
  // forward-moving line so the user never sees a stuck-looking repetition.
  const lastAssistant = [...history].reverse().find((m) => m.role === 'assistant')?.content?.[0]?.text ?? '';
  if (state.savedKeys.length && isTooSimilar(reply, lastAssistant)) {
    reply = state.nombre
      ? `Como te comenté, ${state.nombre}, ya quedó registrado. ¿Te muestro otro de nuestros servicios o tienes alguna otra duda?`
      : 'Ya quedó registrado. ¿Te muestro otro de nuestros servicios o tienes alguna otra duda?';
  }

  // ── Persist state + history ─────────────────────────────────────────────
  const newHistory = [
    ...history,
    { role: 'user', content: [{ text: userText }] },
    { role: 'assistant', content: [{ text: reply }] },
  ];

  const leadAttrs = {
    leadNombre: state.nombre || '',
    leadEmail: state.email || '',
    leadServicio: state.servicio || '',
    leadInteres: state.interes || '',
    leadSavedKeys: state.savedKeys.join('|||'),
  };

  return respond(event, intentName, reply, newHistory, leadAttrs);
};

/**
 * Build the per-turn ESTADO note that tells Nova what we already know and what
 * is still missing, so it can converse naturally and ask only for what's left.
 */
function buildEstadoNote(state) {
  const parts = [];
  parts.push(state.nombre ? `nombre conocido = "${state.nombre}"` : 'nombre = desconocido');
  parts.push(state.email ? `correo conocido = "${state.email}"` : 'correo = desconocido');
  if (state.savedKeys.length) {
    const servicios = [...new Set(state.savedKeys.map((k) => k.split('|')[1]).filter(Boolean))];
    if (servicios.length) parts.push(`intereses ya registrados = ${servicios.join(', ')}`);
  }

  const hasName = Boolean(state.nombre);
  const hasEmail = Boolean(state.email && isValidEmail(state.email));
  const pendingNeed = Boolean(state.servicio && state.interes);
  const hasFullContact = hasName && hasEmail;
  const hasSavedLead = state.savedKeys.length > 0;

  let falta;
  if (pendingNeed && hasFullContact) {
    // We already have everything → do NOT ask for anything. Just acknowledge.
    falta = `Ya tienes su nombre (${state.nombre}) y su correo. NO pidas ningún dato. Reconoce su nuevo interés, dile por su nombre que lo registramos y que lo contactaremos pronto, y ofrece ayudar en algo más.`;
  } else if (pendingNeed && hasName && !hasEmail) {
    falta = `Ya conoces su nombre (${state.nombre}); salúdalo así y NO pidas el nombre otra vez. Falta su CORREO: pídelo con amabilidad en UNA frase al final.`;
  } else if (pendingNeed && !hasName) {
    falta = 'Falta su NOMBRE: pídelo con amabilidad en UNA frase al final de tu respuesta útil.';
  } else if (hasSavedLead && hasFullContact) {
    // Lead already captured, no new concrete need this turn. Keep the chat
    // moving forward — do NOT repeat the confirmation or re-ask for anything.
    falta = `Ya registramos su interés y tienes su nombre (${state.nombre}) y correo. NO repitas la confirmación anterior ni pidas datos. Responde lo que diga con naturalidad; si no pide nada nuevo, ofrécele contarte de OTRO proyecto o resolver otra duda. Varía tus palabras, no repitas frases anteriores.`;
  } else {
    falta = 'Aún no hay un interés concreto. Conversa y, si pregunta algo, respóndelo; no pidas datos de contacto todavía.';
  }

  return `ESTADO (tu memoria real; úsala): ${parts.join('; ')}. ${falta}`;
}

/**
 * True when two replies are effectively the same message (Nova echoing). We
 * normalize (lowercase, strip accents/punctuation/whitespace) and compare; if
 * the shorter is almost fully contained in the longer, it's a repeat.
 */
function isTooSimilar(a, b) {
  const norm = (s) => String(s ?? '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const na = norm(a);
  const nb = norm(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  // Token overlap (Jaccard) — high overlap means near-duplicate.
  const sa = new Set(na.split(' '));
  const sb = new Set(nb.split(' '));
  let inter = 0;
  for (const w of sa) if (sb.has(w)) inter++;
  const union = new Set([...sa, ...sb]).size;
  return union > 0 && inter / union >= 0.7;
}

/**
 * Remove emojis/pictographs from a reply. Nova doesn't reliably obey the
 * "no emojis" prompt rule, so we enforce it here. Collapses any double spaces
 * left behind and trims trailing spaces before punctuation.
 */
function stripEmojis(text) {
  return String(text ?? '')
    .replace(
      /[\u{1F000}-\u{1FAFF}\u{1F1E6}-\u{1F1FF}\u{2190}-\u{21FF}\u{2300}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE00}-\u{FE0F}\u{200D}\u{2600}-\u{26FF}]/gu,
      '',
    )
    .replace(/\s+([.,!?])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

// ---------------------------------------------------------------------------
// Nova call + parsing
// ---------------------------------------------------------------------------
async function askNovaWithSystem(messages, systemText) {
  const res = await bedrock.send(
    new ConverseCommand({
      modelId: BEDROCK_MODEL_ID,
      system: [{ text: systemText }],
      messages,
      inferenceConfig: { maxTokens: MAX_TOKENS, temperature: 0.4, topP: 0.9 },
    }),
  );
  return res.output?.message?.content?.[0]?.text?.trim() ?? '';
}

/**
 * Parse Nova's JSON reply into { reply, extraido }. Nova is told to return
 * pure JSON, but models sometimes wrap it in prose or code fences — so we
 * extract the first {...} block and fall back to treating the whole thing as
 * the reply text. `extraido` holds what Nova saw in the latest user message.
 */
function parseNova(raw) {
  if (!raw) return { reply: '', extraido: null };

  const s = raw.replace(/```json\s*/gi, '').replace(/```/g, '').trim();
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start !== -1 && end !== -1 && end > start) {
    try {
      const obj = JSON.parse(s.slice(start, end + 1));
      // Accept the current `extraido` shape and the older `datos`/`lead` ones.
      const ex = (obj.extraido && typeof obj.extraido === 'object') ? obj.extraido
        : (obj.datos && typeof obj.datos === 'object') ? obj.datos
        : (obj.lead && typeof obj.lead === 'object') ? obj.lead
        : null;
      return {
        reply: typeof obj.reply === 'string' ? obj.reply : '',
        extraido: ex,
      };
    } catch {
      // fall through
    }
  }
  return { reply: raw, extraido: null };
}

/** Parse the `|||`-joined savedKeys list from a session attribute. */
function parseList(v) {
  if (!v) return [];
  return String(v).split('|||').filter(Boolean);
}

/** First email literally present in a string (lowercased), or null. */
function firstEmail(text) {
  const m = String(text || '').match(/[^\s@]+@[^\s@]+\.[^\s@]{2,}/);
  return m ? m[0].trim().toLowerCase() : null;
}

/**
 * Best-effort first-name extraction from the user's own message. Deliberately
 * conservative: we only pull a name from explicit "me llamo / soy / mi nombre
 * es X" patterns so we never mistake a random word for a name. The Lambda only
 * calls this when no name is stored yet.
 */
function extractName(text) {
  const t = String(text || '').trim();
  if (!t) return null;
  // "me llamo Rosa", "soy Rosa Díaz", "mi nombre es Rosa"
  const m = t.match(/\b(?:me llamo|mi nombre es|soy|me dicen)\s+([A-Za-zÁÉÍÓÚÑáéíóúñ]{2,})/i);
  if (m) return capitalize(m[1]);
  // A lone single word that looks like a name (reply to "¿tu nombre?").
  if (/^[A-Za-zÁÉÍÓÚÑáéíóúñ]{2,20}$/.test(t) && !/@/.test(t)) {
    const lower = t.toLowerCase();
    const notNames = new Set(['hola', 'si', 'sí', 'no', 'ok', 'vale', 'gracias', 'claro', 'bien', 'venga']);
    if (!notNames.has(lower)) return capitalize(t);
  }
  return null;
}

function capitalize(w) {
  return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
}

/**
 * True when a message reads as wanting to build/hire something (lead intent),
 * as opposed to just asking about a service. Used to gate the raw-text service
 * fallback so questions like "¿qué es Bedrock?" don't start a lead.
 */
function looksLikeBuildIntent(text) {
  const t = String(text || '').toLowerCase().trim();
  if (!t) return false;
  // Questions are NOT build intent ("¿qué es Bedrock?", "¿cuánto cuesta...?").
  if (/[¿?]/.test(t)) return false;
  if (/^\s*(qu[eé]|cu[aá]l|c[oó]mo|cu[aá]nto|cu[aá]ndo|d[oó]nde|por qu[eé]|qui[eé]n)\b/.test(t)) return false;
  // Otherwise a statement counts as intent: either an explicit build/hire verb,
  // or a short phrase (likely the answer to "¿qué quieres construir?").
  const hasVerb = /\b(quiero|necesito|busco|me interesa|me gustar[ií]a|quisiera|requiero|hagan|h[aá]ganme|constru|desarroll|cotiza|cotizar|propuesta|contratar|me arman|arm[ae]n)\b/.test(t);
  const isShortStatement = t.split(/\s+/).length <= 14;
  return hasVerb || isShortStatement;
}

/**
 * Condense a user message into a short interest phrase (fallback for when Nova
 * doesn't return one). Strips common lead-ins and caps the length.
 */
function shortInterest(text) {
  let t = String(text || '').trim();
  // Drop leading filler like "quiero", "me interesa", "necesito una".
  t = t.replace(/^(?:s[ií],?\s*)?(?:quiero|me interesa|necesito|busco|me gustar[ií]a|quisiera)\s+(?:un|una|el|la|unos|unas)?\s*/i, '');
  t = t.replace(/\s+/g, ' ').trim();
  const words = t.split(' ');
  if (words.length > 12) t = words.slice(0, 12).join(' ');
  return t || null;
}

// ---------------------------------------------------------------------------
// History in session attributes (JSON-encoded, capped)
// ---------------------------------------------------------------------------
function readHistory(event) {
  const raw = event.sessionState?.sessionAttributes?.history;
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function trimHistory(history) {
  // Keep only the last N turns (each turn = user + assistant = 2 entries).
  const max = MAX_HISTORY_TURNS * 2;
  return history.length > max ? history.slice(history.length - max) : history;
}

// ---------------------------------------------------------------------------
// Lex response — always ElicitIntent so the next message returns here with
// our updated session attributes (keeps the conversation on the Lambda).
// ---------------------------------------------------------------------------
function respond(event, intentName, reply, history, extraAttrs = {}) {
  const prev = event.sessionState?.sessionAttributes ?? {};
  const attrs = {
    ...prev,
    ...extraAttrs,
    history: JSON.stringify(trimHistory(history)),
  };

  return {
    sessionState: {
      sessionAttributes: attrs,
      dialogAction: { type: 'ElicitIntent' },
    },
    messages: [{ contentType: 'PlainText', content: reply }],
  };
}

// ---------------------------------------------------------------------------
// Lead persistence
// ---------------------------------------------------------------------------
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || '').trim());
}

/**
 * Snap whatever Nova wrote to one of the canonical service values.
 *
 * Returns null when the input doesn't clearly match a category, so the caller
 * never silently commits an ambiguous/guessed service. Checks are ordered
 * most-specific first, and the IA bucket no longer matches a bare "ia"
 * substring (that used to swallow words like "familia"/"guía" and made
 * "IA en AWS" the de-facto default).
 */
function normalizeServicio(s) {
  const t = String(s || '').toLowerCase().trim();
  if (!t) return null;

  // Exact canonical values pass straight through.
  const canonical = [
    'IA en AWS',
    'Software a medida',
    'Landing pages y sitios',
    'APIs e integraciones',
    'Arquitectura en la nube',
    'Datos y analítica',
  ];
  const exact = canonical.find((c) => c.toLowerCase() === t);
  if (exact) return exact;

  if (/\b(api|apis|integraci[oó]n|integraciones|webhook|conecta)/.test(t)) return 'APIs e integraciones';
  if (/\b(landing|sitio|sitios|p[aá]gina|paginas|p[aá]ginas|web\b)/.test(t)) return 'Landing pages y sitios';
  if (/\b(datos|anal[ií]tica|dashboard|tablero|reporte|reportes|bi)\b/.test(t)) return 'Datos y analítica';
  if (/\b(nube|cloud|aws|infraestructura|arquitectura|migraci[oó]n|servidor|servidores)\b/.test(t)) return 'Arquitectura en la nube';
  if (/\b(inteligencia artificial|chatbot|bot|asistente|lex|bedrock|polly|comprehend|transcribe|rekognition|voz|visi[oó]n|generativa|machine learning)\b/.test(t)) return 'IA en AWS';
  if (/\bia\b/.test(t)) return 'IA en AWS';
  if (/\b(app|aplicaci[oó]n|aplicaciones|software|m[oó]vil|movil|desarrollo|sistema|plataforma|mvp)\b/.test(t)) return 'Software a medida';

  return null; // unknown — caller will keep asking instead of guessing
}

async function saveLead(lead, event) {
  // Rate-limit per email+service so a reload/retry doesn't write duplicates,
  // but a genuinely different service for the same person still goes through.
  const allowed = await passesRateLimit(`${lead.email}|${lead.servicio ?? ''}`);
  if (!allowed) {
    console.log('Lead rate-limited (duplicate), skipping save:', lead.email, lead.servicio);
    return;
  }

  const item = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
    createdAt: new Date().toISOString(),
    nombre: lead.nombre ?? null,
    email: lead.email,
    servicio: lead.servicio ?? null,
    interes: lead.interes ?? null,
    intent: 'ChatLead',
    sessionId: event.sessionId ?? null,
    locale: event.bot?.localeId ?? null,

    // Auto-delete after the retention period (DynamoDB TTL on `ttl`, epoch seconds).
    ttl: Math.floor(Date.now() / 1000) + RETENTION_DAYS * 86400,
  };

  try {
    await ddb.send(new PutCommand({ TableName: TABLE_NAME, Item: item }));
    console.log('Lead saved:', item.id, item.email);
  } catch (err) {
    console.error('DynamoDB put failed:', err);
  }

  if (ses) {
    try {
      await ses.send(
        new SendEmailCommand({
          Source: SES_FROM,
          Destination: { ToAddresses: [SES_TO] },
          ReplyToAddresses: [item.email],
          Message: {
            Subject: { Data: `Nuevo lead (chat): ${item.servicio ?? 'Consulta'} — ${item.nombre ?? ''}` },
            Body: {
              Text: {
                Data: [
                  'Nuevo lead desde el chat de Alti',
                  '',
                  `Nombre:   ${item.nombre ?? '-'}`,
                  `Email:    ${item.email}`,
                  `Servicio: ${item.servicio ?? '-'}`,
                  `Interés:  ${item.interes ?? '-'}`,
                  `Fecha:    ${item.createdAt}`,
                ].join('\n'),
              },
            },
          },
        }),
      );
      console.log('Lead email sent to', SES_TO);
    } catch (err) {
      console.error('SES send failed (lead still saved):', err);
    }
  }
}

// Dedup guard: one lead per email per window, via conditional write + TTL.
const RATE_LIMIT_WINDOW_SECONDS = 300;
async function passesRateLimit(email) {
  const now = Math.floor(Date.now() / 1000);
  const key = `rl#${String(email).trim().toLowerCase()}`;
  try {
    await ddb.send(
      new PutCommand({
        TableName: TABLE_NAME,
        Item: { id: key, ttl: now + RATE_LIMIT_WINDOW_SECONDS, kind: 'ratelimit' },
        ConditionExpression: 'attribute_not_exists(id)',
      }),
    );
    return true;
  } catch (err) {
    if (err?.name === 'ConditionalCheckFailedException') return false;
    console.error('Rate-limit check error (allowing):', err);
    return true;
  }
}
