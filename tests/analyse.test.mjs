// Tests af grafværktøjets numeriske analyse (src/lib/graf/analyse.ts) på
// funktioner, hvor svarene er kendt.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { ekstrema, nulpunkter, skaeringspunkter, tangent } from '../src/lib/graf/analyse.ts';

const naesten = (a, b, tolerance = 1e-9) => assert.ok(Math.abs(a - b) <= tolerance, `${a} er ikke ${b}`);
const alleNaesten = (liste, forventet, tolerance = 1e-9) => {
  assert.equal(liste.length, forventet.length, `${JSON.stringify(liste)} har ikke ${forventet.length} elementer`);
  liste.forEach((t, i) => naesten(t, forventet[i], tolerance));
};

describe('nulpunkter', () => {
  test('fortegnsskift', () => {
    alleNaesten(nulpunkter((x) => x * x - 2, -5, 5), [-Math.SQRT2, Math.SQRT2]);
    alleNaesten(nulpunkter((x) => Math.log(x), -2, 5), [1]);
    alleNaesten(nulpunkter((x) => 2 * x + 1, -10, 10), [-0.5]);
  });

  test('et nulpunkt i et af nettets punkter findes én gang', () => {
    alleNaesten(nulpunkter((x) => x, -5, 5), [0]);
    alleNaesten(nulpunkter((x) => Math.sqrt(x), -1, 4), [0]);
  });

  test('en lodret asymptote er ikke et nulpunkt', () => {
    assert.deepEqual(nulpunkter((x) => 1 / x, -4.9, 5.3), []);
    alleNaesten(nulpunkter(Math.tan, -5, 5), [-Math.PI, 0, Math.PI]);
  });

  test('grafen rører x-aksen uden at skære den', () => {
    alleNaesten(nulpunkter((x) => x * x, -5, 5), [0]);
    alleNaesten(nulpunkter((x) => (x - 0.3) ** 2, -5.1, 4.7), [0.3], 1e-6);
  });

  test('ingen nulpunkter', () => {
    assert.deepEqual(nulpunkter((x) => x * x + 1, -5, 5), []);
    assert.deepEqual(nulpunkter(() => Number.NaN, -5, 5), []);
  });
});

describe('skæringspunkter', () => {
  test('parabel og linje', () => {
    const punkter = skaeringspunkter((x) => x * x, (x) => x + 2, -5, 5);
    alleNaesten(
      punkter.map((p) => p.x),
      [-1, 2],
    );
    alleNaesten(
      punkter.map((p) => p.y),
      [1, 4],
    );
  });

  test('parallelle linjer skærer ikke hinanden', () => {
    assert.deepEqual(skaeringspunkter((x) => 2 * x, (x) => 2 * x + 1, -5, 5), []);
  });
});

describe('maksimum og minimum', () => {
  test('tredjegradspolynomium', () => {
    const fundne = ekstrema((x) => x ** 3 - 3 * x, -3, 3);
    assert.deepEqual(
      fundne.map((e) => e.type),
      ['maksimum', 'minimum'],
    );
    alleNaesten(
      fundne.map((e) => e.x),
      [-1, 1],
      1e-6,
    );
    alleNaesten(
      fundne.map((e) => e.y),
      [2, -2],
    );
  });

  test('toppunkt, der ikke ligger i nettet', () => {
    const [top] = ekstrema((x) => -((x - 1.234567) ** 2) + 3, -10, 10);
    assert.equal(top.type, 'maksimum');
    naesten(top.x, 1.234567, 1e-6);
    naesten(top.y, 3);
  });

  test('sinus', () => {
    const fundne = ekstrema(Math.sin, 0, 10);
    alleNaesten(
      fundne.map((e) => e.x),
      [Math.PI / 2, (3 * Math.PI) / 2, (5 * Math.PI) / 2],
      1e-6,
    );
  });

  test('knæk tæller med, asymptoter og konstante funktioner gør ikke', () => {
    const [knaek] = ekstrema(Math.abs, -3, 3);
    assert.equal(knaek.type, 'minimum');
    naesten(knaek.x, 0, 1e-9);
    assert.deepEqual(ekstrema((x) => 1 / (x * x), -3.1, 2.9), []);
    assert.deepEqual(ekstrema(() => 5, -3, 3), []);
    assert.deepEqual(ekstrema((x) => 2 * x, -3, 3), []);
  });
});

describe('tangent', () => {
  test('hældning og skæring med y-aksen', () => {
    const t = tangent((x) => x * x, 3);
    naesten(t.y0, 9);
    naesten(t.a, 6, 1e-8);
    naesten(t.b, -9, 1e-7);
    const e = tangent(Math.exp, 0);
    naesten(e.a, 1, 1e-8);
    naesten(e.b, 1, 1e-8);
    const t3 = tangent((x) => x ** 3, 2);
    naesten(t3.a, 12, 1e-7);
    naesten(t3.b, -16, 1e-6);
  });

  test('ingen tangent, hvor grafen har knæk eller ikke er defineret', () => {
    assert.equal(tangent(Math.abs, 0), null);
    assert.equal(tangent(Math.sqrt, 0), null);
    assert.equal(tangent(Math.log, 0), null);
    assert.equal(tangent((x) => 1 / x, 0), null);
  });
});

describe('afrunding omkring 0', () => {
  test('et toppunkt og et røringspunkt i 0 ligger præcis i 0, når 0 ikke er i nettet', () => {
    const [bund] = ekstrema((x) => x * x - 2, -9.7, 10.3);
    assert.equal(bund.x, 0);
    assert.equal(bund.y, -2);
    assert.deepEqual(nulpunkter((x) => x * x, -9.7, 10.3), [0]);
  });
});
