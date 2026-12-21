import { Component, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { WaveformDirective } from '../../directives/waveform.directive';
import {
  ComprehendResponse,
  PlaygroundService,
  RekognitionResponse,
} from '../../services/playground.service';

/** Base64 adds ~33%, and Lambda rejects request bodies over 6 MB, so cap at 4 MB. */
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

type Tab = 'rekognition' | 'translate' | 'polly' | 'comprehend';

@Component({
  selector: 'en-playground',
  imports: [RouterLink, WaveformDirective],
  templateUrl: './playground.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './playground.css',
})
export class Playground {
  private readonly pg = inject(PlaygroundService);
  private readonly route = inject(ActivatedRoute);

  protected get configured(): boolean { return this.pg.configured; }
  protected readonly maxChars = this.pg.maxChars;

  // ── Tabs (Rekognition is first + default) ───────────────────────────────
  protected readonly tabs: Array<{ id: Tab; label: string; icon: string }> = [
    { id: 'rekognition', label: 'Visión', icon: '👁️' },
    { id: 'translate', label: 'Traducción', icon: '🌐' },
    { id: 'polly', label: 'Voz', icon: '🔊' },
    { id: 'comprehend', label: 'Análisis', icon: '🧠' },
  ];
  protected readonly activeTab = signal<Tab>(this.initialTab());

  /** Open the tab requested via `?demo=` (e.g. from a service card). */
  private initialTab(): Tab {
    const q = this.route.snapshot.queryParamMap.get('demo');
    return this.tabs.some((t) => t.id === q) ? (q as Tab) : 'rekognition';
  }

  // ── Rekognition (image analysis) ────────────────────────────────────────
  /** Preview URL of the sample image (also shown before analyzing it). */
  private readonly rekSampleUrl =
    'https://images.unsplash.com/photo-1543269865-cbf427effbad?w=1080&q=80&fm=jpg';
  /** The image being analyzed, as a data URL (for preview) + bare base64 (for the API). */
  protected readonly rekImageUrl = signal<string | null>(null);
  private rekImageB64: string | null = null;
  protected readonly rekLoading = signal(false);
  protected readonly rekError = signal<string | null>(null);
  protected readonly rekResult = signal<RekognitionResponse | null>(null);

  /** Handle a file chosen from the <input type="file">. */
  protected onRekFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      this.rekError.set('Sube un archivo de imagen (JPG o PNG).');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      this.rekError.set('La imagen es muy grande (máx. 4 MB).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => this.setRekImage(String(reader.result ?? ''));
    reader.readAsDataURL(file);
  }

  private setRekImage(dataUrl: string): void {
    this.rekImageUrl.set(dataUrl);
    this.rekImageB64 = dataUrl.replace(/^data:image\/[a-z]+;base64,/i, '');
    this.rekResult.set(null);
    this.rekError.set(null);
  }

  protected async analyzeImage(): Promise<void> {
    if (!this.rekImageB64 || this.rekLoading()) return;
    this.rekLoading.set(true);
    this.rekError.set(null);
    this.rekResult.set(null);
    try {
      this.rekResult.set(await this.pg.rekognition(this.rekImageB64));
    } catch {
      this.rekError.set('No se pudo analizar la imagen. Intenta de nuevo.');
    } finally {
      this.rekLoading.set(false);
    }
  }

  /** Analyze the built-in royalty-free sample (fetched + analyzed server-side). */
  protected async tryRekSample(): Promise<void> {
    if (this.rekLoading()) return;
    this.rekImageUrl.set(this.rekSampleUrl); // show what we're analyzing
    this.rekImageB64 = null; // sample bytes live on the server, not here
    this.rekLoading.set(true);
    this.rekError.set(null);
    this.rekResult.set(null);
    try {
      this.rekResult.set(await this.pg.rekognitionSample());
    } catch {
      this.rekError.set('No se pudo analizar la imagen de ejemplo. Intenta de nuevo.');
    } finally {
      this.rekLoading.set(false);
    }
  }

  /** Spanish-friendly label for Rekognition quality metrics (0–100). */
  protected qualityPct(n: number | null): string {
    return n == null ? '—' : `${Math.round(n)}%`;
  }

  /** Round a 0..1 score to a percentage string. */
  protected emotionPct(n: number): string {
    return `${Math.round(n * 100)}%`;
  }

  /** Human-readable Spanish label for a Rekognition emotion code. */
  protected emotionLabel(code: string | null): string {
    const map: Record<string, string> = {
      HAPPY: 'Feliz', SAD: 'Triste', ANGRY: 'Enojado', CONFUSED: 'Confundido',
      DISGUSTED: 'Disgustado', SURPRISED: 'Sorprendido', CALM: 'Tranquilo',
      FEAR: 'Con miedo', UNKNOWN: 'Desconocido',
    };
    return map[code ?? 'UNKNOWN'] ?? (code ?? '—');
  }

  protected genderLabel(code: string | null): string {
    return code === 'Male' ? 'Hombre' : code === 'Female' ? 'Mujer' : '—';
  }

  // Quantum-physics sample snippets (labeled, picked from a dropdown).
  protected readonly pollySamples = [
    { label: 'Superposición', text: 'En la superposición cuántica, una partícula existe en varios estados a la vez hasta que la observamos.' },
    { label: 'Doble rendija', text: 'El experimento de la doble rendija demuestra la dualidad onda-partícula de la materia.' },
    { label: 'Niels Bohr', text: 'Niels Bohr propuso que los electrones ocupan niveles de energía definidos alrededor del núcleo.' },
  ];
  protected readonly compSamples = [
    { label: 'Conversación (positiva)', text: 'Ana: ¿Viste el documental sobre el entrelazamiento cuántico? Carlos: ¡Sí! Me voló la cabeza, Einstein lo llamaba "acción fantasmal a distancia". Ana: Justo eso, me encantó.' },
    { label: 'Post en redes (frustrado)', text: 'Publiqué sobre el gato de Schrödinger y la gente se confundió muchísimo 😅. Honestamente la superposición es frustrante, nadie en los comentarios la entendió.' },
    { label: 'Reseña (negativa)', text: 'Qué decepción el supuesto experto en física cuántica. Explicó pésimo la doble rendija, perdí mi tiempo y mi dinero en ese curso. No lo recomiendo para nada.' },
    { label: 'Italiano', text: 'Che meraviglia la conferenza sulla meccanica quantistica! Niels Bohr era un genio assoluto, mi è piaciuta tantissimo la spiegazione della sovrapposizione.' },
    { label: 'Inglés', text: "Just watched a talk by a physicist at MIT about the double-slit experiment. Mind-blowing how observation changes the result. Niels Bohr was right all along!" },
  ];

  // ── Polly (text to speech) ──────────────────────────────────────────────
  protected readonly pollyText = signal(
    'En la superposición cuántica, una partícula existe en varios estados a la vez hasta que la observamos.',
  );
  protected readonly pollyLoading = signal(false);
  protected readonly pollyError = signal<string | null>(null);
  protected readonly audioUrl = signal<string | null>(null);
  /** 'female' (Lucia) or 'male' (Sergio). */
  protected readonly voice = signal<'female' | 'male'>('female');

  protected async speak(): Promise<void> {
    const text = this.pollyText().trim();
    if (!text || this.pollyLoading()) return;
    this.pollyLoading.set(true);
    this.pollyError.set(null);
    this.audioUrl.set(null);
    try {
      const res = await this.pg.polly(text, this.voice());
      // Build a playable data URL from the base64 MP3.
      this.audioUrl.set(`data:${res.contentType};base64,${res.audioBase64}`);
    } catch {
      this.pollyError.set('No se pudo generar el audio. Intenta de nuevo.');
    } finally {
      this.pollyLoading.set(false);
    }
  }

  // ── Comprehend (text analysis) ──────────────────────────────────────────
  protected readonly compText = signal(
    'Ana: ¿Viste el documental sobre el entrelazamiento cuántico? Carlos: ¡Sí! Me voló la cabeza, Einstein lo llamaba "acción fantasmal a distancia". Ana: Justo eso, me encantó.',
  );
  protected readonly compLoading = signal(false);
  protected readonly compError = signal<string | null>(null);
  protected readonly compResult = signal<ComprehendResponse | null>(null);

  protected async analyze(): Promise<void> {
    const text = this.compText().trim();
    if (!text || this.compLoading()) return;
    this.compLoading.set(true);
    this.compError.set(null);
    this.compResult.set(null);
    try {
      this.compResult.set(await this.pg.comprehend(text));
    } catch {
      this.compError.set('No se pudo analizar el texto. Intenta de nuevo.');
    } finally {
      this.compLoading.set(false);
    }
  }

  protected readonly sentimentLabel = computed(() => {
    const s = this.compResult()?.sentiment;
    return (
      {
        POSITIVE: 'Positivo',
        NEGATIVE: 'Negativo',
        NEUTRAL: 'Neutral',
        MIXED: 'Mixto',
      }[s ?? 'NEUTRAL'] ?? 'Neutral'
    );
  });

  // ── Translate + voice ───────────────────────────────────────────────────
  protected readonly targetLangs = [
    { code: 'en', label: 'Inglés' },
    { code: 'fr', label: 'Francés' },
    { code: 'it', label: 'Italiano' },
    { code: 'pt', label: 'Portugués' },
    { code: 'de', label: 'Alemán' },
  ];
  protected readonly trText = signal(
    'En Altiora Estudio construimos inteligencia artificial que impulsa tu negocio.',
  );
  /** Currently active target language (null = none translated yet). */
  protected readonly trTarget = signal<string | null>(null);
  protected readonly trLoading = signal(false);
  protected readonly trError = signal<string | null>(null);
  protected readonly trResult = signal<{ translated: string; audioUrl: string; label: string } | null>(null);

  protected readonly trSamples = [
    { label: 'Altiora', text: 'En Altiora Estudio construimos inteligencia artificial que impulsa tu negocio.' },
    { label: 'Entrelazamiento', text: 'El entrelazamiento cuántico conecta dos partículas sin importar la distancia.' },
    { label: 'Agendar llamada', text: 'Hola, ¿te gustaría agendar una llamada para conocer nuestros servicios?' },
  ];

  /** Clicking a language chip translates + speaks immediately (option a). */
  protected async pickLang(code: string): Promise<void> {
    const text = this.trText().trim();
    if (!text || this.trLoading()) return;
    this.trTarget.set(code);
    this.trLoading.set(true);
    this.trError.set(null);
    this.trResult.set(null);
    try {
      const res = await this.pg.translateSpeak(text, code);
      this.trResult.set({
        translated: res.translated,
        audioUrl: `data:${res.contentType};base64,${res.audioBase64}`,
        label: res.targetLabel,
      });
    } catch {
      this.trError.set('No se pudo traducir. Intenta de nuevo.');
    } finally {
      this.trLoading.set(false);
    }
  }

  /** When the Spanish text is edited, clear the stale translation. */
  protected onTrTextChange(v: string): void {
    this.trText.set(v);
    this.trResult.set(null);
    this.trTarget.set(null);
  }

  protected pct(n: number | undefined): string {
    return `${Math.round((n ?? 0) * 100)}%`;
  }

  /** Human-readable language name from the ISO code Comprehend returns. */
  protected langName(code: string | undefined): string {
    const map: Record<string, string> = {
      es: 'Español', en: 'Inglés', fr: 'Francés', de: 'Alemán',
      it: 'Italiano', pt: 'Portugués',
    };
    return map[code ?? ''] ?? (code ?? '—').toUpperCase();
  }

  /** Sentiment score rows for the breakdown bars, sorted high→low. */
  protected scoreRows(): Array<{ label: string; key: string; value: number }> {
    const s = this.compResult()?.scores;
    if (!s) return [];
    return [
      { label: 'Positivo', key: 'positive', value: s.Positive },
      { label: 'Negativo', key: 'negative', value: s.Negative },
      { label: 'Neutral', key: 'neutral', value: s.Neutral },
      { label: 'Mixto', key: 'mixed', value: s.Mixed },
    ].sort((a, b) => b.value - a.value);
  }
}
