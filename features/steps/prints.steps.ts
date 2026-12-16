// Prints (features/prints.feature): the mock runner's seeded Prints
// (app/Tools/mock-runner/server.mjs, addDemoPrints), their cards in a reply,
// the side pane that follows a new version, and Settings' Prints switch.
// The @manual scenarios still need a dev runner.
import { Then, When } from '@cucumber/cucumber';
import type { ThreadbearWorld } from '../support/world.ts';
import { sleep, type Dump, type Row } from '../support/driver.ts';
import { previewLine } from '../support/pane.ts';

/** Settings' "Only make Prints when I ask", or null while it isn't shown. */
const whenAsked = (d: unknown) => (d as { settingsWindow?: { printsWhenAsked?: boolean | null } | null }).settingsWindow?.printsWhenAsked;

Then('Settings says threads make Prints without asking first', async function (this: ThreadbearWorld) {
  await this.until('Only make Prints when I ask off', (d) => whenAsked(d) === false);
});

Then('Settings says threads make Prints only when I ask', async function (this: ThreadbearWorld) {
  await this.until('Only make Prints when I ask on', (d) => whenAsked(d) === true);
});

Then('Settings has no Prints switch', async function (this: ThreadbearWorld) {
  // Settings has loaded the runner's settings (its default folder) first.
  await this.until('Settings without a Prints switch', (d) => {
    const s = (d as { settingsWindow?: { defaultFolder?: string | null; printsWhenAsked?: boolean | null } | null }).settingsWindow;
    return Boolean(s?.defaultFolder) && s?.printsWhenAsked == null;
  });
});

type PrintCard = { id: string; shows: string; title?: string | null; meta?: string; buttons?: string[] };

/** Every Print card the open thread's replies show. */
const cards = (d: Dump): PrintCard[] => d.transcript.rows.flatMap((r) => ((r as Row & { prints?: PrintCard[] }).prints ?? []));

Then('the reply shows the Print card {string} saying {string}', async function (this: ThreadbearWorld, title: string, words: string) {
  await this.until(`the card "${title}" saying "${words}"`, (d) => cards(d).some((c) => c.shows === 'card' && c.title === title && c.meta?.startsWith(words)));
});

Then('the card offers Open and Refresh', async function (this: ThreadbearWorld) {
  await this.until('a card with Open and Refresh', (d) => cards(d).some((c) => c.buttons?.join(',') === 'Open,Refresh'));
});

Then('the reply shows its print block as code', async function (this: ThreadbearWorld) {
  await this.until('the print block as code', (d) => cards(d).length > 0 && cards(d).every((c) => c.shows === 'code'));
});

When('a reply with a print block streams in', async function (this: ThreadbearWorld) {
  const d = await this.app.dump();
  await this.app.do({ cmd: 'mock', method: 'stream', params: { threadId: d.selection?.id, text: 'The chart:\n\n```print pg_invoice_totals\n```\n', hz: 60 } });
  await this.until('the streamed reply, its turn finished', (d) => d.transcript.rows.some((r) => r.kind === 'footer' && r.turn === 'turn_stream'), 20_000);
});

When('I click Open on the Print card', async function (this: ThreadbearWorld) {
  await this.app.do({ cmd: 'click', tip: 'Open this print beside the thread' });
});

Then('the side pane shows version {int} of {string}', async function (this: ThreadbearWorld, version: number, id: string) {
  await this.until(`the pane on ${id} v${version}`, (d) => previewLine(d)?.endsWith(`/pages/${id}/v${version}/index.html`) ?? false);
});

When('the thread saves version {int} of {string}', async function (this: ThreadbearWorld, _version: number, id: string) {
  await this.app.do({ cmd: 'mock', method: 'savePage', params: { pageId: id } });
});

// Prints on a project's page, in Highlights and on the rail, and the GPUI
// app's `print` command for a Print's menu, sheets and side pane (prints.rs).
type PrintRow = { id: string; title: string; detail: string };
type PrintsDump = { versionMenu?: Record<string, string[]>; list: PrintRow[]; projectPage?: string[] | null; sheet?: { error?: string | null; loaded?: boolean } | null };
type Loose = { prints?: PrintsDump | null; panels?: { pane?: { sections?: { title: string; rows: { title: string; detail?: string }[] }[] } }; rails?: { right?: { title: string; badge?: number }[] } };
const loose = (d: unknown) => d as Loose;

When('I open the project page for {string}', async function (this: ThreadbearWorld, title: string) {
  await this.until('the Prints listed', (d) => (loose(d).prints?.list.length ?? 0) > 0);
  await this.app.do({ cmd: 'project', title });
  await this.until(`${title}'s page`, (d) => Array.isArray(loose(d).prints?.projectPage));
});

Then('its Prints section lists {string}', async function (this: ThreadbearWorld, start: string) {
  await this.until(`"${start}" on the project page`, (d) => loose(d).prints?.projectPage?.some((l) => l.startsWith(start)));
});

Then('its Prints section doesn\'t list {string}', async function (this: ThreadbearWorld, title: string) {
  await this.until(`${title} left off the project page`, (d) => loose(d).prints?.projectPage?.every((l) => !l.startsWith(`${title} `)));
});

Then('Highlights lists the Print {string} in {string}', async function (this: ThreadbearWorld, title: string, projects: string) {
  await this.until(`"${title}" under Prints in Highlights`, (d) => loose(d).panels?.pane?.sections?.some((g) => g.title === 'Prints' && g.rows.some((r) => r.title === title && r.detail === projects)));
});

Then('the rail shows Prints with a count of {int}', async function (this: ThreadbearWorld, count: number) {
  await this.until(`Prints on the rail with ${count}`, (d) => loose(d).rails?.right?.some((b) => b.title === 'Prints' && b.badge === count));
});

When('I edit the text of the Print {string} to {string}', async function (this: ThreadbearWorld, title: string, text: string) {
  await this.app.do({ cmd: 'print', id: title, do: 'edit' });
  await this.until('its source loaded', (d) => loose(d).prints?.sheet?.loaded);
  await this.app.do({ cmd: 'print', do: 'type', text: text.replace(/\\n/g, '\n') });
  await this.app.do({ cmd: 'print', do: 'save' });
});

Then('the Print editor says {string}', async function (this: ThreadbearWorld, words: string) {
  await this.until(`"${words}" in the editor`, (d) => loose(d).prints?.sheet?.error?.startsWith(words));
});

When('I open the Print {string} beside the thread', async function (this: ThreadbearWorld, title: string) {
  await this.app.do({ cmd: 'print', id: title, do: 'here' });
  await this.until('it open beside the thread', (d) => previewLine(d)?.endsWith('/index.html') ?? false);
});

When('I click the todo list\'s item {int} in version {int}', async function (this: ThreadbearWorld, item: number, version: number) {
  // What the page's link sends when it's clicked (web_panels.rs).
  await this.app.do({ cmd: 'print', do: 'link', url: `threadbear-print:toggle?v=${version}&item=${item}` });
});

Then('the Print {string} reads {string}', async function (this: ThreadbearWorld, title: string, detail: string) {
  await this.until(`"${title}" reading "${detail}"`, (d) => loose(d).prints?.list.some((p) => p.title === title && p.detail.startsWith(detail)));
});

// Several Prints at once (print_select.rs): the `print` command's `pick`
// clicks a row of the rail's list with ⌘ or Shift held, and the dump's
// `picked` and `askingDelete` say what's picked and what Delete asks about.
type Picking = { picked?: string[]; askingDelete?: string[] | null };
const picking = (d: unknown) => (loose(d).prints ?? {}) as Picking;
const printTitles = (d: unknown) => ((loose(d).prints?.list ?? []) as unknown as { title: string; projects?: string }[]);

When('I {string}-click the Print {string}', async function (this: ThreadbearWorld, key: string, title: string) {
  await this.until('the Prints listed', (d) => (loose(d).prints?.list.length ?? 0) > 0);
  await this.app.do({ cmd: 'print', id: title, do: 'pick', with: key === '⌘' ? 'cmd' : 'shift' });
});

Then('the Prints picked are {string}', async function (this: ThreadbearWorld, titles: string) {
  const want = titles ? titles.split(', ').sort() : [];
  await this.until(`picked: ${titles || 'none'}`, (d) => JSON.stringify([...(picking(d).picked ?? [])].sort()) === JSON.stringify(want));
});

When('I press Esc over the Prints', async function (this: ThreadbearWorld) {
  await this.app.do({ cmd: 'escape' });
});

When('I delete the picked Prints', async function (this: ThreadbearWorld) {
  await this.app.do({ cmd: 'print', do: 'deletePicked' });
});

Then('Delete asks once about {string}', async function (this: ThreadbearWorld, titles: string) {
  const want = titles.split(', ').sort();
  await this.until(`Delete asking about ${titles}`, (d) => JSON.stringify([...(picking(d).askingDelete ?? [])].sort()) === JSON.stringify(want));
});

When('I say Delete', async function (this: ThreadbearWorld) {
  await this.app.do({ cmd: 'print', do: 'confirm' });
});

Then('no Print is called {string}', async function (this: ThreadbearWorld, title: string) {
  await this.until(`"${title}" gone`, (d) => !printTitles(d).some((p) => p.title === title));
});

// The keys a person presses, where the keyboard is: the confirm's own
// Confirm and Cancel, not the script's `confirm`.
When('I press Return in the Delete confirm', async function (this: ThreadbearWorld) {
  await this.app.do({ cmd: 'return' });
});

When('I press Esc in the Delete confirm', async function (this: ThreadbearWorld) {
  await this.app.do({ cmd: 'escape' });
});

Then('nothing is asking about deleting Prints', async function (this: ThreadbearWorld) {
  await this.until('no Delete confirm', (d) => !picking(d).askingDelete);
});

Then('a Print is called {string}', async function (this: ThreadbearWorld, title: string) {
  await this.until(`"${title}" there`, (d) => printTitles(d).some((p) => p.title === title));
});

When('I take the picked Prints out of {string}', async function (this: ThreadbearWorld, project: string) {
  await this.app.do({ cmd: 'print', do: 'projectPicked', project, add: false });
});

Then('the Print {string} is in {string}', async function (this: ThreadbearWorld, title: string, projects: string) {
  await this.until(`"${title}" in ${projects}`, (d) => printTitles(d).some((p) => p.title === title && p.projects === projects));
});

// The real sidebar controls, scoped independently for Prints, Bears and Tables.
type SidebarList = { query: string; archived: boolean; selecting: boolean; visible: string[]; selected: string[]; busy: boolean };
const sidebarList = (d: unknown, section: string) => (d as { sidebarLists?: Record<string, SidebarList> }).sidebarLists?.[section];
When('I open the {string} bulk sidebar', async function (this: ThreadbearWorld, section: string) {
  await this.open('Tidy the imports in the uploader');
  await this.app.do({ cmd: 'panel', id: section === 'Prints' ? 'threadbear.prints' : 'threadbear.bears' });
  await this.until(`${section} loaded`, d => (sidebarList(d, section)?.visible.length ?? 0) > 0);
});
When('I use {string} in the {string} sidebar', async function (this: ThreadbearWorld, action: string, section: string) {
  await this.app.do({ cmd: 'click', title: `${action} ${section}` });
});
When('I search the {string} sidebar for {string}', async function (this: ThreadbearWorld, section: string, text: string) {
  await this.app.do({ cmd: 'click', title: `Search ${section}` });
  await this.app.do({ cmd: 'menu-key', modifiers: ['cmd'], key: 'a' });
  if (text) await this.app.do({ cmd: 'type', focused: true, text });
  else await this.app.do({cmd: 'menu-key', key: 'backspace'});
  await this.until(`${section} query changed`, d => sidebarList(d, section)?.query === text);
});
When('I click the sidebar item {string}', async function (this: ThreadbearWorld, title: string) {
  await this.app.do({ cmd: 'click', title });
});
When('I confirm the sidebar action with {string}', async function (this: ThreadbearWorld, button: string) {
  // The alert answers Return (its OK button: Archive, Unarchive, Delete) and
  // Escape (Cancel) as soon as it's up. A click had to wait out its entrance,
  // and on GitHub's slower Mac a click 300 ms in still missed Unarchive (18 Nov).
  await sleep(100);
  await this.app.do({ cmd: 'menu-key', key: button === 'Cancel' ? 'escape' : 'enter' });
  await this.until('archive action finished', d => !sidebarList(d, 'Bears')?.busy && !sidebarList(d, 'Tables')?.busy);
});
Then('the {string} sidebar has {int} selected and {int} visible', async function (this: ThreadbearWorld, section: string, selected: number, visible: number) {
  await this.until(`${section}: ${selected} selected, ${visible} visible`, d => {
    const state = sidebarList(d, section);
    return state && !state.busy && state.selected.length === selected && state.visible.length === visible;
  });
});
Then('the sidebar keeps the current thread open', async function (this: ThreadbearWorld) {
  await this.until('selection did not open a row', d => d.selection?.id === 'demo_tidy_imports');
});

When('archiving the bear {string} is refused', async function (this: ThreadbearWorld, id: string) {
  await this.app.do({cmd: 'mock', method: 'bearArchive', params: {fail: id}});
});
Then('the failed sidebar archive is explained', async function (this: ThreadbearWorld) {
  await this.until('archive error visible', d => JSON.stringify(d).includes('Archive refused for test'));
});
When('I select all sidebar rows with the keyboard', async function (this: ThreadbearWorld) {
  await this.app.do({cmd: 'menu-key', key: 'a', modifiers: ['cmd']});
});
When('I leave sidebar selection with Escape', async function (this: ThreadbearWorld) {
  await this.app.do({cmd: 'menu-key', key: 'escape'});
});
When('I open the filtered Print row menu', async function (this: ThreadbearWorld) {
  const raw = await this.app.do({cmd: 'label-point', label: 'Invoice totals by month'});
  const [x, y] = String(raw).replace(/^ok /, '').trim().split(/\s+/).map(Number);
  await this.app.do({cmd: 'click-at', x, y, right: true});
});

/** Settings' "Progress prints for long tasks", or null while it isn't shown. */
const progress = (d: unknown) => (d as { settingsWindow?: { progressPrints?: boolean | null } | null }).settingsWindow?.progressPrints;

Then('Settings says long tasks get progress Prints', async function (this: ThreadbearWorld) {
  await this.until('Progress prints for long tasks on', (d) => progress(d) === true);
});

Then('Settings says long tasks start without a progress Print', async function (this: ThreadbearWorld) {
  await this.until('Progress prints for long tasks off', (d) => progress(d) === false);
});

Then('the Versions menu for {string} lists {string}', async function (this: ThreadbearWorld, title: string, expected: string) {
  await this.until('the saved versions in order', (d) => {
    const prints = loose(d).prints;
    const id = prints?.list.find((p) => p.title === title)?.id;
    return id && prints?.versionMenu?.[id]?.join(' | ') === expected;
  });
});
