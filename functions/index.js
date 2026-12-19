import { onRequest } from 'firebase-functions/v2/https';
import { contactHandler } from './contact.js';

const handle = contactHandler();
export const contact = onRequest(
  {
    region: 'europe-west1',
    secrets: ['SMTP_PASSWORD'],
    maxInstances: 2,
    timeoutSeconds: 30,
  },
  (req, res) => handle(req, res)
);
