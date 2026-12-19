import { env } from 'node:process';
import { Buffer } from 'node:buffer';
import address from './address.json' with { type: 'json' };

const mailbox = address.email;
const origins = new Set([
  'https://www.adrianguichard.dev',
  'https://adrianguichard.dev',
]);
const maxBytes = 32768;

function messageFor(data) {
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

async function deliver(mail) {
  const { SMTP_HOST: host, SMTP_USER: user, SMTP_PASSWORD: pass } = env;
  if (!host || !user || !pass) return false;
  const port = Number(env.SMTP_PORT || 465);
  if (port !== 465 && port !== 587) return false;
  const { default: nodemailer } = await import('nodemailer');
  const transport = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: true,
    auth: { user, pass },
    connectionTimeout: 6000,
    greetingTimeout: 5000,
    socketTimeout: 10000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  const result = await transport.sendMail(mail);
  return result.accepted.includes(mailbox);
}

export function contactHandler({ local = false, send = deliver } = {}) {
  // Limite par instance, sans enregistrer le contenu des messages.
  const attempts = new Map();
  return async (req, res) => {
    const finish = (status) => {
      res.writeHead(status, {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      });
      res.end(JSON.stringify({ sent: status === 200 }));
    };
    if (req.method !== 'POST') return finish(405);
    const origin = req.headers.origin;
    if (
      local
        ? !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin) ||
          origin !== 'http://' + req.headers.host
        : !origins.has(origin)
    )
      return finish(403);
    if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || ''))
      return finish(415);
    if (
      Number(req.headers['content-length']) > maxBytes ||
      req.rawBody?.length > maxBytes
    )
      return finish(413);
    let data = req.body;
    if (local) {
      try {
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > maxBytes) return finish(413);
          chunks.push(chunk);
        }
        data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      } catch {
        return finish(400);
      }
    }
    const mail = messageFor(data);
    if (!mail) return finish(400);
    const now = Date.now();
    const ip = req.ip || req.socket.remoteAddress;
    for (const [key, entry] of attempts)
      if (entry.until <= now) attempts.delete(key);
    const entry = attempts.get(ip) || { count: 0, until: now + 60000 };
    if (entry.count >= 5 || attempts.size >= 1000) return finish(429);
    entry.count++;
    attempts.set(ip, entry);
    try {
      return finish((await send(mail)) ? 200 : 503);
    } catch {
      return finish(503);
    }
  };
}
