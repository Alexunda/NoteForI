// Tests af flashcards (src/lib/flashcards.ts) og datofunktionerne (src/lib/dato.ts)

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { datoFraDagsnummer, dagsnummer, plusDage } from '../src/lib/dato.ts';
import {
  MAKS_KORT,
  daekPraefiks,
  egetKortId,
  erKlar,
  laesFlashcards,
  lavRunde,
  nulstilStatus,
  optael,
  svar,
} from '../src/lib/flashcards.ts';

const IDAG = '2027-03-01';

describe('datoer', () => {
  test('plus dage, også hen over måneder og år', () => {
    assert.equal(plusDage('2027-02-27', 2), '2027-03-01');
    assert.equal(plusDage('2026-12-31', 1), '2027-01-01');
    assert.equal(plusDage('2027-03-01', -1), '2027-02-28');
    assert.equal(datoFraDagsnummer(dagsnummer('2028-02-29')), '2028-02-29');
  });
});

describe('Leitner', () => {
  test('et nyt kort, man kan, går til boks 2 og kommer igen om 2 dage', () => {
    assert.deepEqual(svar(undefined, true, IDAG), { boks: 2, naeste: '2027-03-03' });
  });

  test('et kort, man kan, flytter en boks op: 4, 8 og 16 dage', () => {
    assert.deepEqual(svar({ boks: 2, naeste: IDAG }, true, IDAG), { boks: 3, naeste: '2027-03-05' });
    assert.deepEqual(svar({ boks: 3, naeste: IDAG }, true, IDAG), { boks: 4, naeste: '2027-03-09' });
    assert.deepEqual(svar({ boks: 4, naeste: IDAG }, true, IDAG), { boks: 5, naeste: '2027-03-17' });
    assert.deepEqual(svar({ boks: 5, naeste: IDAG }, true, IDAG), { boks: 5, naeste: '2027-03-17' });
  });

  test('et kort, man ikke kan, ryger tilbage i boks 1 og er klar igen i dag', () => {
    assert.deepEqual(svar({ boks: 4, naeste: IDAG }, false, IDAG), { boks: 1, naeste: IDAG });
    assert.deepEqual(svar(undefined, false, IDAG), { boks: 1, naeste: IDAG });
  });

  test('et kort er klar på dagen og efter', () => {
    assert.equal(erKlar({ boks: 2, naeste: IDAG }, IDAG), true);
    assert.equal(erKlar({ boks: 2, naeste: '2027-02-20' }, IDAG), true);
    assert.equal(erKlar({ boks: 2, naeste: '2027-03-02' }, IDAG), false);
  });
});

describe('runder og optælling', () => {
  const ider = ['m/a#1', 'm/a#2', 'm/b#3', 'm/b#4', 'm/b#5', 'm/c#6'];
  const status = {
    'm/a#1': { boks: 3, naeste: '2027-02-28' },
    'm/a#2': { boks: 1, naeste: IDAG },
    'm/b#3': { boks: 2, naeste: '2027-03-04' },
    'k/x#9': { boks: 1, naeste: IDAG },
  };

  test('klar kort med den laveste boks først, så nye kort', () => {
    assert.deepEqual(lavRunde(ider, status, IDAG), ['m/a#2', 'm/a#1', 'm/b#4', 'm/b#5', 'm/c#6']);
    assert.deepEqual(lavRunde(ider, status, IDAG, 1), ['m/a#2', 'm/a#1', 'm/b#4']);
    assert.deepEqual(lavRunde(ider, status, IDAG, 0, 1), ['m/a#2']);
  });

  test('optælling ud fra id’erne', () => {
    assert.deepEqual(optael({ ider }, status, IDAG), { ialt: 6, nye: 3, klar: 2, bokse: [1, 1, 1, 0, 0], naeste: null });
  });

  test('optælling ud fra præfikset, når id’erne ikke er hentet', () => {
    assert.deepEqual(optael({ praefiks: 'm/b#', ialt: 3 }, status, IDAG), {
      ialt: 3,
      nye: 2,
      klar: 0,
      bokse: [0, 1, 0, 0, 0],
      naeste: null,
    });
    assert.equal(optael({ praefiks: 'm/b#', ialt: 1 }, status, IDAG).naeste, '2027-03-04');
  });

  test('præfikser for fag, emner og egne dæk', () => {
    assert.equal(daekPraefiks({ type: 'fag', fag: 'matematik' }), 'matematik/');
    assert.equal(daekPraefiks({ type: 'fag', fag: 'matematik', emne: 'matematik/logaritmer' }), 'matematik/logaritmer#');
    assert.equal(daekPraefiks({ type: 'egen', id: 'abc' }), 'egen/abc/');
    assert.equal(egetKortId('abc', 'k1'), 'egen/abc/k1');
  });

  test('nulstil fjerner kun dækkets status', () => {
    assert.deepEqual(Object.keys(nulstilStatus(status, 'm/a#')), ['m/b#3', 'k/x#9']);
  });
});

describe('gemte data', () => {
  test('tomme og rodede data', () => {
    assert.deepEqual(laesFlashcards(null), { egne: [], status: {} });
    const data = laesFlashcards({
      egne: [
        { id: 'd1', navn: '  Glosser ', kort: [{ id: 'k1', forside: ' hund ', bagside: 'dog' }, { forside: '', bagside: '' }, { id: 'k1', forside: 'kat', bagside: 'cat' }] },
        { id: 'd1', navn: '', kort: 'nej' },
        'skrald',
      ],
      status: { a: { boks: 3, naeste: '2027-03-01' }, b: { boks: 9, naeste: '2027-03-01' }, c: { boks: 2, naeste: 'i morgen' } },
    });
    assert.equal(data.egne.length, 2);
    assert.equal(data.egne[0].navn, 'Glosser');
    assert.deepEqual(data.egne[0].kort[0], { id: 'k1', forside: 'hund', bagside: 'dog' });
    assert.equal(data.egne[0].kort.length, 2);
    assert.notEqual(data.egne[0].kort[1].id, 'k1');
    assert.notEqual(data.egne[1].id, 'd1');
    assert.equal(data.egne[1].navn, 'Mit dæk');
    assert.deepEqual(data.status, { a: { boks: 3, naeste: '2027-03-01' } });
  });

  test('for mange kort skæres af', () => {
    const kort = Array.from({ length: MAKS_KORT + 10 }, (_, i) => ({ id: `k${i}`, forside: 'a', bagside: 'b' }));
    assert.equal(laesFlashcards({ egne: [{ id: 'd', navn: 'x', kort }] }).egne[0].kort.length, MAKS_KORT);
  });
});
