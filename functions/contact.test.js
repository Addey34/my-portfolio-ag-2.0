import test from 'node:test';
import assert from 'node:assert/strict';
import { env } from 'node:process';
import nodemailer from 'nodemailer';
import { contactHandler } from './contact.js';
import { contact } from './index.js';

const payload = {
  name: '  Émilie  ',
  email: 'emilie@example.invalid',
  subject: 'Projet',
  message: '  Bonjour\nÀ bientôt  ',
};
async function submit(handler, body = payload, changes = {}) {
  const request = {
    method: 'POST',
    headers: {
      origin: 'https://www.adrianguichard.dev',
      'content-type': 'application/json',
    },
    ip: '127.0.0.1',
    body,
    ...changes,
  };
  let code;
  let response;
  await handler(request, {
    writeHead(status) {
      code = status;
    },
    end(json) {
      response = JSON.parse(json);
    },
  });
  assert.deepEqual(response, { sent: code === 200 });
  return code;
}

test('la fonction configure le transport et attend une acceptation SMTP', async (t) => {
  assert.equal(typeof contact, 'function');
  const previous = { ...env };
  const keys = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_PORT'];
  t.after(() => {
    for (const key of keys) {
      if (previous[key] === undefined) delete env[key];
      else env[key] = previous[key];
    }
  });
  Object.assign(env, {
    SMTP_HOST: 'smtp.example.invalid',
    SMTP_USER: 'test',
    SMTP_PASSWORD: 'test',
    SMTP_PORT: '587',
  });
  const mails = [];
  t.mock.method(nodemailer, 'createTransport', (options) => {
    assert.equal(options.requireTLS, true);
    assert.equal(options.port, 587);
    return {
      async sendMail(mail) {
        mails.push(mail);
        return { accepted: mails.length === 1 ? [mail.to] : [] };
      },
    };
  });
  const handler = contactHandler();
  assert.equal(
    await submit(handler, { ...payload, to: 'other@example.invalid' }),
    200
  );
  assert.deepEqual(mails[0], {
    from: 'contact@adrianguichard.dev',
    to: 'contact@adrianguichard.dev',
    replyTo: payload.email,
    subject: '[Portfolio] Projet — Émilie',
    text: 'Nom : Émilie\nEmail : emilie@example.invalid\n\nBonjour\nÀ bientôt',
  });
  assert.equal(await submit(handler), 503);
  delete env.SMTP_PASSWORD;
  assert.equal(await submit(handler), 503);
  assert.equal(mails.length, 2);
});

test('la validation précède la transmission', async () => {
  let calls = 0;
  const handler = contactHandler({
    send: async () => {
      calls++;
      return true;
    },
  });
  for (const entry of [
    { name: ' ' },
    { message: ' ' },
    { email: 'invalide' },
    { email: 'a@b' },
    { subject: 'X\nY' },
    { message: 'a'.repeat(5001) },
  ]) {
    assert.equal(await submit(handler, { ...payload, ...entry }), 400);
  }
  assert.equal(await submit(handler, payload, { method: 'GET' }), 405);
  assert.equal(await submit(handler, payload, { headers: {} }), 403);
  assert.equal(calls, 0);
});

test('une panne ne confirme jamais un envoi et les essais sont limités', async () => {
  const handler = contactHandler({
    send: async () => {
      throw new Error('indisponible');
    },
  });
  for (let i = 0; i < 5; i++) assert.equal(await submit(handler), 503);
  assert.equal(await submit(handler), 429);
});
