import { Component, HostListener, computed, signal, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MagneticDirective } from '../../directives/magnetic.directive';

interface NavLink {
  label: string;
  href: string;
}

@Component({
  selector: 'en-header',
  imports: [RouterLink, MagneticDirective],
  templateUrl: './header.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './header.css',
})
export class Header {
  private readonly scrolled = signal(false);
  protected readonly menuOpen = signal(false);
  protected readonly scrolledSig = computed(() => this.scrolled());

  protected readonly links: NavLink[] = [
    { label: 'Servicios', href: '#servicios' },
    { label: 'Paquetes', href: '#paquetes' },
    { label: 'Enfoque', href: '#enfoque' },
    { label: 'Preguntas', href: '#preguntas' }
  ];

  @HostListener('window:scroll')
  protected onScroll(): void {
    this.scrolled.set(window.scrollY > 24);
  }

  protected toggleMenu(): void {
    this.menuOpen.update((open) => !open);
  }

  protected closeMenu(): void {
    this.menuOpen.set(false);
  }
}
