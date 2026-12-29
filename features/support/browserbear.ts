// A stand-in BrowserBear for the Browser pane's scenarios (browser-pane.feature):
// a folder with agent/tabs.json, as BrowserBear's agent host writes it, and its
// private socket answering the commands the apps send (docs/protocol/panels.md, "The
// Browser panel"). The app is pointed at it with BROWSERBEAR_HOME, so a
// scenario never reaches the real BrowserBear on the machine running it.
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

export type Tab = {
  tabId: number;
  url: string;
  title: string;
  thread?: string;
  state?: 'working' | 'yours' | 'idle';
  action?: string;
  finish?: boolean;
  handoffs?: number;
  openedAt?: number;
  /** Its browser runs with no window (an older BrowserBear never says). */
  windowless?: boolean;
};

export type Heard = { cmd: string; args: Record<string, unknown>; thread?: string };

// Chrome's windows for a web link's "Open in Chrome" submenu
// (reply-links.feature), most recently used first, as panelChromeWindows
// lists them, with their tabs' icons (made-up 32-pixel ones, a colour each).
const PNG = (data: string) => `data:image/png;base64,${data}`;
const CHROME_WINDOWS = {
  windows: [
    { profile: { id: 'work-2', name: 'Work', email: 'alex@work.dev' }, windowId: 202, focusedAt: 3, incognito: false, minimized: false,
      tabs: [{ title: 'Calendar', url: 'https://calendar.google.com/', active: false, icon: "https://calendar.google.com" }, { title: 'Studio', url: 'https://studio.youtube.com/', active: true, icon: "https://studio.youtube.com" }, { title: 'Notes', url: 'https://app.notion.com/', active: false, icon: "https://app.notion.com" }, { title: 'ChatGPT', url: 'https://chatgpt.com/', active: false, icon: "https://chatgpt.com" }] },
    { profile: { id: 'alex-1', name: 'Alex', email: 'alex@example.com' }, windowId: 101, focusedAt: 2, incognito: false, minimized: false,
      tabs: [{ title: 'Inbox', url: 'https://mail.google.com/mail/u/0/', active: true, icon: "https://mail.google.com" }, { title: 'Home / X', url: 'https://x.com/home', active: false, icon: "https://x.com" }] },
    { profile: { id: 'alex-1', name: 'Alex', email: 'alex@example.com' }, windowId: 103, focusedAt: 1, incognito: false, minimized: false,
      tabs: [{ title: 'Notes', url: 'https://notes.example.com/', active: true, icon: null }, { title: 'Calendar', url: 'https://calendar.google.com/', active: false, icon: "https://calendar.google.com" }] },
  ],
  icons: {
    'https://mail.google.com': PNG('iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAUklEQVR42mNgwAJuGqj+pwVmwAdoZSlRjqG35RiOGNkOGCjL4Y4YdcCoA0YdMOgdQCkYdcCoA4a+A0bLgVEHjDpg+DtgtF8wKBww4J3TgeyeAwAMowsg7HfswAAAAABJRU5ErkJggg=='),
    'https://x.com': PNG('iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAUElEQVR42u3XMQoAIAxD0R4n97+gbi6KCFJb9Qc6502FmA0iqXiczeJVuoQ5Xd4h/gZElTcEAAAA0gN2AwDA/QD+AAAA7wPYBSkA4eM0cp5XQRKTo8VMFiUAAAAASUVORK5CYII='),
    'https://calendar.google.com': PNG('iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAUklEQVR42mNgwAKkil/8pwVmwAdoZSlRjqG35RiOGNkOGCjL4Y4YdcCoA0YdMOgdQCkYdcCoA4a+A0bLgVEHjDpg+DtgtF8wKBww4J3TgeyeAwBlagF3uIXFLwAAAABJRU5ErkJggg=='),
    'https://studio.youtube.com': PNG('iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAUElEQVR42u3XMQoAIAxD0dz/oF5DNxelCFJb9Qc6502FSJMUqXqcrHiVLmFOlw+IvwFR5R0BAACA9IDdAABwP4A/AADA+wB2QQpA+DiNnOcNKzERUb2MZHYAAAAASUVORK5CYII='),
    'https://app.notion.com': PNG('iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAT0lEQVR42u3XMQoAIAxD0R47t9fNRRFBaqv+QOe8qRCzQSQVj7NZvEqXMKfLO8TfgKjyhgAAAEB6wG4AALgfwB8AAOB9ALsgBSB8nEbO8wpyx9RQYHq9TwAAAABJRU5ErkJggg=='),
    'https://chatgpt.com': PNG('iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAUklEQVR42mNgwAIEFtf/pwVmwAdoZSlRjqG35RiOGNkOGCjL4Y4YdcCoA0YdMOgdQCkYdcCoA4a+A0bLgVEHjDpg+DtgtF8wKBww4J3TgeyeAwAGfxkA4ZLN7AAAAABJRU5ErkJggg=='),
  },
};

// A 1×1 grey JPEG, for panelStill.
const STILL = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';
// A valid 1×1 PNG, for Add from page captures.
const PICK_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

type PickEntry = {
  captureId: string;
  thread: string;
  tabId: number;
  mode: string;
  state: string;
  note?: string | null;
  capture?: Record<string, unknown> | null;
};

export class StandInBrowserBear {
  readonly home: string;
  readonly heard: Heard[] = [];
  private tabs: Tab[] = [];
  private picks = new Map<string, PickEntry>();
  private activePickId: string | null = null;
  private server: net.Server;
  private sockets = new Set<net.Socket>();

  private constructor(home: string, server: net.Server) {
    this.home = home;
    this.server = server;
  }

  /** A folder of its own, short enough for a socket's path. */
  static async start(): Promise<StandInBrowserBear> {
    const home = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'tb-bear-'));
    fs.mkdirSync(path.join(home, 'agent'), { recursive: true });
    const server = net.createServer();
    const bear = new StandInBrowserBear(home, server);
    bear.write();
    server.on('connection', (socket) => bear.serve(socket));
    await new Promise<void>((resolve, reject) => server.listen(path.join(home, 'browserbear.sock'), resolve).once('error', reject));
    return bear;
  }

  /** A page an agent has open, written to tabs.json as the host does. */
  open(tab: Tab): void {
    this.tabs = this.tabs.filter((t) => t.tabId !== tab.tabId).concat(tab);
    this.write();
  }

  /** The agent hands a page to Mike: `browserbear handoff <tab> --wait`. */
  handOver(tabId: number): void {
    const tab = this.tabs.find((t) => t.tabId === tabId);
    if (!tab) throw new Error(`no tab ${tabId}`);
    tab.state = 'yours';
    tab.finish = true;
    tab.handoffs = (tab.handoffs ?? 0) + 1;
    this.write();
  }

  async stop(): Promise<void> {
    for (const s of this.sockets) s.destroy();
    await new Promise<void>((resolve) => this.server.close(() => resolve()));
    fs.rmSync(this.home, { recursive: true, force: true });
  }

  private write(): void {
    const file = path.join(this.home, 'agent/tabs.json');
    fs.writeFileSync(`${file}.tmp`, JSON.stringify({ port: 9333, socket: path.join(this.home, 'browserbear.sock'), browser: 'Helium', tabs: this.tabs }));
    fs.renameSync(`${file}.tmp`, file);
  }

  private serve(socket: net.Socket): void {
    this.sockets.add(socket);
    socket.on('close', () => this.sockets.delete(socket));
    socket.on('error', () => {});
    let buffer = '';
    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      for (let at = buffer.indexOf('\n'); at >= 0; at = buffer.indexOf('\n')) {
        const line = buffer.slice(0, at);
        buffer = buffer.slice(at + 1);
        const message = JSON.parse(line) as { id: number; cmd: string; args?: Record<string, unknown>; thread?: string };
        socket.write(`${JSON.stringify({ id: message.id, ...this.answer(message.cmd, message.args ?? {}, message.thread) })}\n`);
      }
    });
  }

  /** Completes the active pick session with a simulated element capture. */
  finishPick(opts: {
    name: string;
    url: string;
    title?: string;
    quote?: string | null;
    warnings?: string[];
  }): void {
    if (!this.activePickId) throw new Error('no active pick session');
    const entry = this.picks.get(this.activePickId);
    if (!entry) throw new Error(`missing pick ${this.activePickId}`);
    const tab = this.tabs.find((t) => t.tabId === entry.tabId);
    entry.state = 'done';
    entry.capture = {
      captureId: entry.captureId,
      thread: entry.thread,
      createdAt: Date.now(),
      kind: 'element',
      source: { title: opts.title ?? tab?.title ?? 'Page', url: opts.url },
      screenshot: { data: PICK_PNG, format: 'png', width: 1, height: 1 },
      quote: opts.quote ?? null,
      target: { tag: 'button', role: 'button', name: opts.name, selector: '#target' },
      warnings: opts.warnings ?? ['may_contain_visible_secrets'],
    };
    this.activePickId = null;
  }

  private answer(cmd: string, args: Record<string, unknown>, thread?: string): Record<string, unknown> {
    // The pane's own polling isn't worth keeping.
    if (cmd !== 'panelState' && cmd !== 'panelStill' && cmd !== 'panelPickLook') {
      this.heard.push({ cmd, args, ...(thread ? { thread } : {}) });
    }
    switch (cmd) {
      case 'panelState':
        return { ok: true, result: { profiles: [], tabs: [] } };
      case 'panelStill':
        return { ok: true, result: { data: STILL, at: Date.now() } };
      case 'panelShow':
        return { ok: true, result: {} };
      case 'panelPick': {
        const captureId = String(args.captureId ?? '');
        const tabId = Number(args.tab);
        const mode = String(args.mode ?? 'element');
        const tab = this.tabs.find((t) => t.tabId === tabId);
        if (!tab || !thread || tab.thread !== thread) {
          return { ok: false, error: 'This page belongs to another thread, or is no longer open.' };
        }
        const existing = this.picks.get(captureId);
        if (existing) {
          return {
            ok: true,
            result: {
              captureId,
              state: existing.state,
              mode: existing.mode,
              note: existing.note ?? null,
              capture: existing.capture ?? null,
            },
          };
        }
        this.picks.set(captureId, { captureId, thread, tabId, mode, state: 'picking' });
        this.activePickId = captureId;
        return { ok: true, result: { captureId, state: 'picking', mode } };
      }
      case 'panelPickLook': {
        const captureId = String(args.captureId ?? '');
        const entry = this.picks.get(captureId);
        if (!entry || entry.thread !== thread) {
          return { ok: true, result: { captureId, state: 'unknown' } };
        }
        return {
          ok: true,
          result: {
            captureId,
            state: entry.state,
            mode: entry.mode,
            note: entry.note ?? null,
            capture: entry.capture ?? null,
          },
        };
      }
      case 'panelPickCancel': {
        const captureId = String(args.captureId ?? '');
        const entry = this.picks.get(captureId);
        if (entry && entry.thread === thread) {
          entry.state = 'cancelled';
          if (this.activePickId === captureId) this.activePickId = null;
        }
        return { ok: true, result: {} };
      }
      case 'panelChromeWindows':
        return { ok: true, result: CHROME_WINDOWS };
      case 'panelChromeOpen':
        return { ok: true, result: {} };
      case 'markDone': {
        const tab = this.tabs.find((t) => t.tabId === args.tab);
        if (!tab) return { ok: false, error: 'no such tab' };
        tab.state = 'idle';
        tab.finish = false;
        this.write();
        return { ok: true, result: {} };
      }
      case 'handoff': {
        // A link Mike clicked: handed over only when an agent's tab is on it.
        const tab = this.tabs.find((t) => t.url === args.tab);
        return tab ? { ok: true, result: { tab: tab.tabId } } : { ok: false, error: 'no tab is on that page' };
      }
      default:
        return { ok: false, error: `unknown command ${cmd}` };
    }
  }
}
