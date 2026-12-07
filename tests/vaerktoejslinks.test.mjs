// Tjekker, at linkene fra grafværktøjets resultater (src/data/vaerktoejslinks.ts)
// peger på en emneside og et begreb eller en formel, der findes. Linktjekket
// efter buildet kan ikke se dem, fordi de står inde i en Preact-ø.

import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { test } from 'node:test';
import { VAERKTOEJSLINKS } from '../src/data/vaerktoejslinks.ts';
import { slug } from '../src/lib/emneside.ts';

for (const [noegle, link] of Object.entries(VAERKTOEJSLINKS)) {
  test(`${noegle}: ${link.sti}`, () => {
    const match = /^\/fag\/([a-z]+)\/([a-z0-9-]+)\/#((begreb|formel)-[a-z0-9-]+)$/.exec(link.sti);
    assert.ok(match, 'stien skal have formen /fag/<fag>/<emne>/#begreb-… eller #formel-…');
    const [, fag, emne, anker, slags] = match;
    const fil = new URL(`../src/content/emner/${fag}/${emne}.mdx`, import.meta.url);
    assert.ok(existsSync(fil), `emnet ${fag}/${emne} findes ikke`);
    const komponent = slags === 'begreb' ? 'Begreb' : 'Formel';
    const navne = [...readFileSync(fil, 'utf8').matchAll(new RegExp(`<${komponent} navn="([^"]+)"`, 'g'))].map((m) => m[1]);
    assert.ok(
      navne.some((navn) => `${slags}-${slug(navn)}` === anker),
      `${anker} findes ikke på siden. Der er: ${navne.map((n) => `${slags}-${slug(n)}`).join(', ')}`,
    );
  });
}
