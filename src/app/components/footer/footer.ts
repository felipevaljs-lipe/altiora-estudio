import { Component, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';

interface FooterCol {
  title: string;
  links: { label: string; href: string }[];
}

@Component({
  selector: 'en-footer',
  imports: [RouterLink],
  templateUrl: './footer.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './footer.css',
})
export class Footer {
  protected readonly year = new Date().getFullYear();

  protected readonly email = 'hola@altioraestudio.com';

  protected readonly columns: FooterCol[] = [
    {
      title: 'Servicios',
      links: [
        { label: 'Qué hacemos', href: '#servicios' },
        { label: 'Paquetes y precios', href: '#paquetes' },
        { label: 'Proyectos', href: '#proyectos' },
      ],
    },
    {
      title: 'Estudio',
      links: [
        { label: 'Enfoque', href: '#enfoque' },
        { label: 'Preguntas', href: '#preguntas' },
        { label: 'Contacto', href: '#contacto' },
      ],
    },
  ];
}
