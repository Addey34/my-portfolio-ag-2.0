// Règles communes du formulaire, sans dépendance Node : partagées par la
// fonction Firebase, la route Vite locale et la fonction Cloudflare Pages.
import address from './address.json' with { type: 'json' };

export const mailbox = address.email;
export const origins = new Set([
  'https://www.adrianguichard.dev',
  'https://adrianguichard.dev',
]);
export const maxBytes = 32768;

/** Valide la demande et prépare un courriel en texte brut, ou renvoie null. */
export function messageFor(data) {
  const clean = (key) =>
    typeof data?.[key] === 'string' ? data[key].trim() : '';
  const name = clean('name');
  const email = clean('email');
  const message = clean('message');
  const subject = clean('subject');
  if (
    !name ||
    name.length > 100 ||
    !message ||
    message.length > 5000 ||
    !subject ||
    subject.length > 180 ||
    /[\p{Cc}\p{Zl}\p{Zp}]/u.test(name + subject) ||
    email.length > 254 ||
    !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i.test(
      email
    )
  )
    return null;
  return {
    from: mailbox,
    to: mailbox,
    replyTo: email,
    subject: '[Portfolio] ' + subject + ' — ' + name,
    text: 'Nom : ' + name + '\nEmail : ' + email + '\n\n' + message,
  };
}
