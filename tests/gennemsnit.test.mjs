// Tests af karaktergennemsnittet (src/lib/gennemsnit.ts). Reglerne står
// øverst i den fil med paragraffer.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  beregn,
  fagFraPensum,
  faktorForA,
  karakterTekst,
  laesGennemsnit,
  talTekst,
} from '../src/lib/gennemsnit.ts';

let nr = 0;
const fag = (slags, karakterer, navn = '') => ({ id: `f${(nr += 1)}`, navn, slags, karakterer });
const tæt = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

describe('vægtet gennemsnit', () => {
  test('vægten i et fag deles ligeligt mellem karaktererne', () => {
    // Engelsk A med 7 og 4 og 00 giver 3,67 i faget
    const r = beregn([fag('A', [7, 4, 0])]);
    tæt(r.foreloebigt, 11 / 3);
    tæt(r.vaegte, 2);
    assert.equal(r.antal, 3);
  });

  test('A 2, B 1,5, C 1, SRP 2 og grundforløbets prøver 0,25', () => {
    const r = beregn([
      fag('A', [10, 7, 12], 'Dansk'),
      fag('B', [4], 'Matematik'),
      fag('B', [7], 'Engelsk'),
      fag('C', [12], 'Kemi'),
      fag('SRP', [10]),
      fag('GF', [7], 'Almen sprogforståelse'),
      fag('GF', [4], 'Naturvidenskabeligt grundforløb'),
    ]);
    const sum = 29 * (2 / 3) + 4 * 1.5 + 7 * 1.5 + 12 * 1 + 10 * 2 + 7 * 0.25 + 4 * 0.25;
    const vaegte = 2 + 1.5 + 1.5 + 1 + 2 + 0.25 + 0.25;
    tæt(r.foreloebigt, sum / vaegte);
    tæt(r.vaegte, vaegte);
    assert.equal(r.antalA, 1);
    assert.equal(r.faktor, 1);
    tæt(r.eksamensresultat, r.foreloebigt);
  });

  test('karakterer, der ikke er valgt, tæller ikke med', () => {
    const r = beregn([fag('A', [12, null]), fag('B', [null])]);
    tæt(r.foreloebigt, 12);
    assert.equal(r.antal, 1);
  });

  test('ingen karakterer giver intet resultat', () => {
    const r = beregn([fag('A', [null])]);
    assert.equal(r.foreloebigt, null);
    assert.equal(r.eksamensresultat, null);
    assert.equal(r.bestaaet, null);
  });
});

describe('bestået og ekstra A-niveauer', () => {
  test('mindst 2,0 er bestået, og der rundes ikke op', () => {
    assert.equal(beregn([fag('C', [4]), fag('C', [0])]).bestaaet, true);
    assert.equal(beregn([fag('C', [2])]).bestaaet, true);
    const lige = beregn([...Array.from({ length: 19 }, () => fag('C', [2])), fag('C', [0])]);
    tæt(lige.foreloebigt, 1.9);
    assert.equal(lige.bestaaet, false);
    // 1,95 er ikke bestået, selv om det ville blive 2,0 ved afrunding
    const naesten = beregn([...Array.from({ length: 39 }, () => fag('C', [2])), fag('C', [0])]);
    tæt(naesten.foreloebigt, 1.95);
    assert.equal(naesten.bestaaet, false);
  });

  test('et gennemsnit lige under 2,0 vises ikke som 2,00', () => {
    // Tre fag på A-niveau med 02 og 02, B med 00, 02, 02 og 02, to B-fag med 02,
    // C med 4, 02 og 02, tre C-fag med 02, SRP med 02 og grundforløbet med 02 og 02.
    // Det giver 1,9951 …, som ville blive "2,00" ved afrunding.
    const r = beregn([
      ...Array.from({ length: 3 }, () => fag('A', [2, 2])),
      fag('B', [0, 2, 2, 2]),
      ...Array.from({ length: 2 }, () => fag('B', [2])),
      fag('C', [4, 2, 2]),
      ...Array.from({ length: 3 }, () => fag('C', [2])),
      fag('SRP', [2]),
      fag('GF', [2]),
      fag('GF', [2]),
    ]);
    assert.ok(r.foreloebigt < 2 && r.foreloebigt > 1.995, String(r.foreloebigt));
    assert.equal(r.foreloebigt.toFixed(2), '2.00');
    assert.equal(talTekst(r.foreloebigt), '1,99');
    assert.equal(r.bestaaet, false);
  });

  test('bestået afgøres af det foreløbige resultat, ikke af eksamensresultatet', () => {
    // Seks fag på A-niveau ganger med 1,06, men det hjælper ikke på beståkravet
    const r = beregn([
      ...Array.from({ length: 6 }, () => fag('A', [2])),
      ...Array.from({ length: 39 }, () => fag('C', [2])),
      fag('C', [0]),
    ]);
    assert.ok(r.foreloebigt < 2, String(r.foreloebigt));
    assert.ok(r.eksamensresultat >= 2, String(r.eksamensresultat));
    assert.equal(r.bestaaet, false);
  });

  test('faktoren for fag på A-niveau', () => {
    assert.equal(faktorForA(4), 1);
    assert.equal(faktorForA(5), 1.03);
    assert.equal(faktorForA(6), 1.06);
    assert.equal(faktorForA(8), 1.06);
  });

  test('fem fag på A-niveau giver eksamensresultatet ganget med 1,03', () => {
    const fem = Array.from({ length: 5 }, () => fag('A', [7]));
    const r = beregn([...fem, fag('A', [null])]);
    assert.equal(r.antalA, 5);
    tæt(r.eksamensresultat, 7 * 1.03);
    const seks = beregn([...fem, fag('A', [7])]);
    tæt(seks.eksamensresultat, 7 * 1.06);
  });
});

describe('tekster og gemte data', () => {
  test('karakterer og tal skrives på dansk', () => {
    assert.deepEqual([12, 10, 7, 4, 2, 0, -3].map(karakterTekst), ['12', '10', '7', '4', '02', '00', '-3']);
    // Resten skæres af, så tallet aldrig ser større ud, end det er
    assert.equal(talTekst(7.456), '7,45');
    assert.equal(talTekst(11 / 3), '3,66');
    assert.equal(talTekst(7.46), '7,46');
    assert.equal(talTekst(2), '2,00');
    assert.equal(talTekst(1.03), '1,03');
    assert.equal(talTekst(1.06), '1,06');
    assert.equal(talTekst(0), '0,00');
    assert.equal(talTekst(-0.001), '-0,01');
    assert.equal(talTekst(-1.5), '-1,50');
  });

  test('rodede data bliver rettet eller sprunget over', () => {
    const data = laesGennemsnit({
      fag: [
        { id: 'a', navn: '  Dansk ', slags: 'A', karakterer: [10, 5, 7, 4, 12, 2] },
        { id: 'a', navn: 'Dublet-id', slags: 'B', karakterer: [] },
        { id: 'c', navn: 'SRP', slags: 'SRP', karakterer: [10, 12] },
        { navn: 'Ukendt', slags: 'D', karakterer: [7] },
        null,
      ],
    });
    assert.equal(data.fag.length, 3);
    assert.deepEqual(data.fag[0], { id: 'a', navn: 'Dansk', slags: 'A', karakterer: [10, null, 7, 4] });
    assert.notEqual(data.fag[1].id, 'a');
    assert.deepEqual(data.fag[1].karakterer, [null]);
    assert.deepEqual(data.fag[2].karakterer, [10]);
    assert.deepEqual(laesGennemsnit(null), { fag: [] });
  });

  test('fag fra pensumtjeklisten kommer kun med én gang', () => {
    const eksisterende = [fag('A', [7], 'Dansk')];
    const nye = fagFraPensum(
      [
        { navn: 'dansk', niveau: 'A' },
        { navn: 'Matematik', niveau: 'A' },
        { navn: 'Matematik', niveau: 'A' },
        { navn: 'Kemi', niveau: 'B' },
      ],
      eksisterende,
      new Set(eksisterende.map((f) => f.id)),
    );
    assert.deepEqual(
      nye.map((f) => [f.navn, f.slags, f.karakterer]),
      [
        ['Matematik', 'A', [null]],
        ['Kemi', 'B', [null]],
      ],
    );
  });
});
