/**
 * Details the privacy notice needs but the code cannot know.
 * Finish the `TODO` values, then set `isDraft` to false.
 *
 * IMPORTANT: this notice is a DRAFT written from what the code does. A lawyer
 * must review it (LFPDPPP / Aviso de Privacidad requirements) before it is relied on.
 */
export const PRIVACY = {
  isDraft: true,
  /** Razón social o nombre completo, tal como está registrado. */
  responsable: 'Altiora Estudio',
  /** Domicilio completo del responsable (obligatorio en el aviso). */
  domicilio: 'Río Lerma 45, TODO: colonia, alcaldía o municipio, C.P. y estado',
  email: 'hola@altioraestudio.com',
  /**
   * Retention. This text is only TRUE once these are deployed:
   *  - leads: `ttl` on lead items (lambda + lambda-contact, RETENTION_DAYS=730)
   *  - chat logs: 30-day CloudWatch retention (aws/set-log-retention.sh)
   */
  conservacion:
    'Conservamos tus datos de contacto hasta 24 meses después de tu último mensaje y después los eliminamos automáticamente. Los registros técnicos del chat se conservan 30 días. Si llegas a ser cliente, conservamos los datos de la relación comercial durante el tiempo que exija la ley.',
  updatedAt: '19 de diciembre de 2026',
};
