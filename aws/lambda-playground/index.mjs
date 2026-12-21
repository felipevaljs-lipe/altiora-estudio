// ---------------------------------------------------------------------------
// Altiora Estudio — Playground proxy
//
// Fronts Amazon Rekognition (image analysis), Polly (text-to-speech),
// Comprehend (text analysis) and Translate for the public /playground page.
// The browser NEVER calls AWS directly — it posts here, through a throttled
// API Gateway. Inputs are capped so each call stays cheap, and the API has
// per-route rate limits configured in setup-playground.sh (HTTP APIs have no
// daily quota, so keep those limits low).
//
// Routes (API Gateway):
//   POST /playground/rekognition    { imageBase64 } -> { labels, faceCount, faces }
//   POST /playground/polly          { text, voice? } -> { audioBase64, contentType }
//   POST /playground/comprehend     { text }         -> { language, sentiment, scores, entities }
//   POST /playground/translate-speak{ text, target } -> { translated, audioBase64, ... }
//
// Runtime: Node.js 20.x (ESM). Bundled AWS SDK v3.
// ---------------------------------------------------------------------------

import { PollyClient, SynthesizeSpeechCommand } from '@aws-sdk/client-polly';
import {
  ComprehendClient,
  DetectSentimentCommand,
  DetectEntitiesCommand,
  DetectKeyPhrasesCommand,
  DetectDominantLanguageCommand,
} from '@aws-sdk/client-comprehend';
import { TranslateClient, TranslateTextCommand } from '@aws-sdk/client-translate';
import {
  RekognitionClient,
  DetectLabelsCommand,
  DetectFacesCommand,
  DetectTextCommand,
  DetectModerationLabelsCommand,
} from '@aws-sdk/client-rekognition';

const REGION = process.env.AWS_REGION || 'us-east-1';
const MAX_TEXT = 500; // hard input cap (chars) — bounds cost per call
// Hard cap on uploaded image size (base64 chars) — ~5 MB decoded. Rekognition
// accepts up to 5 MB for raw bytes; this bounds cost and payload size.
const MAX_IMAGE_B64 = 7_000_000;

const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '*')
  .split(',').map((o) => o.trim()).filter(Boolean);

// Comprehend supports a fixed set of languages for sentiment/entities.
const COMPREHEND_LANGS = new Set(['es', 'en', 'fr', 'de', 'it', 'pt']);

// Spanish Polly voices (neural). female=Lucia, male=Sergio (both es-ES neural).
const VOICES = { female: 'Lucia', male: 'Sergio' };
const DEFAULT_VOICE = 'female';

// Target languages for Translate+Polly: Translate code -> a neural Polly voice.
const TARGET_LANGS = {
  en: { label: 'Inglés', voice: 'Joanna' },
  fr: { label: 'Francés', voice: 'Lea' },
  it: { label: 'Italiano', voice: 'Bianca' },
  pt: { label: 'Portugués', voice: 'Camila' },
  de: { label: 'Alemán', voice: 'Vicki' },
};

const polly = new PollyClient({ region: REGION });
const comprehend = new ComprehendClient({ region: REGION });
const translate = new TranslateClient({ region: REGION });
const rekognition = new RekognitionClient({ region: REGION });

function pickOrigin(event) {
  if (ALLOWED_ORIGINS.includes('*')) return '*';
  const h = event?.headers ?? {};
  const origin = h.origin || h.Origin || '';
  return ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
}

function response(statusCode, body, origin = '*') {
  return {
    statusCode,
    headers: {
      'content-type': 'application/json',
      'access-control-allow-origin': origin,
      'access-control-allow-headers': 'content-type',
      'access-control-allow-methods': 'POST,OPTIONS',
      'vary': 'Origin',
    },
    body: JSON.stringify(body),
  };
}

function cleanText(v) {
  return String(v ?? '').trim().slice(0, MAX_TEXT);
}

async function streamToBase64(stream) {
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks).toString('base64');
}

export const handler = async (event) => {
  const origin = pickOrigin(event);
  const method = event.requestContext?.http?.method || event.httpMethod || 'POST';
  const path = event.requestContext?.http?.path || event.rawPath || '';

  if (method === 'OPTIONS') return response(204, {}, origin);
  if (method !== 'POST') return response(405, { error: 'Método no permitido' }, origin);

  let data;
  try {
    data = JSON.parse(event.body || '{}');
  } catch {
    return response(400, { error: 'Cuerpo inválido' }, origin);
  }

  try {
    // Image route (Rekognition) — takes a base64 image, not text.
    if (path.endsWith('/rekognition')) {
      return await handleRekognition(data, origin);
    }

    // Text routes — all require a non-empty text field.
    const text = cleanText(data.text);
    if (!text) return response(400, { error: 'Escribe algo de texto.' }, origin);

    if (path.endsWith('/polly')) {
      return await handlePolly(text, data.voice, origin);
    }
    if (path.endsWith('/comprehend')) {
      return await handleComprehend(text, origin);
    }
    if (path.endsWith('/translate-speak')) {
      return await handleTranslateSpeak(text, data.target, origin);
    }
    return response(404, { error: 'Ruta no encontrada' }, origin);
  } catch (err) {
    console.error('Playground error:', err);
    return response(500, { error: 'No se pudo procesar. Intenta de nuevo.' }, origin);
  }
};

async function handlePolly(text, voice, origin) {
  const voiceId = VOICES[voice] || VOICES[DEFAULT_VOICE];
  const res = await polly.send(
    new SynthesizeSpeechCommand({
      Text: text,
      OutputFormat: 'mp3',
      VoiceId: voiceId,
      Engine: 'neural',
    }),
  );
  const audioBase64 = await streamToBase64(res.AudioStream);
  return response(200, { audioBase64, contentType: 'audio/mpeg', voice: voiceId }, origin);
}

/**
 * Translate Spanish text to a target language, then speak the translation with
 * a Polly voice for that language. Returns the translated text + audio.
 */
async function handleTranslateSpeak(text, target, origin) {
  const lang = TARGET_LANGS[target] ? target : 'en';
  const { voice, label } = TARGET_LANGS[lang];

  // 1) Spanish → target
  const tr = await translate.send(
    new TranslateTextCommand({
      Text: text,
      SourceLanguageCode: 'es',
      TargetLanguageCode: lang,
    }),
  );
  const translated = (tr.TranslatedText || '').slice(0, MAX_TEXT);

  // 2) Speak the translation (neural voice for that language)
  const speech = await polly.send(
    new SynthesizeSpeechCommand({
      Text: translated,
      OutputFormat: 'mp3',
      VoiceId: voice,
      Engine: 'neural',
    }),
  );
  const audioBase64 = await streamToBase64(speech.AudioStream);

  return response(
    200,
    { translated, audioBase64, contentType: 'audio/mpeg', voice, targetLang: lang, targetLabel: label },
    origin,
  );
}

async function handleComprehend(text, origin) {
  // 1) Detect the dominant language, then use it (if supported) for the rest.
  const langRes = await comprehend.send(new DetectDominantLanguageCommand({ Text: text }));
  const top = (langRes.Languages ?? []).sort((a, b) => (b.Score ?? 0) - (a.Score ?? 0))[0];
  const langCode = top?.LanguageCode?.split('-')[0] || 'es';
  const useLang = COMPREHEND_LANGS.has(langCode) ? langCode : 'es';

  const [sentiment, entities, keyPhrases] = await Promise.all([
    comprehend.send(new DetectSentimentCommand({ Text: text, LanguageCode: useLang })),
    comprehend.send(new DetectEntitiesCommand({ Text: text, LanguageCode: useLang })),
    comprehend.send(new DetectKeyPhrasesCommand({ Text: text, LanguageCode: useLang })),
  ]);

  // Language confidence (how sure Comprehend is about the detected language).
  const langConfidence = top?.Score ?? null;

  return response(
    200,
    {
      language: langCode,
      languageConfidence: langConfidence,
      wordCount: text.trim().split(/\s+/).length,
      sentiment: sentiment.Sentiment, // POSITIVE | NEGATIVE | NEUTRAL | MIXED
      scores: sentiment.SentimentScore, // { Positive, Negative, Neutral, Mixed }
      entities: (entities.Entities ?? [])
        .filter((e) => (e.Score ?? 0) > 0.5)
        .slice(0, 12)
        .map((e) => ({ text: e.Text, type: e.Type, score: e.Score })),
      keyPhrases: (keyPhrases.KeyPhrases ?? [])
        .filter((k) => (k.Score ?? 0) > 0.5)
        .slice(0, 8)
        .map((k) => ({ text: k.Text, score: k.Score })),
    },
    origin,
  );
}

// A royalty-free sample image (Unsplash) with people, objects and context so
// every metric lights up. Fetched server-side when the client asks for the
// sample, so nothing copyrighted is bundled in the app.
const REK_SAMPLE_URL =
  'https://images.unsplash.com/photo-1543269865-cbf427effbad?w=1080&q=80&fm=jpg';

/**
 * Amazon Rekognition on an image: labels (objects/scenes) + image properties
 * (dominant colors, brightness, sharpness — free with DetectLabels), faces
 * with FULL emotion breakdown and attributes, text in the image (OCR), and
 * content moderation. Input is `{ imageBase64 }` or `{ sample: true }`.
 */
async function handleRekognition(data, origin) {
  let bytes;

  if (data?.sample) {
    // Fetch the royalty-free sample server-side.
    try {
      const res = await fetch(REK_SAMPLE_URL);
      if (!res.ok) throw new Error(`sample fetch ${res.status}`);
      bytes = Buffer.from(await res.arrayBuffer());
    } catch (err) {
      console.error('Sample image fetch failed:', err);
      return response(502, { error: 'No se pudo cargar la imagen de ejemplo.' }, origin);
    }
  } else {
    const b64 = String(data?.imageBase64 ?? '').replace(/^data:image\/[a-z]+;base64,/i, '').trim();
    if (!b64) return response(400, { error: 'Sube una imagen primero.' }, origin);
    if (b64.length > MAX_IMAGE_B64) {
      return response(413, { error: 'La imagen es muy grande (máx. ~5 MB).' }, origin);
    }
    try {
      bytes = Buffer.from(b64, 'base64');
    } catch {
      return response(400, { error: 'Imagen inválida.' }, origin);
    }
  }

  const img = { Bytes: bytes };

  // Run everything in parallel. Each secondary call fails soft so one weak
  // result never sinks the whole response — labels are the primary payload.
  const soft = (p, fallback) => p.catch((err) => { console.error('Rekognition sub-call failed:', err); return fallback; });

  const [labelsRes, facesRes, textRes, modRes] = await Promise.all([
    rekognition.send(
      new DetectLabelsCommand({
        Image: img,
        MaxLabels: 12,
        MinConfidence: 70,
        // IMAGE_PROPERTIES (dominant colors, brightness, sharpness) is free
        // with the DetectLabels call — no extra charge.
        Features: ['GENERAL_LABELS', 'IMAGE_PROPERTIES'],
      }),
    ),
    soft(rekognition.send(new DetectFacesCommand({ Image: img, Attributes: ['ALL'] })), { FaceDetails: [] }),
    soft(rekognition.send(new DetectTextCommand({ Image: img })), { TextDetections: [] }),
    soft(rekognition.send(new DetectModerationLabelsCommand({ Image: img, MinConfidence: 60 })), { ModerationLabels: [] }),
  ]);

  const labels = (labelsRes.Labels ?? [])
    .slice(0, 12)
    .map((l) => ({
      name: l.Name,
      confidence: (l.Confidence ?? 0) / 100,
      categories: (l.Categories ?? []).map((c) => c.Name).filter(Boolean),
      instances: (l.Instances ?? []).length, // how many of this object were located
    }));

  // Image properties: dominant colors + quality (brightness/sharpness/contrast).
  const ip = labelsRes.ImageProperties ?? {};
  const dominantColors = (ip.DominantColors ?? [])
    .slice(0, 6)
    .map((c) => ({
      hex: c.HexCode ? `#${String(c.HexCode).replace(/^#/, '')}` : null,
      name: c.SimplifiedColor || c.CSSColor || null,
      pct: (c.PixelPercent ?? 0) / 100,
    }))
    .filter((c) => c.hex);
  const quality = {
    brightness: ip.Quality?.Brightness ?? null, // 0..100
    sharpness: ip.Quality?.Sharpness ?? null,
    contrast: ip.Quality?.Contrast ?? null,
  };

  const faces = (facesRes.FaceDetails ?? []).map((f) => {
    const emotions = (f.Emotions ?? [])
      .sort((a, b) => (b.Confidence ?? 0) - (a.Confidence ?? 0))
      .map((e) => ({ type: e.Type, confidence: (e.Confidence ?? 0) / 100 }));
    return {
      ageLow: f.AgeRange?.Low ?? null,
      ageHigh: f.AgeRange?.High ?? null,
      gender: f.Gender?.Value ?? null,
      genderConfidence: (f.Gender?.Confidence ?? 0) / 100,
      smile: Boolean(f.Smile?.Value),
      eyeglasses: Boolean(f.Eyeglasses?.Value),
      sunglasses: Boolean(f.Sunglasses?.Value),
      beard: Boolean(f.Beard?.Value),
      eyesOpen: Boolean(f.EyesOpen?.Value),
      emotion: emotions[0]?.type ?? null,
      emotionConfidence: emotions[0]?.confidence ?? 0,
      emotions, // full breakdown for the top face UI
    };
  });

  // Text lines detected in the image (OCR).
  const textLines = (textRes.TextDetections ?? [])
    .filter((t) => t.Type === 'LINE' && (t.Confidence ?? 0) > 80)
    .slice(0, 8)
    .map((t) => ({ text: t.DetectedText, confidence: (t.Confidence ?? 0) / 100 }));

  // Moderation: safe unless Rekognition flags something.
  const moderation = (modRes.ModerationLabels ?? [])
    .filter((m) => m.Name)
    .slice(0, 5)
    .map((m) => ({ name: m.Name, confidence: (m.Confidence ?? 0) / 100 }));

  return response(
    200,
    {
      labels,
      dominantColors,
      quality,
      faceCount: faces.length,
      faces,
      textLines,
      moderation, // empty array = safe
    },
    origin,
  );
}
