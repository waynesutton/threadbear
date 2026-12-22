// fork: tasks. One Tasks' board columns (features/tasks-merged.feature).
import { Then, When } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { okValue } from '../support/driver.ts';
import type { ThreadbearWorld } from '../support/world.ts';

type Label = { label: string; x: number; y: number };

// The columns as drawn, left to right, by their menus' names. Only those on
// screen are listed, so a spec names the first few.
Then('the board\'s first columns are {string}', async function (this: ThreadbearWorld, names: string) {
  const want = names.split(',').map((n) => n.trim());
  await this.until(`the first columns ${names}`, async () => {
    const labels = JSON.parse(await this.app.do({ cmd: 'labels' })) as Label[];
    const got = labels.map((l) => /^Edit the (.+) column$/.exec(l.label)?.[1]).filter((n): n is string => !!n);
    return JSON.stringify(got.slice(0, want.length)) === JSON.stringify(want);
  });
});

When('I pick {string} from the open menu', async function (this: ThreadbearWorld, item: string) {
  await this.app.do({ cmd: 'menu-popover', click: item });
});

type SavedTask = { due?: string; list?: string };
async function savedTask(world: ThreadbearWorld, title: string): Promise<SavedTask | undefined> {
  const response = await world.app.do({ cmd: 'mock', method: 'taskByTitle', params: { title } });
  return (JSON.parse(okValue(response)) as { task?: SavedTask }).task;
}
function tomorrow(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

Then('the task {string} is due tomorrow', async function (this: ThreadbearWorld, title: string) {
  await this.until(`"${title}" due tomorrow`, async () => (await savedTask(this, title))?.due === tomorrow());
});

Then(/^the task "([^"]+)" is due tomorrow at (\d\d:\d\d)$/, async function (this: ThreadbearWorld, title: string, time: string) {
  await this.until(`"${title}" due tomorrow at ${time}`, async () => (await savedTask(this, title))?.due === `${tomorrow()}T${time}`);
});

Then('the saved task {string} has no due date', async function (this: ThreadbearWorld, title: string) {
  await this.until(`"${title}" with no due date`, async () => {
    const task = await savedTask(this, title);
    return task !== undefined && task.due === undefined;
  });
});

Then('the task {string} is in no list', async function (this: ThreadbearWorld, title: string) {
  await this.until(`"${title}" in no list`, async () => {
    const task = await savedTask(this, title);
    return task !== undefined && task.list === undefined;
  });
});

// Once the page is drawn, as someone pressing it would: `labels` draws a frame.
When('I press C on the Tasks page', async function (this: ThreadbearWorld) {
  await this.until('the Tasks page drawn', async () => {
    const labels = JSON.parse(await this.app.do({ cmd: 'labels' })) as Label[];
    return labels.some((l) => /^Edit the .+ column$/.test(l.label));
  });
  await this.app.do({ cmd: 'menu-key', key: 'c' });
});

// Below a column's heading, so over the board however tall the page's top is:
// the middle of a small window is the tabs above it.
When('I swipe the board {int} points left from the {string} column', async function (this: ThreadbearWorld, points: number, column: string) {
  let heading: Label | undefined;
  await this.until(`the ${column} column drawn`, async () => {
    const labels = JSON.parse(await this.app.do({ cmd: 'labels' })) as Label[];
    heading = labels.find((l) => l.label === `Edit the ${column} column`);
    return heading !== undefined;
  });
  this.lastAnswer = await this.app.do({ cmd: 'page-swipe', dx: -points, dy: 0, lift: true, x: heading!.x, y: heading!.y + 60 });
});

Then("the swipe was the board's, not the window's", function (this: ThreadbearWorld) {
  assert.match(JSON.stringify(this.lastAnswer), /no swipe/);
});

When('I press ⌘7', async function (this: ThreadbearWorld) {
  await this.app.do({ cmd: 'menu-key', modifiers: ['cmd'], key: '7' });
});

When('I open a new tab in the main panel', async function (this: ThreadbearWorld) {
  await this.app.do({ cmd: 'menu-key', modifiers: ['cmd'], key: 't' });
});

Then('the main thread panel is showing', async function (this: ThreadbearWorld) {
  await this.until('main thread panel active', (d) => {
    const dump = d as { homePage?: unknown; newThread?: unknown; transcript?: { rows?: unknown[] } };
    return dump.homePage == null && dump.newThread == null && (dump.transcript?.rows?.length ?? 0) > 0;
  });
});
