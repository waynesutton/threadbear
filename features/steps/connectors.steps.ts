// Settings › Connectors (features/connectors.feature). Its lines are what it
// draws: the heading first, then "<service>: <state>" with its
// button in brackets, and its message under it, indented.
import { Given, Then, When } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import type { ThreadbearWorld } from '../support/world.ts';

Then("Settings › Connectors' heading is {string}", async function (this: ThreadbearWorld, heading: string) {
  await this.until(`Connectors headed "${heading}"`, (d) => d.connectors?.lines[0] === heading);
});

Then('Settings › Connectors lists {string}', async function (this: ThreadbearWorld, line: string) {
  await this.until(`"${line}" in Connectors`, (d) => d.connectors?.lines.includes(line));
});

Then("Settings › Connectors doesn't list {string}", async function (this: ThreadbearWorld, line: string) {
  await this.until(`no "${line}" in Connectors`, (d) => d.connectors !== undefined && !d.connectors.lines.includes(line));
});

// A press on one of the section's controls, by its tooltip, in the Settings
// window (outside agents' keys live under the gateway's services there).
When('I press {string} in Settings › Connectors', async function (this: ThreadbearWorld, tip: string) {
  await this.until('Settings on Connectors', (d) => d.connectors?.shown === true);
  await this.app.do({ cmd: 'click', tipPrefix: tip, settings: true });
});

When('the outside-agent list temporarily fails', async function (this: ThreadbearWorld) {
  await this.app.do({ cmd: 'mock', method: 'connectors', params: { agentsListError: true } });
});

Then('the outside-agent refresh leaves no error banner', async function (this: ThreadbearWorld) {
  assert.equal((await this.app.dump()).error, null);
});

Then('Settings › Connectors never displays the new secret', async function (this: ThreadbearWorld) {
  const d = await this.app.dump();
  assert(!JSON.stringify(d).includes('f00d'), 'the mock key must not appear in a dump');
  await this.app.do({ cmd: 'click', tipPrefix: 'Copy "Bearer"', settings: true });
  const copied = await this.app.do({ cmd: 'clipboard' });
  assert(String(copied).includes('Bearer tba_' + 'f00d'.repeat(16)), 'copy includes the full bearer header');
});

When('I close and reopen Settings › Connectors', async function (this: ThreadbearWorld) {
  await this.app.do({ cmd: 'connectors', show: false });
  await this.until('Settings closes', (d) => d.connectors?.shown === false);
  await this.app.do({ cmd: 'connectors', show: true });
  await this.until('Settings reopens on Connectors', (d) => d.connectors?.shown === true);
});

Given('I have no connectors yet', async function (this: ThreadbearWorld) {
  const services = [['gmail', 'Gmail'], ['deepwiki', 'DeepWiki']].map(([id, title]) => ({ id, title, state: 'disabled', enabled: false }));
  await this.app.do({ cmd: 'mock', method: 'connectors', params: { state: 'off', shared: { state: 'available', services } } });
});

// Slack works only through an app the user makes (setup: "agent").
Given('Slack needs an app of my own', async function (this: ThreadbearWorld) {
  const services = [
    ...[['gmail', 'Gmail'], ['deepwiki', 'DeepWiki']].map(([id, title]) => ({ id, title, state: 'disabled', enabled: false })),
    { id: 'slack', title: 'Slack', state: 'disabled', enabled: false, setup: 'agent' },
  ];
  await this.app.do({ cmd: 'mock', method: 'connectors', params: { state: 'off', shared: { state: 'available', services } } });
});

Given('the same host reports my connectors both ways', async function (this: ThreadbearWorld) {
  const services = [
    { id: 'gmail', title: 'Gmail (Personal)', state: 'connected', enabled: true },
    { id: 'second', title: 'Gmail (Work)', state: 'signed_out', enabled: true },
    { id: 'custom', title: 'Team docs', state: 'connected', enabled: true },
  ];
  const shared = { state: 'remote', origin: 'https://mac-mini.example.ts.net:8443/', services };
  await this.app.do({ cmd: 'mock', method: 'connectors', params: { services, shared } });
});
