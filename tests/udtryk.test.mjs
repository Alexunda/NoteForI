// Tests af regneudtryk med GeoGebra-skrivemåde og af lommeregnerens regning
// (src/lib/graf/udtryk.ts og formaterSvar i src/lib/graf/tal.ts).

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { formaterSvar, svarSomTekst } from '../src/lib/graf/tal.ts';
import { fortolk, regnUd, UdtrykFejl } from '../src/lib/graf/udtryk.ts';

const naesten = (a, b, tolerance = 1e-9) => assert.ok(Math.abs(a - b) <= tolerance, `${a} er ikke ${b}`);
const grader = { vinkel: 'grader' };
const radianer = { vinkel: 'radianer' };
const tal = (tekst, valg = grader) => regnUd(tekst, valg).vaerdi;
const vist = (tekst, valg = grader) => svarSomTekst(formaterSvar(tal(tekst, valg)));

describe('dansk skrivemåde', () => {
  test('decimalkomma og decimalpunktum', () => {
    assert.equal(tal('1,5 + 2,25'), 3.75);
    assert.equal(tal('1.5 + 2.25'), 3.75);
  });

  test('semikolon mellem argumenter', () => {
    naesten(tal('nroot(27; 3)'), 3);
    naesten(tal('nroot(0,008; 3)'), 0.2);
    naesten(tal('log(2; 8)'), 3);
  });

  test('underforstået gange og mellemrum som gange', () => {
    assert.equal(tal('2(3 + 4)'), 14);
    assert.equal(tal('(1 + 2)(3 + 4)'), 21);
    assert.equal(tal('2 3'), 6);
    naesten(tal('2pi'), 2 * Math.PI);
    assert.equal(fortolk('2x').vaerdi(5), 10);
    assert.equal(fortolk('2 x').vaerdi(5), 10);
    assert.equal(fortolk('a x + b').vaerdi(2, { a: 3, b: 1 }), 7);
  });

  test('gangetegn, minustegn og symboler', () => {
    assert.equal(tal('2 · 3 × 4 * 5'), 120);
    assert.equal(tal('10 − 3 – 2'), 5);
    naesten(tal('√(16) + π'), 4 + Math.PI);
    naesten(tal('ℯ'), Math.E);
  });

  test('et lighedstegn til sidst springes over', () => {
    assert.equal(tal('2 + 3 ='), 5);
  });
});

describe('logaritmer og rødder som i GeoGebra', () => {
  test('log og lg er titalslogaritmen, ln den naturlige', () => {
    naesten(tal('log(1000)'), 3);
    naesten(tal('lg(0,01)'), -2);
    naesten(tal('ln(e^3)'), 3);
  });

  test('log(b; x) har grundtallet først', () => {
    naesten(tal('log(2; 32)'), 5);
    naesten(tal('log(10; 1000)'), 3);
    naesten(tal('log(1,05; 2)'), Math.log(2) / Math.log(1.05));
  });

  test('rødder', () => {
    naesten(tal('sqrt(2)'), Math.SQRT2);
    naesten(tal('cbrt(-8)'), -2);
    naesten(tal('nroot(-32; 5)'), -2);
    naesten(tal('exp(1)'), Math.E);
  });

  test('ikke defineret giver NaN', () => {
    assert.ok(Number.isNaN(tal('sqrt(-1)')));
    assert.ok(Number.isNaN(tal('nroot(-8; 2)')));
    assert.ok(Number.isNaN(tal('ln(-1)')));
  });
});

describe('grader og radianer', () => {
  test('sin, cos og tan regner i den valgte enhed', () => {
    naesten(tal('sin(30)', grader), 0.5);
    naesten(tal('cos(60)', grader), 0.5);
    naesten(tal('tan(45)', grader), 1);
    naesten(tal('sin(pi/6)', radianer), 0.5);
    naesten(tal('sin(30)', radianer), Math.sin(30));
  });

  test('° og rad tvinger enheden', () => {
    naesten(tal('sin(30°)', radianer), 0.5);
    naesten(tal('sin(30°)', grader), 0.5);
    naesten(tal('sin(30 deg)', radianer), 0.5);
    naesten(tal('cos(pi rad)', grader), -1);
    naesten(tal('180°', radianer), Math.PI);
  });

  test('omvendte funktioner giver svaret i den valgte enhed, asind osv. altid i grader', () => {
    naesten(tal('asin(0,5)', grader), 30);
    naesten(tal('asin(0,5)', radianer), Math.PI / 6);
    naesten(tal('acos(0,5)', grader), 60);
    naesten(tal('atan(1)', grader), 45);
    naesten(tal('arctan(1)', radianer), Math.PI / 4);
    naesten(tal('asind(0,5)', radianer), 30);
    naesten(tal('acosd(0)', radianer), 90);
    naesten(tal('atand(1)', grader), 45);
  });

  test('præcise vinkler giver præcise svar', () => {
    assert.equal(tal('sin(180)', grader), 0);
    assert.equal(tal('cos(90)', grader), 0);
    assert.equal(tal('sin(pi)', radianer), 0);
    assert.equal(tal('sin(-720)', grader), 0);
    assert.equal(tal('tan(180)', grader), 0);
    assert.ok(Number.isNaN(tal('tan(90)', grader)));
    // Små vinkler rører det ikke
    assert.equal(tal('sin(10^(-20))', radianer), 1e-20);
  });

  test('svaret siger, om det afhænger af vinkelenheden', () => {
    assert.equal(regnUd('2 + 3', grader).brugerVinkler, false);
    assert.equal(regnUd('sin(30)', grader).brugerVinkler, true);
    assert.equal(regnUd('180°', grader).brugerVinkler, true);
    assert.equal(regnUd('asind(1)', grader).brugerVinkler, true);
  });

  test('grafer regner i radianer', () => {
    naesten(fortolk('sin(x)').vaerdi(Math.PI / 2), 1);
    naesten(fortolk('sin(x°)').vaerdi(90), 1);
  });
});

describe('fejl med dansk forklaring', () => {
  test('forkert antal argumenter', () => {
    assert.throws(() => tal('nroot(8)'), /nroot skal have 2 tal adskilt af semikolon, fx nroot\(8; 3\)/);
    // nroot(8,3) læses som nroot(8.3), fordi komma er decimalkomma
    assert.throws(() => tal('nroot(8,3)'), /semikolon/);
    assert.throws(() => tal('log(2; 8; 3)'), /log skal have ét eller to tal/);
    assert.throws(() => tal('sin(1; 2)'), /sin skal have ét tal/);
  });

  test('funktion uden parentes', () => {
    assert.throws(() => tal('sin 30'), /Sæt parentes om det, sin skal regnes af, fx sin\(30\)/);
  });

  test('bogstaver i lommeregneren', () => {
    assert.throws(() => tal('2x'), /Lommeregneren regner kun med tal, så den kender ikke "x"/);
    assert.throws(() => tal('a + 1'), /kender ikke "a"/);
  });

  test('tomt, ulæseligt og lighedstegn', () => {
    assert.throws(() => tal(''), UdtrykFejl);
    assert.throws(() => tal('2 + (3'), /kan ikke læses/);
    assert.throws(() => tal('2 = 3'), /uden lighedstegn/);
    assert.throws(() => tal('foo(2)'), /Funktionen "foo" kendes ikke/);
  });
});

describe('svar på dansk', () => {
  test('højst 10 betydende cifre og decimalkomma', () => {
    assert.equal(vist('2/3'), '0,6666666667');
    assert.equal(vist('0,1 + 0,2'), '0,3');
    assert.equal(vist('-1,5'), '−1,5');
    assert.equal(vist('2 · sin(30)'), '1');
    assert.equal(vist('123456789,123'), '123456789,1');
  });

  test('meget store og meget små tal står med potens af 10', () => {
    assert.deepEqual(formaterSvar(1.5e12), { tal: '1,5', eksponent: 12 });
    assert.equal(vist('2^40'), '1,099511628 · 10^12');
    assert.equal(vist('3 · 10^(-7)'), '3 · 10^−7');
    assert.equal(vist('-0,00000025'), '−2,5 · 10^−7');
    assert.equal(vist('0,0000025'), '0,0000025');
  });

  test('0, ikke defineret og uendelig', () => {
    assert.equal(vist('0'), '0');
    assert.equal(vist('sqrt(-1)'), 'ikke defineret');
    assert.equal(vist('1/0'), '∞');
  });
});

describe('forskrifter med parametre', () => {
  test('medVaerdier skriver semikolon mellem argumenter', () => {
    assert.equal(fortolk('log(a; x)').medVaerdier({ a: 2 }), 'log(2; x)');
  });
});
