/**
 * Packages and prices shown on the site. SINGLE place to edit them.
 *
 * Source of truth: the "Precios" section of aws/knowledge-base/altiora-estudio-faq.md,
 * which is what the Alti chatbot quotes. Keep the two in sync so the site and the
 * chat never disagree. All amounts are MXN + IVA, "desde" (starting) prices.
 */
export type PackageIcon = 'landing' | 'web' | 'chatbot' | 'plug' | 'app' | 'cloud';

export interface ServicePackage {
  id: string;
  icon: PackageIcon;
  /** Short name; also the value saved in the contact form's "Servicio" field. */
  name: string;
  /** One line describing the problem it solves. */
  outcome: string;
  includes: string[];
  /** Typical delivery time, as a short phrase. */
  delivery: string;
  /** Starting price in MXN (before IVA). */
  price: number;
  /** Optional recurring starting price per month in MXN. */
  monthly?: number;
}

export const PRICING_NOTE =
  'Precios referenciales en pesos mexicanos + IVA. Normalmente trabajamos con 50% de anticipo y el resto contra entregas. El precio final se confirma en una propuesta después de platicar tu proyecto.';

export const SUPPORT_NOTE = 'Soporte y mantenimiento opcional desde $4,000 MXN al mes. El hosting y los servicios de AWS se facturan aparte, según el consumo real.';

export const PACKAGES: ServicePackage[] = [
  {
    id: 'landing',
    icon: 'landing',
    name: 'Landing page',
    outcome: 'Una página clara que convierte visitas en prospectos.',
    includes: ['Diseño a tu medida', 'Desarrollo responsivo', 'Publicación incluida'],
    delivery: '1 a 2 semanas',
    price: 12000,
  },
  {
    id: 'sitio',
    icon: 'web',
    name: 'Sitio web',
    outcome: 'Presencia profesional en internet para tu negocio.',
    includes: ['Secciones según tu negocio', 'Rápido y optimizado', 'CMS e integraciones según alcance'],
    delivery: '2 a 4 semanas',
    price: 25000,
  },
  {
    id: 'chatbot',
    icon: 'chatbot',
    name: 'Chatbot con IA',
    outcome: 'Atiende a tus clientes 24/7 y captura prospectos.',
    includes: ['Diseño de la conversación', 'Integración con tu sitio web', 'IA generativa se cotiza según volumen'],
    delivery: '4 a 8 semanas',
    price: 35000,
  },
  {
    id: 'integracion',
    icon: 'plug',
    name: 'Integración o API',
    outcome: 'Conecta tus herramientas y elimina trabajo manual.',
    includes: ['Conexión entre tus sistemas', 'Precio por integración', 'Sin reemplazar lo que ya funciona'],
    delivery: 'Según alcance',
    price: 20000,
  },
  {
    id: 'app',
    icon: 'app',
    name: 'App web a medida',
    outcome: 'Un MVP para validar tu idea o digitalizar un proceso.',
    includes: ['Entregas cortas en sprints', 'Módulos y usuarios según alcance', 'Lista para crecer en AWS'],
    delivery: '4 a 8 semanas',
    price: 80000,
  },
  {
    id: 'aws',
    icon: 'cloud',
    name: 'Evaluación de arquitectura AWS',
    outcome: 'Revisa si tu infraestructura es segura, escalable y eficiente.',
    includes: ['Diagnóstico de tu arquitectura actual', 'Recomendaciones priorizadas', 'Migración se cotiza por proyecto'],
    delivery: 'Según alcance',
    price: 18000,
  },
];

/** Options for the contact form's "Servicio" select. */
export const SERVICE_OPTIONS: string[] = [...PACKAGES.map((p) => p.name), 'Otro'];

/** "Desde $12,000 MXN" */
export function formatFromPrice(amount: number): string {
  return `Desde $${new Intl.NumberFormat('es-MX').format(amount)} MXN`;
}

/** First message sent to Alti when a visitor clicks a package. */
export function packageChatMessage(p: ServicePackage): string {
  return `Me interesa el paquete "${p.name}" (${formatFromPrice(p.price)} + IVA). ¿Qué incluye y cómo empezamos?`;
}
