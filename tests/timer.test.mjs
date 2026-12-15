// Tests af timeren (src/lib/timer.ts)

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  STANDARD,
  fremad,
  koerer,
  laesTimer,
  lydTider,
  nulstil,
  nyTilstand,
  nyeIndstillinger,
  rensMinutter,
  spring,
  start,
  stop,
  tidTilbage,
  visTid,
} from '../src/lib/timer.ts';

const MIN = 60_000;
const DAG = '2027-03-01';
const ind = STANDARD;

describe('gemte data', () => {
  test('ingen data giver standard: 25 minutters læsning og 5 minutters pause med lyd', () => {
    const { indstillinger, tilstand } = laesTimer(null, DAG);
    assert.deepEqual(indstillinger, { laes: 25, pause: 5, lyd: true });
    assert.deepEqual(tilstand, { fase: 'laes', slut: null, tilbage: 25 * MIN, blokke: 0, dag: DAG });
  });

  test('minutter holdes inden for grænserne', () => {
    assert.equal(rensMinutter(0, 'laes'), 1);
    assert.equal(rensMinutter(500, 'laes'), 120);
    assert.equal(rensMinutter(90, 'pause'), 60);
    assert.equal(rensMinutter('12,6', 'pause'), 13);
    assert.equal(rensMinutter('abc', 'laes'), 25);
  });

  test('blokkene tælles forfra en ny dag', () => {
    const gemt = { indstillinger: ind, tilstand: { fase: 'laes', slut: null, tilbage: 10 * MIN, blokke: 4, dag: '2027-02-28' } };
    assert.equal(laesTimer(gemt, DAG).tilstand.blokke, 0);
    assert.equal(laesTimer(gemt, '2027-02-28').tilstand.blokke, 4);
  });

  test('rodede tal i tilstanden bliver rettet', () => {
    const gemt = { indstillinger: { laes: 30 }, tilstand: { fase: 'pause', slut: 'nej', tilbage: 99 * MIN, blokke: -2, dag: DAG } };
    const { indstillinger, tilstand } = laesTimer(gemt, DAG);
    assert.equal(indstillinger.laes, 30);
    assert.equal(tilstand.slut, null);
    assert.equal(tilstand.tilbage, 5 * MIN);
    assert.equal(tilstand.blokke, 0);
  });
});

describe('start, stop og nulstil', () => {
  test('tiden regnes ud fra sluttidspunktet', () => {
    let t = start(nyTilstand(ind, DAG), 1000);
    assert.equal(koerer(t), true);
    assert.equal(tidTilbage(t, 1000 + 10 * MIN), 15 * MIN);
    t = stop(t, 1000 + 10 * MIN);
    assert.equal(koerer(t), false);
    assert.equal(tidTilbage(t, 1000 + 60 * MIN), 15 * MIN);
    t = start(t, 2000);
    assert.equal(t.slut, 2000 + 15 * MIN);
  });

  test('nulstil starter fasen forfra og stopper', () => {
    const t = nulstil(start(nyTilstand(ind, DAG), 0), ind);
    assert.deepEqual([t.slut, t.tilbage], [null, 25 * MIN]);
  });
});

describe('faserne skifter', () => {
  test('pausen starter af sig selv, når blokken er slut', () => {
    const t0 = start(nyTilstand(ind, DAG), 0);
    const { tilstand, haendelser } = fremad(t0, ind, 25 * MIN + 1000, DAG);
    assert.deepEqual(haendelser, ['blok-slut']);
    assert.equal(tilstand.fase, 'pause');
    assert.equal(tilstand.slut, 30 * MIN);
    assert.equal(tilstand.blokke, 1);
  });

  test('efter pausen står timeren klar med en ny blok', () => {
    const t0 = start(nyTilstand(ind, DAG), 0);
    const { tilstand, haendelser } = fremad(t0, ind, 3 * 60 * MIN, DAG);
    assert.deepEqual(haendelser, ['blok-slut', 'pause-slut']);
    assert.deepEqual([tilstand.fase, tilstand.slut, tilstand.tilbage, tilstand.blokke], ['laes', null, 25 * MIN, 1]);
  });

  test('intet sker, før tiden er gået', () => {
    const t0 = start(nyTilstand(ind, DAG), 0);
    const { tilstand, haendelser } = fremad(t0, ind, 25 * MIN - 1, DAG);
    assert.deepEqual(haendelser, []);
    assert.equal(tilstand, t0);
  });

  test('spring over: blok til pause og pause til ny blok', () => {
    const koerende = start(nyTilstand(ind, DAG), 0);
    const pause = spring(koerende, ind, 10 * MIN);
    assert.deepEqual([pause.fase, pause.slut, pause.blokke], ['pause', 15 * MIN, 0]);
    const stille = spring(nyTilstand(ind, DAG), ind, 0);
    assert.deepEqual([stille.fase, stille.slut, stille.tilbage], ['pause', null, 5 * MIN]);
    const blok = spring(pause, ind, 11 * MIN);
    assert.deepEqual([blok.fase, blok.slut, blok.tilbage], ['laes', null, 25 * MIN]);
  });

  test('lyden kommer, når blokken og pausen slutter', () => {
    assert.deepEqual(lydTider(nyTilstand(ind, DAG), ind, 0), []);
    assert.deepEqual(lydTider(start(nyTilstand(ind, DAG), 0), ind, 5 * MIN), [20 * MIN, 25 * MIN]);
    const pause = spring(start(nyTilstand(ind, DAG), 0), ind, 0);
    assert.deepEqual(lydTider(pause, ind, 1 * MIN), [4 * MIN]);
  });
});

describe('indstillinger', () => {
  test('en urørt fase får den nye længde med det samme', () => {
    const data = { indstillinger: ind, tilstand: nyTilstand(ind, DAG) };
    const ny = nyeIndstillinger(data, { ...ind, laes: 45 });
    assert.equal(ny.tilstand.tilbage, 45 * MIN);
  });

  test('en påbegyndt fase beholder sin tid', () => {
    const data = { indstillinger: ind, tilstand: stop(start(nyTilstand(ind, DAG), 0), 5 * MIN) };
    const ny = nyeIndstillinger(data, { ...ind, laes: 45 });
    assert.equal(ny.tilstand.tilbage, 20 * MIN);
  });
});

test('tiden vises som minutter og sekunder', () => {
  assert.equal(visTid(25 * MIN), '25:00');
  assert.equal(visTid(61_000), '1:01');
  assert.equal(visTid(500), '0:01');
  assert.equal(visTid(0), '0:00');
  assert.equal(visTid(-5), '0:00');
  assert.equal(visTid(65 * MIN), '1:05:00');
});
