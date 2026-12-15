// Tests af læseplanen (src/lib/laeseplan.ts)
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  MAKS_DAGE,
  fordel,
  fremgang,
  laesLaeseplan,
  lavIgen,
  naesteDag,
  planFejl,
  sorter,
  standardStart,
} from '../src/lib/laeseplan.ts';

const f = (navn, status) => ({ id: navn, navn, status });
const navne = (dag) => dag.opgaver.map((o) => `${o.type}:${o.navn}`);

describe('rækkefølge og start', () => {
  test('rød først, så gul og grøn, ellers samme rækkefølge', () => {
    const sorteret = sorter([f('a', 'groen'), f('b', 'gul'), f('c', 'roed'), f('d', 'gul'), f('e', 'roed')]);
    assert.deepEqual(sorteret.map((x) => x.navn), ['c', 'e', 'b', 'd', 'a']);
  });

  test('planen starter i dag eller fire uger før eksamen', () => {
    assert.equal(standardStart('2027-05-01', '2027-05-20'), '2027-05-01');
    assert.equal(standardStart('2027-03-01', '2027-05-20'), '2027-04-22');
    assert.equal(standardStart('2027-04-22', '2027-05-20'), '2027-04-22');
  });

  test('fejl, når planen ikke kan laves', () => {
    const idag = '2027-05-01';
    assert.equal(planFejl(idag, '2027-05-20', idag, 3), null);
    assert.match(planFejl(idag, '', idag, 3), /Vælg en eksamen/);
    assert.match(planFejl(idag, '2027-04-30', idag, 3), /overstået/);
    assert.match(planFejl(idag, idag, idag, 3), /i dag/);
    assert.match(planFejl('2027-04-30', '2027-05-20', idag, 3), /før i dag/);
    assert.match(planFejl('2027-05-20', '2027-05-20', idag, 3), /før eksamensdagen/);
    assert.match(planFejl(idag, '2027-12-31', idag, 3), new RegExp(`${MAKS_DAGE} dage`));
    assert.match(planFejl(idag, '2027-05-20', idag, 0), /mindst ét forløb/);
  });
});

describe('fordeling', () => {
  test('med dage nok: én opgave pr. dag, gentagelse af rød og gul og overblik til sidst', () => {
    const dage = fordel([f('A', 'groen'), f('B', 'roed'), f('C', 'gul')], '2027-05-01', '2027-05-11');
    assert.equal(dage.length, 10);
    assert.equal(dage[0].dato, '2027-05-01');
    assert.equal(dage.at(-1).dato, '2027-05-10');
    const alle = dage.flatMap(navne);
    assert.deepEqual(alle, ['laes:B', 'laes:C', 'laes:A', 'gentag:B', 'gentag:C', 'overblik:']);
    // Højst én opgave pr. dag, og overblikket er dagen før eksamen
    assert.ok(dage.every((d) => d.opgaver.length <= 1));
    assert.deepEqual(navne(dage.at(-1)), ['overblik:']);
    assert.ok(dage.every((d) => d.klaret === false));
  });

  test('opgaverne spredes jævnt ud', () => {
    const dage = fordel([f('A', 'groen'), f('B', 'groen')], '2027-05-01', '2027-05-09');
    // 8 dage: 7 til opgaver og overblik på dag 8. Ingen gentagelse af grønne.
    assert.deepEqual(dage.map((d) => navne(d).join(',')), ['laes:A', '', '', 'laes:B', '', '', '', 'overblik:']);
  });

  test('flere forløb end dage giver flere forløb pr. dag', () => {
    const forloeb = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((n) => f(n, 'roed'));
    const dage = fordel(forloeb, '2027-05-01', '2027-05-04');
    assert.equal(dage.length, 3);
    assert.deepEqual(dage.map((d) => d.opgaver.length), [3, 2, 2]);
    assert.deepEqual(dage.flatMap(navne), forloeb.map((x) => `laes:${x.navn}`));
    assert.ok(!dage.flatMap(navne).includes('overblik:'));
  });

  test('lige nok dage: ingen overblik og ingen gentagelse', () => {
    const dage = fordel([f('a', 'roed'), f('b', 'roed'), f('c', 'gul')], '2027-05-01', '2027-05-05');
    assert.deepEqual(dage.flatMap(navne), ['laes:a', 'laes:b', 'laes:c']);
  });

  test('der gentages kun, så længe der er plads', () => {
    const forloeb = ['a', 'b', 'c', 'd'].map((n) => f(n, 'roed'));
    const dage = fordel(forloeb, '2027-05-01', '2027-05-08');
    // 7 dage: 6 til opgaver, 4 læsninger og 2 gentagelser
    assert.deepEqual(dage.flatMap(navne), ['laes:a', 'laes:b', 'laes:c', 'laes:d', 'gentag:a', 'gentag:b', 'overblik:']);
  });

  test('én dag til eksamen: alt på samme dag', () => {
    const dage = fordel([f('a', 'gul'), f('b', 'roed')], '2027-05-01', '2027-05-02');
    assert.equal(dage.length, 1);
    assert.deepEqual(navne(dage[0]), ['laes:b', 'laes:a']);
  });

  test('ingen dage eller forløb giver en tom plan', () => {
    assert.deepEqual(fordel([f('a', 'roed')], '2027-05-02', '2027-05-02'), []);
    assert.deepEqual(fordel([], '2027-05-01', '2027-05-10'), []);
  });

  test('dage over sommertid og nytår', () => {
    const dage = fordel([f('a', 'roed')], '2026-12-30', '2027-01-03');
    assert.deepEqual(dage.map((d) => d.dato), ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
    const sommer = fordel([f('a', 'roed')], '2027-03-27', '2027-03-30');
    assert.deepEqual(sommer.map((d) => d.dato), ['2027-03-27', '2027-03-28', '2027-03-29']);
  });
});

describe('fremgang og ny plan', () => {
  const plan = () => ({
    id: 'p1',
    navn: 'Matematik A',
    eksamen: '2027-05-11',
    fag: 'Matematik',
    fagId: 'm1',
    forloeb: [f('A', 'groen'), f('B', 'roed'), f('C', 'gul')],
    dage: fordel([f('A', 'groen'), f('B', 'roed'), f('C', 'gul')], '2027-05-01', '2027-05-11'),
  });

  test('fremgang tæller kun dage med opgaver', () => {
    const p = plan();
    p.dage[0].klaret = true;
    const r = fremgang(p, '2027-05-04');
    assert.equal(r.dage, 6);
    assert.equal(r.klaret, 1);
    // Dag 2 og 3 har opgaver og er ikke klaret
    assert.equal(r.bagud, p.dage.slice(1, 3).filter((d) => d.opgaver.length > 0).length);
  });

  test('næste dag med opgaver', () => {
    const p = plan();
    const dag = naesteDag(p, '2027-05-01');
    assert.equal(dag.dato, '2027-05-01');
    const senere = naesteDag(p, '2027-05-11');
    assert.equal(senere, null);
  });

  test('lav planen igen fra i dag med ny status', () => {
    const p = plan();
    p.dage[0].klaret = true;
    const ny = lavIgen(p, [f('A', 'groen'), f('B', 'groen'), f('C', 'gul')], '2027-05-05');
    assert.equal(ny.dage[0].dato, '2027-05-01');
    assert.equal(ny.dage[0].klaret, true);
    // Dage før start, der ikke er klaret, er væk
    assert.equal(ny.dage[1].dato, '2027-05-05');
    assert.deepEqual(ny.dage.slice(1).flatMap(navne), ['laes:C', 'laes:A', 'laes:B', 'gentag:C', 'overblik:']);
    assert.equal(ny.forloeb[1].status, 'groen');
  });
});

describe('gemte data', () => {
  test('rodede data bliver rettet eller sprunget over', () => {
    const data = laesLaeseplan({
      planer: [
        {
          id: 'abc',
          navn: '  Matematik   A ',
          eksamen: '2027-05-20',
          fag: 'Matematik',
          fagId: 'm1',
          forloeb: [{ id: 'x', navn: 'Vektorer', status: 'lilla' }, null],
          dage: [
            { dato: '2027-05-02', opgaver: [{ type: 'laes', navn: 'B', status: 'roed' }], klaret: 'ja' },
            { dato: '2027-05-01', opgaver: [{ type: 'hop', navn: 'X' }, { type: 'overblik' }], klaret: true },
            { dato: '2027-05-01', opgaver: [] },
            { dato: '2027-02-30', opgaver: [] },
          ],
        },
        { id: 'abc', navn: 'Dublet', eksamen: '2027-06-01', dage: [] },
        { id: 'x', navn: 'Uden dato', eksamen: 'snart' },
        'skrald',
      ],
    });
    assert.equal(data.planer.length, 2);
    const [p, q] = data.planer;
    assert.equal(p.navn, 'Matematik A');
    assert.deepEqual(p.forloeb, [{ id: 'x', navn: 'Vektorer', status: null }]);
    assert.deepEqual(p.dage.map((d) => [d.dato, d.klaret, d.opgaver.length]), [
      ['2027-05-01', true, 1],
      ['2027-05-02', false, 1],
    ]);
    assert.equal(p.dage[0].opgaver[0].type, 'overblik');
    assert.notEqual(q.id, 'abc');
    assert.equal(q.fagId, null);
    assert.deepEqual(laesLaeseplan(null), { planer: [] });
    assert.deepEqual(laesLaeseplan({ planer: 'x' }), { planer: [] });
  });
});
