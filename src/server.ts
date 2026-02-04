import { serve } from 'bun';
import { SessionManager } from './session-manager';
import type { CommandPayload } from './types';
import { commandPayloadSchema } from './types';

const PORT = parseInt(process.env.USE_BROWSER_PORT || '3030', 10);

const sessions = new SessionManager();

async function handleCommand(body: CommandPayload) {
  const command = commandPayloadSchema.parse(body);
  switch (command.action) {
    case 'navigate':
      return { message: await sessions.navigate(command.sessionId, command.params?.url) };
    case 'click':
      return { message: await sessions.click(command.sessionId, Number(command.params?.index)) };
    case 'input':
      return {
        message: await sessions.input(
          command.sessionId,
          Number(command.params?.index),
          String(command.params?.text ?? '')
        )
      };
    case 'scroll':
      return {
        message: await sessions.scroll(
          command.sessionId,
          Number(command.params?.pages ?? 1),
          (command.params?.direction as 'up' | 'down') ?? 'down'
        )
      };
    case 'wait':
      return { message: await sessions.wait(command.sessionId, Number(command.params?.seconds ?? 1)) };
    case 'snapshot':
      return { snapshot: await sessions.snapshot(command.sessionId) };
    case 'close':
      await sessions.closeSession(command.sessionId);
      return { message: `Closed session ${command.sessionId}` };
    default:
      throw new Error(`Unsupported action ${command.action satisfies never}`);
  }
}

const server = serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    if (req.method === 'POST' && url.pathname === '/sessions') {
      const body = await req.json().catch(() => ({}));
      const headless = body?.headful ? false : true;
      const session = await sessions.createSession({ headless });
      return Response.json({ sessionId: session.id, headless: session.headless });
    }

    if (req.method === 'GET' && url.pathname === '/sessions') {
      return Response.json({ sessions: await sessions.listSessions() });
    }

    if (req.method === 'POST' && url.pathname === '/command') {
      try {
        const body = (await req.json()) as CommandPayload;
        const result = await handleCommand(body);
        return Response.json({ ok: true, ...result });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return new Response(JSON.stringify({ ok: false, error: message }), { status: 400 });
      }
    }

    return new Response('Not Found', { status: 404 });
  }
});

console.log(`use-browser daemon listening on http://127.0.0.1:${server.port}`);

process.on('SIGINT', async () => {
  await sessions.shutdown();
  process.exit(0);
});
