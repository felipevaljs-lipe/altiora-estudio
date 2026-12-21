import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./components/home/home').then((m) => m.Home),
  },
  {
    path: 'playground',
    loadComponent: () => import('./components/playground/playground').then((m) => m.Playground),
    title: 'Playground · Altiora Estudio',
  },
  {
    // Contact links from other Altiora products: /contacto#mensaje=…&tipo=…
    path: 'contacto',
    loadComponent: () => import('./components/home/home').then((m) => m.Home),
    data: { openContact: true },
    title: 'Contacto · Altiora Estudio',
  },
  {
    path: 'privacidad',
    loadComponent: () => import('./components/privacy/privacy').then((m) => m.Privacy),
    title: 'Aviso de privacidad · Altiora Estudio',
  },
  { path: '**', redirectTo: '' },
];
