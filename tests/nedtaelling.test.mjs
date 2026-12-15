// Tests af nedtællingen (src/lib/nedtaelling.ts)

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  MAKS_EKSAMENER,
  MAKS_NAVN,
  dageTekst,
  dageTil,
  datoForDag,
  datoTekst,
  erDato,
  laesEksamener,
  naesteEksamen,
  opdel,
} from '../src/lib/nedtaelling.ts';

describe('datoer', () => {
  test('gyldige og ugyldige datoer', () => {
    assert.equal(erDato('2027-05-20'), true);
    assert.equal(erDato('2028-02-29'), true);
    assert.equal(erDato('2027-02-29'), false);
    assert.equal(erDato('2027-13-01'), false);
    assert.equal(erDato('20-05-2027'), false);
    assert.equal(erDato(''), false);
  });

  test('dage til en dato, også hen over sommertid og nytår', () => {
    assert.equal(dageTil('2027-03-29', '2027-03-27'), 2);
    assert.equal(dageTil('2027-10-31', '2027-10-30'), 1);
    assert.equal(dageTil('2027-01-01', '2026-12-31'), 1);
    assert.equal(dageTil('2027-05-20', '2027-05-20'), 0);
    assert.equal(dageTil('2027-05-19', '2027-05-20'), -1);
    assert.equal(dageTil('2027-02-30', '2027-05-20'), null);
  });

  test('dagens dato i brugerens tidszone', () => {
    assert.equal(datoForDag(new Date(2027, 0, 5, 23, 59)), '2027-01-05');
    assert.equal(datoForDag(new Date(2027, 11, 31, 0, 0)), '2027-12-31');
  });

  test('tekster til dage og datoer', () => {
    assert.equal(dageTekst(0), 'i dag');
    assert.equal(dageTekst(1), 'i morgen');
    assert.equal(dageTekst(12), 'om 12 dage');
    assert.equal(dageTekst(-1), 'i går');
    assert.equal(dageTekst(-3), 'for 3 dage siden');
    // Den præcise tekst afhænger af browserens datobibliotek, så kun delene tjekkes
    assert.match(datoTekst('2027-05-20'), /^torsdag.* 20\. maj 2027$/);
    assert.match(datoTekst('2027-05-20', false), /^torsdag.* 20\. maj$/);
    assert.equal(datoTekst('2027-02-30'), '2027-02-30');
  });
});

describe('gemte data', () => {
  test('tomme og rodede data giver en tom liste', () => {
    assert.deepEqual(laesEksamener(null), []);
    assert.deepEqual(laesEksamener({}), []);
    assert.deepEqual(laesEksamener({ eksamener: 'nej' }), []);
    assert.deepEqual(laesEksamener([]), []);
  });

  test('eksamener uden gyldig dato springes over, og navne renses', () => {
    const data = {
      eksamener: [
        { navn: '  Matematik A,   skriftlig ', dato: '2027-05-20' },
        { navn: 'Ingen dato' },
        { navn: 'Forkert dato', dato: '2027-02-30' },
        { navn: 42, dato: '2027-06-01' },
        null,
      ],
    };
    assert.deepEqual(laesEksamener(data), [
      { navn: 'Matematik A, skriftlig', dato: '2027-05-20' },
      { navn: '', dato: '2027-06-01' },
    ]);
  });

  test('for lange navne og for mange eksamener skæres af', () => {
    const lang = 'x'.repeat(MAKS_NAVN + 20);
    const mange = Array.from({ length: MAKS_EKSAMENER + 5 }, () => ({ navn: lang, dato: '2027-05-20' }));
    const laest = laesEksamener({ eksamener: mange });
    assert.equal(laest.length, MAKS_EKSAMENER);
    assert.equal(laest[0].navn.length, MAKS_NAVN);
  });
});

describe('rækkefølge', () => {
  const eksamener = [
    { navn: 'Dansk A, mundtlig', dato: '2027-06-10' },
    { navn: 'Kemi B', dato: '2027-01-10' },
    { navn: 'Matematik A, skriftlig', dato: '2027-05-20' },
    { navn: 'Samfundsfag A, skriftlig', dato: '2027-05-20' },
    { navn: 'Engelsk', dato: '2026-12-01' },
  ];

  test('kommende med den næste først og overståede med den seneste først', () => {
    const { kommende, overstaaede } = opdel(eksamener, '2027-03-01');
    assert.deepEqual(
      kommende.map((e) => [e.navn, e.dage, e.nr]),
      [
        ['Matematik A, skriftlig', 80, 2],
        ['Samfundsfag A, skriftlig', 80, 3],
        ['Dansk A, mundtlig', 101, 0],
      ],
    );
    assert.deepEqual(
      overstaaede.map((e) => e.navn),
      ['Kemi B', 'Engelsk'],
    );
  });

  test('en eksamen i dag er den næste', () => {
    assert.equal(naesteEksamen(eksamener, '2027-05-20')?.navn, 'Matematik A, skriftlig');
    assert.equal(naesteEksamen(eksamener, '2027-05-20')?.dage, 0);
  });

  test('ingen kommende eksamener giver null', () => {
    assert.equal(naesteEksamen(eksamener, '2027-07-01'), null);
    assert.equal(naesteEksamen([], '2027-07-01'), null);
  });
});
