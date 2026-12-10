// The Connectors panel (features/connectors.feature). Its lines are what it
// draws: the gateway's machine first, then "<service>: <state>" with its
// button in brackets, and its message under it, indented.
import { Then, When } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import type { ThreadbearWorld } from '../support/world.ts';

Then("the Connectors panel's heading is {string}", async function (this: ThreadbearWorld, heading: string) {
  await this.until(`the Connectors panel headed "${heading}"`, (d) => d.connectors?.lines[0] === heading);
});

When('the outside-agent list temporarily fails', async function (this: ThreadbearWorld) {
  await this.app.do({ cmd: 'mock', method: 'connectors', params: { agentsListError: true } });
});

Then('the outside-agent refresh leaves no error banner', async function (this: ThreadbearWorld) {
  assert.equal((await this.app.dump()).error, null);
});

Then('the Connectors panel never displays the new secret', async function (this: ThreadbearWorld) {
  const d = await this.app.dump();
  assert(!JSON.stringify(d).includes('f00d'), 'the mock key must not appear in a dump');
  await this.app.do({ cmd: 'click', tipPrefix: 'Copy "Bearer"', connectors: true });
  const copied = await this.app.do({ cmd: 'clipboard' });
  assert(String(copied).includes('Bearer tba_' + 'f00d'.repeat(16)), 'copy includes the full bearer header');
});

When('I close and reopen the Connectors panel', async function (this: ThreadbearWorld) {
  await this.app.do({ cmd: 'connectors', show: false });
  await this.until('the Connectors panel closes', (d) => d.connectors?.shown === false);
  await this.app.do({ cmd: 'connectors', show: true });
  await this.until('the Connectors panel reopens', (d) => d.connectors?.shown === true);
});

Then("the Connectors panel doesn't list {string}", async function (this: ThreadbearWorld, line: string) {
  await this.until(`no "${line}" in the Connectors panel`, (d) => d.connectors !== undefined && !d.connectors.lines.includes(line));
});
