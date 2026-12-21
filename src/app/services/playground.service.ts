import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';

export interface PollyResponse {
  audioBase64: string;
  contentType: string;
  voice: string;
}

export interface ComprehendResponse {
  language: string;
  languageConfidence: number | null;
  wordCount: number;
  sentiment: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL' | 'MIXED';
  scores: { Positive: number; Negative: number; Neutral: number; Mixed: number };
  entities: Array<{ text: string; type: string; score: number }>;
  keyPhrases: Array<{ text: string; score: number }>;
}

@Injectable({ providedIn: 'root' })
export class PlaygroundService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.playground.apiUrl;

  get configured(): boolean {
    return !!this.base;
  }

  /** Max characters accepted (mirrors the Lambda's hard cap). */
  readonly maxChars = 500;

  async polly(text: string, voice = 'es'): Promise<PollyResponse> {
    return firstValueFrom(
      this.http.post<PollyResponse>(`${this.base}/playground/polly`, { text, voice }),
    );
  }

  async comprehend(text: string): Promise<ComprehendResponse> {
    return firstValueFrom(
      this.http.post<ComprehendResponse>(`${this.base}/playground/comprehend`, { text }),
    );
  }

  async translateSpeak(text: string, target: string): Promise<TranslateSpeakResponse> {
    return firstValueFrom(
      this.http.post<TranslateSpeakResponse>(`${this.base}/playground/translate-speak`, {
        text,
        target,
      }),
    );
  }

  /** Analyze an image with Amazon Rekognition. `imageBase64` has no data-URL prefix. */
  async rekognition(imageBase64: string): Promise<RekognitionResponse> {
    return firstValueFrom(
      this.http.post<RekognitionResponse>(`${this.base}/playground/rekognition`, { imageBase64 }),
    );
  }

  /** Analyze the built-in royalty-free sample image (fetched server-side). */
  async rekognitionSample(): Promise<RekognitionResponse> {
    return firstValueFrom(
      this.http.post<RekognitionResponse>(`${this.base}/playground/rekognition`, { sample: true }),
    );
  }
}

export interface RekognitionLabel {
  name: string;
  confidence: number;
  categories: string[];
  instances: number;
}

export interface RekognitionEmotion {
  type: string;
  confidence: number;
}

export interface RekognitionFace {
  ageLow: number | null;
  ageHigh: number | null;
  gender: string | null;
  genderConfidence: number;
  smile: boolean;
  eyeglasses: boolean;
  sunglasses: boolean;
  beard: boolean;
  eyesOpen: boolean;
  emotion: string | null;
  emotionConfidence: number;
  emotions: RekognitionEmotion[];
}

export interface RekognitionColor {
  hex: string;
  name: string | null;
  pct: number;
}

export interface RekognitionResponse {
  labels: RekognitionLabel[];
  dominantColors: RekognitionColor[];
  quality: { brightness: number | null; sharpness: number | null; contrast: number | null };
  faceCount: number;
  faces: RekognitionFace[];
  textLines: Array<{ text: string; confidence: number }>;
  moderation: Array<{ name: string; confidence: number }>;
}

export interface TranslateSpeakResponse {
  translated: string;
  audioBase64: string;
  contentType: string;
  voice: string;
  targetLang: string;
  targetLabel: string;
}
