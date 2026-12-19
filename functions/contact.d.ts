import type { IncomingMessage, ServerResponse } from 'node:http';

export function contactHandler(options: {
  local: boolean;
}): (req: IncomingMessage, res: ServerResponse) => Promise<void>;
