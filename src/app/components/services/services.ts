import { Component, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { ChatStateService } from '../../services/chat-state.service';
import { RevealDirective } from '../../directives/reveal.directive';
import { TiltDirective } from '../../directives/tilt.directive';

type Category = 'ia' | 'sw';
type Filter = 'all' | Category;
type Icon =
  | 'lex'
  | 'bedrock'
  | 'polly'
  | 'transcribe'
  | 'rekognition'
  | 'comprehend'
  | 'code'
  | 'cloud'
  | 'plug'
  | 'analytics';

type DemoTab = 'rekognition' | 'translate' | 'polly' | 'comprehend';

interface Service {
  icon: Icon;
  category: Category;
  title: string;
  desc: string;
  /** Small badge: the AWS product for AI cards, "Software" otherwise. */
  tag: string;
  /** When set, the card links to this live demo tab in the playground. */
  demo?: DemoTab;
}

interface FilterTab {
  id: Filter;
  label: string;
}

@Component({
  selector: 'en-services',
  imports: [RevealDirective, TiltDirective],
  templateUrl: './services.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './services.css',
})
export class Services {
  protected readonly filters: FilterTab[] = [
    { id: 'all', label: 'Todos' },
    { id: 'ia', label: 'IA en AWS' },
    { id: 'sw', label: 'Software' },
  ];

  private readonly router = inject(Router);
  private readonly chat = inject(ChatStateService);

  protected readonly active = signal<Filter>('all');

  protected openDemo(s: Service): void {
    if (s.demo) {
      this.router.navigate(['/playground'], { queryParams: { demo: s.demo } });
    } else {
      this.chat.openChat(`Quiero saber más sobre: ${s.title}`);
    }
  }

  /** Fixed order: live demos first, so visitors can try before they read. */
  protected readonly services: Service[] = [
    {
      icon: 'rekognition',
      category: 'ia',
      title: 'Analiza imágenes automáticamente',
      desc: 'Detecta objetos, texto y rostros en fotos y video, sin revisión manual.',
      tag: 'Amazon Rekognition',
      demo: 'rekognition',
    },
    {
      icon: 'polly',
      category: 'ia',
      title: 'Dale voz a tu negocio',
      desc: 'Voces realistas en español para apps, avisos y contenido accesible.',
      tag: 'Amazon Polly',
      demo: 'polly',
    },
    {
      icon: 'comprehend',
      category: 'ia',
      title: 'Entiende lo que dicen tus clientes',
      desc: 'Mide sentimiento y detecta temas en reseñas, correos y mensajes.',
      tag: 'Amazon Comprehend',
      demo: 'comprehend',
    },
    {
      icon: 'lex',
      category: 'ia',
      title: 'Atiende clientes 24/7',
      desc: 'Chatbots que responden preguntas y capturan prospectos a cualquier hora.',
      tag: 'Amazon Lex',
    },
    {
      icon: 'bedrock',
      category: 'ia',
      title: 'IA generativa en tus productos',
      desc: 'Asistentes y automatizaciones con modelos de lenguaje, integrados a tu operación.',
      tag: 'Amazon Bedrock',
    },
    {
      icon: 'transcribe',
      category: 'ia',
      title: 'Convierte llamadas y audios en texto',
      desc: 'Transcripción en tiempo real para notas, minutas y subtítulos.',
      tag: 'Amazon Transcribe',
    },
    {
      icon: 'code',
      category: 'sw',
      title: 'Software hecho a tu medida',
      desc: 'Aplicaciones web y móviles diseñadas y construidas para tu negocio.',
      tag: 'Software',
    },
    {
      icon: 'cloud',
      category: 'sw',
      title: 'Infraestructura lista para crecer',
      desc: 'Arquitectura en AWS escalable, segura y con costos bajo control.',
      tag: 'Software',
    },
    {
      icon: 'plug',
      category: 'sw',
      title: 'Conecta tus herramientas',
      desc: 'Integraciones y APIs que unen tus sistemas, datos y procesos en un solo flujo.',
      tag: 'Software',
    },
  ];

  protected readonly visible = computed<Service[]>(() => {
    const f = this.active();
    return f === 'all' ? this.services : this.services.filter((s) => s.category === f);
  });
}
