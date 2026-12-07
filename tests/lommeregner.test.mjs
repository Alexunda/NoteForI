// Tests af lommeregnerens data (src/lib/lommeregner.ts): historikken og
// indsætning ved markøren.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { laesLommeregner, MAKS_HISTORIK, saetInd, sletFoer, tilfoej } from '../src/lib/lommeregner.ts';

const post = (udtryk, svar = '1', vinkel = null) => ({ udtryk, svar, vinkel });

describe('gemte data', () => {
  test('tomme eller ugyldige data giver grader og ingen historik', () => {
    for (const raa of [null, undefined, 'tekst', 42, [], { vinkel: 'gon', historik: 'nej' }]) {
      assert.deepEqual(laesLommeregner(raa), { vinkel: 'grader', historik: [] });
    }
  });

  test('gyldige data læses, og ugyldige poster springes over', () => {
    const data = laesLommeregner({
      vinkel: 'radianer',
      historik: [post('sin(1)', '0,8414709848', 'radianer'), { udtryk: 2 }, post('  '), post('2+3', '5', 'meter'), null],
    });
    assert.equal(data.vinkel, 'radianer');
    assert.deepEqual(data.historik, [post('sin(1)', '0,8414709848', 'radianer'), post('2+3', '5', null)]);
  });

  test('der læses højst så mange poster, som der gemmes', () => {
    const mange = Array.from({ length: MAKS_HISTORIK + 10 }, (_, i) => post(`${i}`));
    assert.equal(laesLommeregner({ historik: mange }).historik.length, MAKS_HISTORIK);
  });
});

describe('historikken', () => {
  test('det nyeste står øverst, og de ældste forsvinder', () => {
    let historik = [];
    for (let i = 0; i < MAKS_HISTORIK + 5; i++) historik = tilfoej(historik, post(`${i}`));
    assert.equal(historik.length, MAKS_HISTORIK);
    assert.equal(historik[0].udtryk, `${MAKS_HISTORIK + 4}`);
    assert.equal(historik.at(-1).udtryk, '5');
  });

  test('det samme regnestykke to gange i træk kommer kun med én gang', () => {
    const en = tilfoej([], post('sin(30)', '0,5', 'grader'));
    assert.equal(tilfoej(en, post('sin(30)', '0,5', 'grader')).length, 1);
    // I en anden vinkelenhed er det et nyt regnestykke
    assert.equal(tilfoej(en, post('sin(30)', '−0,9880316241', 'radianer')).length, 2);
  });
});

describe('indsætning ved markøren', () => {
  test('tegn sættes ind, hvor markøren står', () => {
    assert.deepEqual(saetInd('2+3', 1, 1, '·'), { tekst: '2·+3', markoer: 2 });
    assert.deepEqual(saetInd('', 0, 0, 'sin('), { tekst: 'sin(', markoer: 4 });
  });

  test('det markerede erstattes', () => {
    assert.deepEqual(saetInd('2+3', 0, 1, '5'), { tekst: '5+3', markoer: 1 });
  });

  test('en markør uden for teksten flyttes ind i den', () => {
    assert.deepEqual(saetInd('12', 9, 9, '3'), { tekst: '123', markoer: 3 });
  });

  test('slet fjerner tegnet før markøren eller det markerede', () => {
    assert.deepEqual(sletFoer('123', 3, 3), { tekst: '12', markoer: 2 });
    assert.deepEqual(sletFoer('123', 0, 0), { tekst: '123', markoer: 0 });
    assert.deepEqual(sletFoer('123', 0, 2), { tekst: '3', markoer: 0 });
  });
});
