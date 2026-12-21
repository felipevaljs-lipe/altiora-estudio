/**
 * Product video for the "Míralo en acción" section.
 *
 * To use a real recording, drop the files in /public/videos and set the paths:
 *   mp4:    '/videos/alti-demo.mp4'
 *   webm:   '/videos/alti-demo.webm'   (optional, smaller)
 *   poster: '/videos/alti-demo.jpg'
 * Keep clips short (10 to 20 s), silent, and under about 1.5 MB.
 *
 * While `mp4` and `webm` are empty, the section plays a scripted example
 * conversation instead, so it is never an empty box.
 */
export const DEMO_VIDEO = {
  mp4: '',
  webm: '',
  poster: '',
};

export type ReelStep =
  | { role: 'user' | 'bot'; text: string }
  | { role: 'lead' };

/** Illustrative conversation (not a real client). Shown labelled as an example. */
export const REEL_SCRIPT: ReelStep[] = [
  { role: 'user', text: 'Hola, quiero un chatbot para mi tienda en línea.' },
  { role: 'bot', text: '¡Claro! ¿Cuántos mensajes recibes al día y sobre qué preguntan más?' },
  { role: 'user', text: 'Unos 200. Casi todos preguntan por precios y envíos.' },
  { role: 'bot', text: 'Perfecto. Alti puede responderlos a cualquier hora y avisarte de cada prospecto nuevo.' },
  { role: 'lead' },
];
