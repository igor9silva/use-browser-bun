#!/usr/bin/env bun
import { Command } from 'commander';

const API_BASE = () => process.env.USE_BROWSER_API || 'http://127.0.0.1:3030';

async function post(path: string, body: Record<string, unknown> = {}) {
  const response = await fetch(`${API_BASE()}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || response.statusText);
  }
  return response.json();
}

async function get(path: string) {
  const response = await fetch(`${API_BASE()}${path}`);
  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || response.statusText);
  }
  return response.json();
}

const program = new Command();

program
  .name('use-browser')
  .description('Headless browser CLI with DOM-first snapshots, no LLM attached.');

program
  .command('daemon')
  .description('Start the background daemon that hosts sessions (required before running commands).')
  .action(async () => {
    await import('./server.js');
  });

const session = program.command('session').description('Manage browser sessions');

session
  .command('start')
  .option('--headful', 'Run with visible UI', false)
  .description('Create a new session')
  .action(async (opts) => {
    const result = await post('/sessions', { headful: opts.headful });
    console.log(JSON.stringify(result, null, 2));
  });

session
  .command('list')
  .description('List active sessions')
  .action(async () => {
    const result = await get('/sessions');
    console.log(JSON.stringify(result, null, 2));
  });

session
  .command('close')
  .argument('<sessionId>', 'Session ID')
  .description('Close a session')
  .action(async (sessionId) => {
    const result = await post('/command', { action: 'close', sessionId });
    console.log(JSON.stringify(result, null, 2));
  });

function commandWithSession(
  name: string,
  description: string,
  defaults: Record<string, unknown>,
  paramsBuilder: (args: string[], opts: Record<string, unknown>) => Record<string, unknown>
) {
  const cmd = program.command(name).description(description).argument('<sessionId>', 'Session ID');
  Object.entries(defaults).forEach(([flag, config]) => {
    if (typeof config === 'object' && config !== null) {
      cmd.option(flag, (config as { desc: string; defaultValue?: unknown }).desc, (config as any).defaultValue);
    } else {
      cmd.option(flag);
    }
  });
  cmd.argument('[value...]', 'Additional arguments');
  cmd.action(async (sessionId, value, opts) => {
    const params = paramsBuilder(value ?? [], opts ?? {});
    const result = await post('/command', { action: name, sessionId, params });
    console.log(JSON.stringify(result, null, 2));
  });
}

commandWithSession(
  'navigate',
  'Navigate to a URL',
  {},
  (args) => ({ url: args[0] })
);

commandWithSession(
  'click',
  'Click element by index',
  {},
  (args) => ({ index: Number(args[0]) })
);

commandWithSession(
  'input',
  'Fill input by index with text',
  {},
  (args) => ({ index: Number(args[0]), text: args.slice(1).join(' ') })
);

commandWithSession(
  'scroll',
  'Scroll the page',
  {
    '--pages <number>': { desc: 'Pages to scroll', defaultValue: 1 },
    '--direction <direction>': { desc: 'Direction (down|up)', defaultValue: 'down' }
  },
  (_args, opts) => ({ pages: Number(opts.pages ?? 1), direction: opts.direction ?? 'down' })
);

commandWithSession(
  'wait',
  'Wait in seconds',
  { '--seconds <number>': { desc: 'Seconds to wait', defaultValue: 1 } },
  (_args, opts) => ({ seconds: Number(opts.seconds ?? 1) })
);

commandWithSession(
  'snapshot',
  'Return DOM-first snapshot of the current page',
  {},
  () => ({})
);

program.parseAsync();
