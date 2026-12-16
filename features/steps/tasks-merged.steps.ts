// fork: tasks. One Tasks' board columns (features/tasks-merged.feature).
import { Then, When } from '@cucumber/cucumber';
import type { ThreadbearWorld } from '../support/world.ts';

type Label = { label: string };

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
