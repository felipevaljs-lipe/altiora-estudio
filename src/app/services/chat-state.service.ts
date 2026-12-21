import { Injectable, computed, signal } from '@angular/core';
import { LexLead } from './lex.service';

export interface ChatMessage {
  role: 'user' | 'bot';
  text: string;
  buttons?: Array<{ text: string; value: string }>;
}

export interface Suggestion {
  label: string;
  message: string;
}

/** Max user messages per session before the chat asks them to email instead. */
const MAX_USER_MESSAGES = 15;

/** Max characters accepted per message (also guards Bedrock input tokens). */
export const MAX_MESSAGE_CHARS = 300;

/**
 * Singleton UI state shared between the hero inline chat and the floating
 * widget. Both components read and write the same signals so the conversation
 * is continuous regardless of which surface the user is looking at.
 *
 * Also enforces a per-session interaction cap. Because AMAZON.QnAIntent calls
 * Amazon Bedrock on each unmatched question, capping how many messages a
 * visitor can send bounds the number (and cost) of model invocations a single
 * session can trigger. This is the client-side half of the guardrails; the
 * per-answer output-token limit is set on the QnAIntent model config in AWS.
 */
@Injectable({ providedIn: 'root' })
export class ChatStateService {
  readonly messages = signal<ChatMessage[]>([
    { role: 'bot', text: '¡Hola! Soy Alti, el asistente de Altiora Estudio. ¿En qué te puedo ayudar?' },
  ]);

  readonly lead = signal<LexLead | null>(null);

  readonly sending = signal(false);

  /** Shared input value so typing in one view carries over to the other. */
  readonly input = signal('');

  /**
   * Shared "open the floating widget panel" flag. The hero chat (on mobile)
   * sets this true to pop the full-screen widget instead of typing in the
   * cramped inline card; the widget's close button sets it false.
   */
  readonly panelOpen = signal(false);

  /**
   * A message queued by another part of the page (CTA, package card, service
   * card). The widget chat sends it as the visitor's first message and clears it.
   */
  readonly pendingMessage = signal<string | null>(null);

  /**
   * Starter chips. `label` is the short text on the button; `message` is the
   * fuller question actually sent, so the bot gets enough context to answer.
   */
  readonly suggestions: Suggestion[] = [
    {
      label: '¿Cuánto cuesta?',
      message:
        '¿Cuánto cuesta un proyecto? Quiero conocer los precios de una landing page, un sitio web, un chatbot con IA y una app a medida.',
    },
    {
      label: 'Quiero un chatbot',
      message:
        'Quiero un chatbot con IA para atender a mis clientes en mi sitio web. ¿Cómo funciona y cuánto tarda?',
    },
    {
      label: 'Necesito una página web',
      message: 'Necesito una página web para mi negocio. ¿Qué opciones tienen y cuánto tardan?',
    },
    {
      label: 'Quiero una app a medida',
      message: 'Quiero desarrollar una aplicación web a medida para mi negocio. ¿Cómo empezamos?',
    },
    {
      label: 'Automatizar procesos',
      message:
        'Quiero automatizar procesos de mi negocio conectando mis herramientas. ¿Qué pueden hacer?',
    },
    {
      label: '¿Cuánto tardan?',
      message: '¿Cuánto tarda cada tipo de proyecto, desde el inicio hasta el lanzamiento?',
    },
    {
      label: '¿Qué servicios ofrecen?',
      message: '¿Qué servicios ofrecen y en qué tipo de negocios les ayudan?',
    },
    {
      label: 'Agendar una llamada',
      message: 'Quiero agendar una llamada con el equipo para platicar mi proyecto.',
    },
  ];

  /** Show the starter chips only before the visitor has said anything. */
  readonly showSuggestions = computed(
    () => this.userMessageCount() === 0 && !this.sending() && !this.limitReached(),
  );

  /** How many messages the visitor has sent this session. */
  readonly userMessageCount = signal(0);

  readonly maxUserMessages = MAX_USER_MESSAGES;
  readonly maxMessageChars = MAX_MESSAGE_CHARS;

  /** True once the visitor hits the per-session message cap. */
  readonly limitReached = computed(() => this.userMessageCount() >= MAX_USER_MESSAGES);

  /** Open the chat panel, optionally sending `message` as the first thing said. */
  openChat(message?: string): void {
    if (message) this.pendingMessage.set(message);
    this.panelOpen.set(true);
  }

  addMessage(msg: ChatMessage): void {
    this.messages.update((m) => [...m, msg]);
  }

  /** Record that the visitor sent a message (for the interaction cap). */
  countUserMessage(): void {
    this.userMessageCount.update((n) => n + 1);
  }

  reset(): void {
    this.messages.set([{ role: 'bot', text: '¡Hola de nuevo! ¿En qué puedo ayudarte?' }]);
    this.lead.set(null);
    this.input.set('');
    this.userMessageCount.set(0);
  }
}
