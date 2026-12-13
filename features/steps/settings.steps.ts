// The Settings window (features/settings.feature).
import { Then, When } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import type { ThreadbearWorld } from '../support/world.ts';

/** The Settings window while it's open, from either app's dump. */
type SettingsInfo = { tab: string; search?: string; searchResults?: string[]; generalSearch?: string; instructions?: string; instructionsStatus?: string; accent?: string; accentCustom?: string | null; accentWarning?: boolean; backgroundDark?: string | null; backgroundLight?: string | null; backgroundWarning?: boolean; windowBackground?: string; compact?: boolean; keepAwake?: boolean | null; fullSync?: boolean | null; printsWhenAsked?: boolean | null; spareWeek?: boolean | null; quietInbox?: boolean | null; prAutoFix?: boolean | null; prAutoFixAlso?: string[] | null; prAutoFixNever?: string[] | null; outsideHold?: boolean | null; modelWeeks?: { switch: string; on: boolean } | null; privateFolders?: string[] | null; labReviewers?: string[] | null; labPanel?: string[] | null; experiments?: Array<{ id: string; name: string; on: boolean }> | null };
const shown = (d: unknown) => (d as { settingsWindow?: SettingsInfo | null }).settingsWindow;

Then('Settings is inside the main window', async function (this: ThreadbearWorld) {
  const main = await this.app.do({ cmd: 'window' });
  const settings = await this.app.do({ cmd: 'window', settings: true });
  assert.deepEqual(settings, main);
  await this.until('Settings page drawn inside the main window', (d) => (d as { settingsPageDrawn?: boolean }).settingsPageDrawn === true);
});

When('I leave the Settings page', async function (this: ThreadbearWorld) {
  await this.app.do({ cmd: 'click', tip: 'Back to the previous view' });
});

Then('Settings is closed and thread {string} is still open', async function (this: ThreadbearWorld, id: string) {
  await this.until('Settings closed over the same thread', (d) => !shown(d) && d.selection?.id === id);
});

When('I open Settings', async function (this: ThreadbearWorld) {
  await this.app.do({ cmd: 'settings' });
  await this.until('the Settings window', (d) => shown(d));
});

When('I open Settings on {string}', async function (this: ThreadbearWorld, tab: string) {
  await this.app.do({ cmd: 'settings', tab });
  await this.until(`Settings on ${tab}`, (d) => shown(d)?.tab === tab);
});

Then('Settings shows {string}', async function (this: ThreadbearWorld, tab: string) {
  await this.until(`Settings on ${tab}`, (d) => shown(d)?.tab === tab);
});

When('I search Settings for {string}', async function (this: ThreadbearWorld, query: string) {
  await this.app.do({ cmd: 'settings', search: query });
  await this.until(`Settings searching "${query}"`, (d) => shown(d)?.search === query);
});

Then('Settings search lists {string}', async function (this: ThreadbearWorld, title: string) {
  await this.until(`Settings search listing "${title}"`, (d) => Boolean(shown(d)?.searchResults?.includes(title)));
});

Then('Settings search is empty', async function (this: ThreadbearWorld) {
  await this.until('Settings search cleared', (d) => (shown(d)?.search ?? '') === '');
});

When('I press {string} in Settings', async function (this: ThreadbearWorld, tip: string) {
  // Tall enough for every section of General: a switch scrolled out of sight
  // can't be clicked, by a script any more than by a person (Sleep went below
  // the window's 620 points as Quitting, Notifications and Instructions came in).
  // Wide enough for the sidebar and side pane too: Settings shares the main
  // window now, and at 880 its rows squeezed to a letter a line, with the
  // reviewers' buttons cut off. Tall enough for every row Mike's release added.
  await this.app.do({ cmd: 'resize', settings: true, w: 1500, h: 1600 });
  await this.app.do({ cmd: 'click', tipPrefix: tip, settings: true });
});

Then('Settings says the Mac is kept awake', async function (this: ThreadbearWorld) {
  await this.until('Keep the Mac awake on', (d) => shown(d)?.keepAwake === true);
});

Then("Settings says the Mac isn't kept awake", async function (this: ThreadbearWorld) {
  await this.until('Keep the Mac awake off', (d) => shown(d)?.keepAwake === false);
});

Then('Settings says full sync is off', async function (this: ThreadbearWorld) {
  await this.until('Full sync off', (d) => shown(d)?.fullSync === false);
});

Then('Settings says full sync is on', async function (this: ThreadbearWorld) {
  await this.until('Full sync on', (d) => shown(d)?.fullSync === true);
});

Then('Settings says Prints are made without asking', async function (this: ThreadbearWorld) {
  await this.until('Only make Prints when I ask off', (d) => shown(d)?.printsWhenAsked === false);
});

Then('Settings says Prints are only made when I ask', async function (this: ThreadbearWorld) {
  await this.until('Only make Prints when I ask on', (d) => shown(d)?.printsWhenAsked === true);
});

Then('Settings says Quiet inbox is off', async function (this: ThreadbearWorld) {
  await this.until('Quiet inbox off', (d) => shown(d)?.quietInbox === false);
});

Then('Settings says Quiet inbox is on', async function (this: ThreadbearWorld) {
  await this.until('Quiet inbox on', (d) => shown(d)?.quietInbox === true);
});

Then('Settings says pull requests a thread opens are fixed', async function (this: ThreadbearWorld) {
  await this.until('PR auto-fix on', (d) => shown(d)?.prAutoFix === true);
});

Then("Settings says pull requests a thread opens aren't fixed", async function (this: ThreadbearWorld) {
  await this.until('PR auto-fix off', (d) => shown(d)?.prAutoFix === false);
});

// The two repo boxes under the switch: typed and Return pressed.
When('I type {string} as the repos pull requests are {word} fixed in', async function (this: ThreadbearWorld, text: string, which: string) {
  await this.until('the repo boxes', (d) => Array.isArray(shown(d)?.prAutoFixAlso));
  await this.app.do({ cmd: 'settings', [which === 'never' ? 'prAutoFixNever' : 'prAutoFixAlso']: text });
});

Then('Settings says pull requests are {word} fixed in {string}', async function (this: ThreadbearWorld, which: string, repos: string) {
  await this.until(`pull requests ${which} fixed in "${repos}"`, (d) => (which === 'never' ? shown(d)?.prAutoFixNever : shown(d)?.prAutoFixAlso)?.join(' | ') === repos);
});

Then('Settings says a thread is held after an email', async function (this: ThreadbearWorld) {
  await this.until('email hold on', (d) => shown(d)?.outsideHold === true);
});

Then("Settings says a thread isn't held after an email", async function (this: ThreadbearWorld) {
  await this.until('email hold off', (d) => shown(d)?.outsideHold === false);
});

Then('Settings lists the private folder {string}', async function (this: ThreadbearWorld, folder: string) {
  await this.until(`${folder} kept private`, (d) => shown(d)?.privateFolders?.includes(folder));
});

Then('Settings lists no private folders', async function (this: ThreadbearWorld) {
  await this.until('no private folders', (d) => shown(d)?.privateFolders?.length === 0);
});

// Who reviews code, by provider, in order (Settings > General > Code review).
Then('Settings lists the reviewers {string}', async function (this: ThreadbearWorld, list: string) {
  const want = list.split(',').map((p) => p.trim());
  await this.until(`reviewers ${list}`, (d) => JSON.stringify(shown(d)?.labReviewers) === JSON.stringify(want));
});

// Every change's Add Reviewer (by its tip, so not Big or risky changes' one), opened and picked from as a person does.
When('I pick {string} from Add Reviewer in Settings', async function (this: ThreadbearWorld, title: string) {
  await this.app.do({ cmd: 'resize', settings: true, w: 880, h: 1600 });
  await this.app.do({ cmd: 'click', tipPrefix: 'Add a reviewer on the model you pick, at the end of the list', settings: true });
  await this.app.do({ cmd: 'click', title, settings: true });
});

// Where the keyboard is in the Settings window: its list of sections, as it opens.
When('I press the {word} arrow in Settings', async function (this: ThreadbearWorld, dir: string) {
  await this.app.do({ cmd: 'arrow', dir, settings: true });
});

When('the next Instructions save will fail', async function (this: ThreadbearWorld) {
  await this.app.do({ cmd: 'mock', method: 'instructions', params: { failNext: true } });
});

When('I replace Instructions with {string} and immediately leave Settings', async function (this: ThreadbearWorld, text: string) {
  await this.app.do({ cmd: 'click', tip: "What every thread's agent should always keep in mind", settings: true });
  await this.app.do({ cmd: 'type', focused: true, replace: true, text });
  await this.app.do({ cmd: 'settings', close: true });
});

Then('the Instructions save failure is shown in the main window', async function (this: ThreadbearWorld) {
  await this.until('Instructions save error after closing Settings', (d) => !shown(d) && d.error?.includes("Couldn't save instructions"));
});

Then('Instructions still says {string}', async function (this: ThreadbearWorld, text: string) {
  await this.until('the unsaved Instructions restored', (d) => shown(d)?.instructions === text);
});

Then('the Instructions edit is saved after retrying', async function (this: ThreadbearWorld) {
  await this.until('Instructions saved', (d) => shown(d)?.instructionsStatus === 'Saved');
});

Then('an automatic update waits for the Instructions edit', async function (this: ThreadbearWorld) {
  const state = JSON.parse(await this.app.do({ cmd: 'updates', restartCheck: true })) as { hasDrafts: boolean };
  assert.equal(state.hasDrafts, true);
});

// Appearance's accent and spacing, this app's own (GPUI only).
Then('Settings says the accent is {string}', async function (this: ThreadbearWorld, accent: string) {
  await this.until(`the accent ${accent}`, (d) => shown(d)?.accent === accent);
});

Then('Settings says the spacing is compact', async function (this: ThreadbearWorld) {
  await this.until('Compact spacing', (d) => shown(d)?.compact === true);
});

When('I set the custom accent hex to {string}', async function (this: ThreadbearWorld, hex: string) {
  await this.app.do({ cmd: 'accent-hex', hex });
});

When('I set the custom background hex to {string}', async function (this: ThreadbearWorld, hex: string) {
  await this.app.do({ cmd: 'background-hex', hex });
});

Then('Settings says the custom accent is {string}', async function (this: ThreadbearWorld, hex: string) {
  await this.until(`custom accent ${hex}`, (d) => shown(d)?.accentCustom === hex);
});

Then('Settings says there is an accent contrast warning', async function (this: ThreadbearWorld) {
  await this.until('accent contrast warning', (d) => shown(d)?.accentWarning === true);
});

Then('Settings says there is no accent contrast warning', async function (this: ThreadbearWorld) {
  await this.until('no accent contrast warning', (d) => shown(d)?.accentWarning === false);
});

Then('Settings says the dark background is {string}', async function (this: ThreadbearWorld, hex: string) {
  await this.until(`dark background ${hex}`, (d) => shown(d)?.backgroundDark === hex);
});

Then('Settings says the light background is {string}', async function (this: ThreadbearWorld, hex: string) {
  await this.until(`light background ${hex}`, (d) => shown(d)?.backgroundLight === hex);
});

Then('Settings says the window background is {string}', async function (this: ThreadbearWorld, hex: string) {
  await this.until(`window background ${hex}`, (d) => shown(d)?.windowBackground === hex);
});

Then('Settings says there is a background contrast warning', async function (this: ThreadbearWorld) {
  await this.until('background contrast warning', (d) => shown(d)?.backgroundWarning === true);
});

Then('Settings says there is no background contrast warning', async function (this: ThreadbearWorld) {
  await this.until('no background contrast warning', (d) => shown(d)?.backgroundWarning === false);
});

// Settings > General > Usage (features/usage.feature).
Then('Settings says spare week nudges are {word}', async function (this: ThreadbearWorld, state: string) {
  await this.until(`spare week nudges ${state}`, (d) => shown(d)?.spareWeek === (state === 'on'));
});

Then("Settings' {string} switch is {word}", async function (this: ThreadbearWorld, words: string, state: string) {
  await this.until(`"${words}" ${state}`, (d) => shown(d)?.modelWeeks?.switch === words && shown(d)?.modelWeeks?.on === (state === 'on'));
});

When('I search General settings for {string}', async function (this: ThreadbearWorld, words: string) {
  await this.app.do({ cmd: 'settings', search: words });
  await this.until(`General search "${words}"`, (d) => shown(d)?.generalSearch === words);
});

When('I press {string} in Settings without resizing', async function (this: ThreadbearWorld, tip: string) {
  await this.app.do({ cmd: 'click', tipPrefix: tip, settings: true });
});

Then('Settings says the experiment {string} is {word}', async function (this: ThreadbearWorld, id: string, state: string) {
  await this.until(`experiment ${id} ${state}`, (d) => shown(d)?.experiments?.find((e) => e.id === id)?.on === (state === 'on'));
});

