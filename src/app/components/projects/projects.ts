import { Component, ChangeDetectionStrategy } from '@angular/core';
import { RevealDirective } from '../../directives/reveal.directive';
import { TiltDirective } from '../../directives/tilt.directive';

interface Project {
  name: string;
  /** Square logo. Used when there is no `cover`. */
  logo?: string;
  /** 16:9 cover image, shown instead of the logo. */
  cover?: string;
  coverAlt?: string;
  /** Small pill next to the tagline, e.g. "Demo". */
  badge?: string;
  url: string;
  urlLabel: string;
  tagline: string;
  desc: string;
  tags: string[];
}

@Component({
  selector: 'en-projects',
  imports: [RevealDirective, TiltDirective],
  templateUrl: './projects.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './projects.css',
})
export class Projects {
  protected readonly projects: Project[] = [
    {
      name: 'Altiora Helpdesk',
      cover: '/helpdesk-cover.webp',
      coverAlt:
        'Ilustración de Altiora Helpdesk clasificando una solicitud por urgencia, sentimiento y tipo',
      badge: 'Demo',
      url: 'https://d2uqut7uy77f0i.cloudfront.net',
      urlLabel: 'Ver proyecto',
      tagline: 'Soporte con IA',
      desc: 'Clasifica cada solicitud por urgencia, sentimiento y tipo, y sugiere la respuesta para que tu equipo atienda más rápido.',
      tags: ['IA', 'Amazon Bedrock', 'AWS'],
    },
    {
      name: 'Mejores Tasas',
      logo: '/mejorestasas-logo.png',
      url: 'https://mejorestasas.com.mx',
      urlLabel: 'mejorestasas.com.mx',
      tagline: 'Comparador de tasas financieras',
      desc: 'Plataforma que ayuda a las personas a encontrar y comparar las mejores tasas del mercado, con una experiencia clara y rápida.',
      tags: ['Desarrollo web', 'Diseño de producto', 'AWS'],
    },
  ];
}
