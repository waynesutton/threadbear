// threadbear:// and file:// links handed to the app as macOS hands them over
// (the automation's `open-url`, through the same steps as a real one).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { After, Then, When } from '@cucumber/cucumber';
import type { ThreadbearWorld } from '../support/world.ts';
import { okValue, sleep, type Dump } from '../support/driver.ts';

type FilePanelDump = {
  id: string;
  kind: 'file' | 'folder';
  path: string;
  title: string;
  showing: boolean;
  pane?: { previewText?: string | null; folder?: string | null };
};

const filePanels = (d: Dump): FilePanelDump[] =>
  ((d as Dump & { filePanels?: FilePanelDump[] }).filePanels ?? []);

const openWithFolders = new WeakMap<ThreadbearWorld, string>();

After(function (this: ThreadbearWorld) {
  const folder = openWithFolders.get(this);
  if (folder) fs.rmSync(folder, { recursive: true, force: true });
});

const SIGN_IN_TIPS: Record<string, string> = {
  Approve: 'Sign in your browser and open the page',
  Cancel: 'Cancel without signing in a browser',
  'Copy link': 'Copy a one-use sign-in link to paste in another browser or profile',
};

async function signInModalUp(world: ThreadbearWorld, up: boolean): Promise<void> {
  const deadline = Date.now() + 5_000;
  for (;;) {
    const dialogs = JSON.parse(okValue(await world.app.do({ cmd: 'dialogs' }))) as string[];
    if (dialogs.some((d) => d.includes('Approve') && d.includes('Copy link')) === up) return;
    if (Date.now() > deadline) assert.fail(`the browser sign-in modal ${up ? "didn't open" : 'stayed open'}: ${JSON.stringify(dialogs)}`);
    await sleep(100);
  }
}

When('a threadbear link to {string} comes from outside the app', async function (this: ThreadbearWorld, title: string) {
  const t = await this.until(`a thread called "${title}"`, (d) => this.thread(d, title));
  await this.app.do({ cmd: 'open-url', url: `threadbear://thread/${t.id}` });
});

When('the link {string} comes from outside the app', async function (this: ThreadbearWorld, url: string) {
  await this.app.do({ cmd: 'opened' });
  await this.app.do({ cmd: 'open-url', url });
});

When('the agent pins the link {string} as {string}', async function (this: ThreadbearWorld, url: string, title: string) {
  const threadId = (await this.app.dump()).selection?.id;
  assert.ok(threadId, 'no thread open');
  await this.app.do({ cmd: 'mock', method: 'pin', params: { threadId, url, title } });
});

Then('the browser sign-in modal is open', async function (this: ThreadbearWorld) {
  await signInModalUp(this, true);
});

Then('the browser sign-in modal is closed', async function (this: ThreadbearWorld) {
  await signInModalUp(this, false);
});

When("I click the browser sign-in modal's {string} button", async function (this: ThreadbearWorld, label: string) {
  const tip = SIGN_IN_TIPS[label];
  assert.ok(tip, `unknown sign-in modal button "${label}"`);
  await this.app.do({ cmd: 'click', tip });
});

Then('the browser opened a sign-in link for {string}', async function (this: ThreadbearWorld, nextPath: string) {
  const expectedNext = `&next=${encodeURIComponent(nextPath)}`;
  const deadline = Date.now() + 5_000;
  let seen: string[] = [];
  for (;;) {
    seen.push(...(JSON.parse(okValue(await this.app.do({ cmd: 'opened' }))) as string[]));
    if (seen.some((u) => u.includes('/#code=tbp_') && u.includes(expectedNext))) return;
    if (Date.now() > deadline) assert.fail(`expected sign-in link with ${expectedNext}, opened: ${JSON.stringify(seen)}`);
    await sleep(100);
  }
});

Then('no sign-in link was opened', async function (this: ThreadbearWorld) {
  await sleep(200);
  const opened = JSON.parse(okValue(await this.app.do({ cmd: 'opened' }))) as string[];
  assert.deepEqual(opened, []);
});

Then('the clipboard holds a sign-in link for {string}', async function (this: ThreadbearWorld, nextPath: string) {
  const expectedNext = `&next=${encodeURIComponent(nextPath)}`;
  const deadline = Date.now() + 5_000;
  let held = '';
  for (;;) {
    held = JSON.parse(okValue(await this.app.do({ cmd: 'clipboard' }))) as string;
    if (held.includes('/#code=tbp_') && held.includes(expectedNext)) return;
    if (Date.now() > deadline) assert.fail(`expected clipboard sign-in link with ${expectedNext}, got: ${JSON.stringify(held)}`);
    await sleep(100);
  }
});

When('the file {string} is opened from outside the app', async function (this: ThreadbearWorld, name: string) {
  const folder = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tb-open-with-')));
  openWithFolders.set(this, folder);
  const file = path.join(folder, name);
  fs.writeFileSync(
    file,
    name.endsWith('.svg')
      ? '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#88aaff"/></svg>'
      : 'export function Hero() {\n  return <section>Hello</section>;\n}\n',
  );
  await this.app.do({ cmd: 'open-url', url: pathToFileURL(file).href });
});

When('a folder is opened from outside the app', async function (this: ThreadbearWorld) {
  const folder = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tb-open-with-dir-')));
  openWithFolders.set(this, folder);
  fs.writeFileSync(path.join(folder, 'README.md'), '# Opened folder\n');
  await this.app.do({ cmd: 'open-url', url: pathToFileURL(folder).href });
});

Then('the new-thread composer holds the opened file {string} in its folder', async function (this: ThreadbearWorld, name: string) {
  const folder = openWithFolders.get(this);
  assert.ok(folder, 'opened folder not recorded');
  const file = path.join(folder, name);
  await this.until(
    `new-thread composer with ${file} in ${folder}`,
    (d) =>
      !d.selection &&
      d.composer.draft === 'new' &&
      d.composer.cwd?.replace(/\/$/, '') === folder &&
      d.composer.text.includes(file),
    10_000,
  );
});

Then('the new-thread composer is set to the opened folder', async function (this: ThreadbearWorld) {
  const folder = openWithFolders.get(this);
  assert.ok(folder, 'opened folder not recorded');
  await this.until(
    `new-thread composer set to ${folder}`,
    (d) =>
      !d.selection &&
      d.composer.draft === 'new' &&
      d.composer.cwd?.replace(/\/$/, '') === folder,
    10_000,
  );
});

Then('a file preview panel is showing {string} with {string}', async function (this: ThreadbearWorld, name: string, text: string) {
  const folder = openWithFolders.get(this);
  assert.ok(folder, 'opened folder not recorded');
  const file = path.join(folder, name);
  await this.until(
    `file preview panel showing ${file} with "${text}"`,
    (d) =>
      filePanels(d).some(
        (p) =>
          p.kind === 'file' &&
          p.showing &&
          p.path.replaceAll('\\', '/') === file &&
          Boolean(p.pane?.previewText?.includes(text)),
      ),
    10_000,
  );
});

Then('a folder panel is showing the opened folder with {string}', async function (this: ThreadbearWorld, entry: string) {
  const folder = openWithFolders.get(this);
  assert.ok(folder, 'opened folder not recorded');
  await this.until(
    `folder panel showing ${folder} with "${entry}"`,
    (d) =>
      filePanels(d).some(
        (p) =>
          p.kind === 'folder' &&
          p.showing &&
          p.path.replaceAll('\\', '/') === folder &&
          Boolean(p.pane?.folder?.includes(entry)),
      ),
    10_000,
  );
});
