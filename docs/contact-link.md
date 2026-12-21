# Contact links: open Altiora's contact form from another product

Other Altiora products (for example Altiora Helpdesk) can send a visitor to the
Altiora Estudio contact form with a message and a request type already written.
The visitor reviews it, types their own email and sends it. Nothing is ever sent
automatically.

## Format

```
https://altioraestudio.com/contacto#mensaje=<texto>&tipo=<tipo>
```

- The data goes after `#` (the URL fragment). Browsers never send the fragment to
  a server, so it stays out of CloudFront and S3 logs.
- Only two keys are read. Anything else (`precio`, `email`, …) is ignored.

| Key       | What it is                         | Limit                                   |
|-----------|------------------------------------|-----------------------------------------|
| `mensaje` | The message the visitor will send  | 2,000 characters (including the `Tipo:` line below) |
| `tipo`    | The type of request                | 80 characters                           |

Both are optional. A bare `https://altioraestudio.com/contacto` opens an empty form.

## How `tipo` is matched

If `tipo` equals one of the form's service options (case and accents don't
matter), that option is selected. Current options:

`Landing page` · `Sitio web` · `Chatbot con IA` · `Integración o API` ·
`App web a medida` · `Evaluación de arquitectura AWS` · `Otro`

Any other value selects **Otro** and is added as the first line of the message:

```
Tipo: Cotización de software

Hola, tengo una panadería…
```

The list comes from `src/app/components/packages/packages.config.ts`. If the
packages change, the options change too.

## Rules

- **Never put names, emails, phone numbers or other personal data in the link.**
  URLs end up in browser history, screenshots and shared chats. The visitor types
  their email on the Altiora form.
- Treat the link as public: anyone can build one. Altiora shows its content as
  plain text only and never trusts it (for example, a price in the message is just
  text, never a quote).
- Altiora removes the data from the address bar right after reading it.

## Snippet for the helpdesk buttons

```js
const url = new URL('https://altioraestudio.com/contacto');
url.hash = new URLSearchParams({ mensaje, tipo }).toString();
window.open(url.toString(), '_blank', 'noopener');
```

`URLSearchParams` encodes spaces, accents, `$`, `–` and `&` correctly. Don't
build the link by gluing strings together.

## Testing before the site is deployed

Use the local dev server instead of the real domain:

```js
const url = new URL('http://localhost:4200/contacto');
url.hash = new URLSearchParams({
  mensaje: 'Hola, tengo una panadería y quiero un chatbot',
  tipo: 'Chatbot con IA',
}).toString();
console.log(url.toString());
// http://localhost:4200/contacto#mensaje=Hola%2C+tengo+una+panader%C3%ADa+y+quiero+un+chatbot&tipo=Chatbot+con+IA
```

Open the printed URL: the contact form appears with the message and service
filled in, and the address bar shows just `/contacto`.
