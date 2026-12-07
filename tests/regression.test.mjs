// Tests af regressionen (src/lib/regression.ts). Tallene kommer to steder fra:
// - eksemplerne i GeoGebras manual (FitLine, FitGrowth, FitPow og FitSin),
//   der står med to decimaler
// - tal regnet med Python og numpy (polyfit på x og y, på x og ln(y) og på
//   ln(x) og ln(y), og et tæt net af ω med lstsq til sinus)

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { fortolk } from '../src/lib/graf/udtryk.ts';
import { afvigelser, forskrift, laesData, laesTal, regression, RegressionFejl } from '../src/lib/regression.ts';

const naesten = (a, b, tolerance = 1e-9) => assert.ok(Math.abs(a - b) <= tolerance, `${a} er ikke ${b}`);
const relativt = (a, b, tolerance = 1e-9) => naesten(a, b, tolerance * Math.max(1, Math.abs(b)));
const punkter = (liste) => liste.map(([x, y]) => ({ x, y }));
const toDecimaler = (tal) => Math.round(tal * 100) / 100;

describe('GeoGebras eksempler', () => {
  test('FitLine({(-2, 1), (1, 2), (2, 4), (4, 3), (5, 4)}) giver 0.4x + 2', () => {
    const { parametre } = regression('lineaer', punkter([[-2, 1], [1, 2], [2, 4], [4, 3], [5, 4]]));
    assert.equal(toDecimaler(parametre.a), 0.4);
    assert.equal(toDecimaler(parametre.b), 2);
  });

  test('FitGrowth({(0, 1), (2, 3), (4, 3), (6, 4)}) giver 1.31 · 1.23^x', () => {
    const { parametre } = regression('eksponentiel', punkter([[0, 1], [2, 3], [4, 3], [6, 4]]));
    assert.equal(toDecimaler(parametre.b), 1.31);
    assert.equal(toDecimaler(parametre.a), 1.23);
  });

  test('FitPow({(1, 1), (3, 2), (7, 4)}) giver 0.97 x^0.71', () => {
    const { parametre } = regression('potens', punkter([[1, 1], [3, 2], [7, 4]]));
    assert.equal(toDecimaler(parametre.b), 0.97);
    assert.equal(toDecimaler(parametre.a), 0.71);
  });

  test('FitSin({(1, 1), (2, 2), (3, 1), (4, 0), (5, 1), (6, 2)}) giver 1 + 1 sin(1.57x − 1.57)', () => {
    const { parametre } = regression('sinus', punkter([[1, 1], [2, 2], [3, 1], [4, 0], [5, 1], [6, 2]]));
    assert.equal(toDecimaler(parametre.d), 1);
    assert.equal(toDecimaler(parametre.A), 1);
    assert.equal(toDecimaler(parametre.omega), 1.57);
    assert.equal(toDecimaler(parametre.phi), -1.57);
  });
});

describe('tal regnet med numpy', () => {
  test('lineær', () => {
    const m = regression('lineaer', punkter([[1, 2.1], [2, 3.9], [3, 6.2], [4, 7.8], [5, 10.1], [6, 12.2], [7.5, 15.0]]));
    relativt(m.parametre.a, 2.005720823798627);
    naesten(m.parametre.b, 0.019565217391308544, 1e-9);
  });

  test('eksponentiel', () => {
    const m = regression('eksponentiel', punkter([[0, 3.0], [1, 3.9], [2, 5.2], [3, 6.6], [4, 8.9], [5, 11.4]]));
    relativt(m.parametre.a, 1.3076699275557022);
    relativt(m.parametre.b, 2.9998024730838817);
  });

  test('potens', () => {
    const m = regression('potens', punkter([[1, 2.0], [2, 3.3], [4, 5.9], [8, 9.7], [16, 17.1]]));
    relativt(m.parametre.a, 0.7747367562825748);
    relativt(m.parametre.b, 1.9751257618375149);
  });

  test('andengradspolynomium med årstal som x', () => {
    const data = [[2000, 5.1], [2002, 6.0], [2004, 7.4], [2006, 9.5], [2008, 12.0], [2010, 15.2], [2012, 19.1]];
    const m = regression('andengrad', punkter(data));
    relativt(m.parametre.a, 0.07380952380917036, 1e-7);
    relativt(m.parametre.b, -294.9630952366796, 1e-7);
    relativt(m.parametre.c, 294693.221427154, 1e-7);
    // Modelværdien er præcis, selvom koefficienterne er store
    naesten(m.f(2015), 25.85833333339542, 1e-6);
  });

  test('sinus med støj', () => {
    const y = [
      2.11, 3.57, 5.89, 8.72, 11.68, 13.24, 13.94, 13.17, 9.93, 6.81, 4.43, 2.55, 2.11, 2.92, 5.75, 9.1, 11.13, 13.36,
      13.19, 12.28, 9.63, 7.22, 3.93, 2.62,
    ];
    const m = regression(
      'sinus',
      y.map((yi, i) => ({ x: i + 1, y: yi })),
    );
    naesten(m.parametre.A, 5.819440348829044, 1e-4);
    naesten(m.parametre.omega, 0.5245186703515327, 1e-5);
    naesten(m.parametre.phi, -1.952589921952879, 1e-4);
    naesten(m.parametre.d, 7.896929762476991, 1e-4);
  });

  test('andengradspolynomium gennem tre punkter går præcis gennem dem', () => {
    const m = regression('andengrad', punkter([[0, 1], [1, -1], [3, 1]]));
    naesten(m.parametre.a, 1);
    naesten(m.parametre.b, -3);
    naesten(m.parametre.c, 1);
  });
});

describe('fejl', () => {
  test('for få punkter', () => {
    assert.throws(() => regression('lineaer', punkter([[1, 2]])), /mindst 2 punkter med forskellige x-værdier. Du har 1/);
    assert.throws(() => regression('andengrad', punkter([[1, 2], [1, 3], [2, 4]])), /mindst 3 punkter/);
    assert.throws(() => regression('sinus', punkter([[1, 2], [2, 3], [3, 4]])), /mindst 4 punkter/);
  });

  test('eksponentiel og potens kræver positive tal', () => {
    assert.throws(() => regression('eksponentiel', punkter([[0, 1], [1, 0]])), /alle y-værdier er positive/);
    assert.throws(() => regression('potens', punkter([[0, 1], [1, 2]])), /alle x-værdier og y-værdier er positive/);
    assert.throws(() => regression('potens', punkter([[0, 1], [1, 2]])), RegressionFejl);
  });

  test('for store eller små tal, fx en potensmodel på årstal', () => {
    assert.throws(
      () => regression('potens', punkter([[2000, 5.1], [2002, 6.0], [2004, 7.4], [2006, 9.5]])),
      /kan ikke regnes ud med så store eller små tal/,
    );
  });

  test('en sinus passer ikke til data, der ikke svinger', () => {
    assert.throws(() => regression('sinus', punkter([[1, 5], [2, 5], [3, 5], [4, 5], [5, 5]])), /svinger ikke/);
  });
});

describe('afvigelser, formel (119)–(121)', () => {
  test('modelværdi, absolut og relativ afvigelse', () => {
    const m = regression('lineaer', punkter([[0, 0], [1, 2], [2, 4]]));
    const [, anden] = afvigelser(m, punkter([[0, 0], [1, 2.2]]));
    naesten(anden.model, 2);
    naesten(anden.absolut, 0.2);
    naesten(anden.relativ, 0.1);
    // Er modelværdien 0, er den relative afvigelse ikke defineret
    assert.ok(Number.isNaN(afvigelser(m, punkter([[0, 1]]))[0].relativ));
  });
});

describe('forskriften', () => {
  test('med fire betydende cifre og dansk skrivemåde', () => {
    const lin = regression('lineaer', punkter([[-2, 1], [1, 2], [2, 4], [4, 3], [5, 4]]));
    assert.equal(forskrift(lin), '0,4 · x + 2');
    const eks = regression('eksponentiel', punkter([[0, 1], [2, 3], [4, 3], [6, 4]]));
    assert.equal(forskrift(eks), '1,313 · 1,231^x');
    const sin = regression('sinus', punkter([[1, 1], [2, 2], [3, 1], [4, 0], [5, 1], [6, 2]]));
    assert.equal(forskrift(sin), '1 · sin(1,571 · x − 1,571) + 1');
    const and = regression('andengrad', punkter([[0, 1], [1, -1], [3, 1]]));
    assert.equal(forskrift(and), '1 · x^2 − 3 · x + 1');
  });

  test('store tal mister ikke cifre før kommaet', () => {
    const and = regression('andengrad', punkter([[2000, 5.1], [2002, 6.0], [2004, 7.4], [2006, 9.5]]));
    assert.match(forskrift(and), /^0,\d+ · x\^2 − \d{3}(,\d+)? · x \+ \d{6}$/);
  });

  test('forskriften kan tegnes i grafværktøjet og giver samme værdier', () => {
    const data = [[1, 5.1], [3, 6.0], [5, 7.4], [7, 9.5], [9, 12.0]];
    for (const type of ['lineaer', 'eksponentiel', 'potens', 'andengrad']) {
      const m = regression(type, punkter(data));
      const f = fortolk(forskrift(m, 15));
      relativt(f.vaerdi(11), m.f(11), 1e-9);
    }
    const aar = regression('eksponentiel', punkter([[2000, 5.1], [2002, 6.0], [2004, 7.4], [2006, 9.5]]));
    relativt(fortolk(forskrift(aar, 15)).vaerdi(2010), aar.f(2010), 1e-6);
    const sin = regression('sinus', punkter([[1, 1], [2, 2], [3, 1], [4, 0], [5, 1], [6, 2]]));
    naesten(fortolk(forskrift(sin, 15)).vaerdi(2.5), sin.f(2.5), 1e-9);
  });
});

describe('data fra et regneark', () => {
  test('tal med decimalkomma, decimalpunktum, tusindtalspunktum og potenser', () => {
    assert.equal(laesTal('1,5'), 1.5);
    assert.equal(laesTal('1.5'), 1.5);
    assert.equal(laesTal('−2,25'), -2.25);
    assert.equal(laesTal('1.234,5'), 1234.5);
    assert.equal(laesTal('1,5E+03'), 1500);
    assert.ok(Number.isNaN(laesTal('abc')));
    assert.ok(Number.isNaN(laesTal('')));
  });

  test('tabulator og overskrift, som når man kopierer fra et regneark', () => {
    const data = laesData('År\tAntal\n2010\t12,5\n2011\t13,1\t\t\n\n2012\t14\n');
    assert.deepEqual(data.overskrift, ['År', 'Antal']);
    assert.deepEqual(data.punkter, punkter([[2010, 12.5], [2011, 13.1], [2012, 14]]));
    assert.deepEqual(data.fejl, []);
  });

  test('semikolon, mellemrum og kommasepareret med decimalpunktum', () => {
    assert.deepEqual(laesData('1;2,5\n2;3,5').punkter, punkter([[1, 2.5], [2, 3.5]]));
    assert.deepEqual(laesData('1 2,5\n2   3,5').punkter, punkter([[1, 2.5], [2, 3.5]]));
    assert.deepEqual(laesData('1.5,2.5\n2.5,3.5').punkter, punkter([[1.5, 2.5], [2.5, 3.5]]));
  });

  test('en vandret tabel som i formelsamlingen vendes', () => {
    const data = laesData('x\t0\t2\t4\t6\ny\t1\t3\t3\t4');
    assert.deepEqual(data.overskrift, ['x', 'y']);
    assert.deepEqual(data.punkter, punkter([[0, 1], [2, 3], [4, 3], [6, 4]]));
    assert.equal(data.noter.length, 1);
  });

  test('flere end to kolonner giver en note', () => {
    const data = laesData('1\t2\t3\n4\t5\t6\n7\t8\t9');
    assert.deepEqual(data.punkter, punkter([[1, 2], [4, 5], [7, 8]]));
    assert.match(data.noter[0], /kun de to første/);
  });

  test('fejl med linjenummer', () => {
    const data = laesData('1\t2\n3\n4\tabc');
    assert.deepEqual(data.fejl, [
      'Linje 2 har kun ét tal. Hver linje skal have et x og et y.',
      'Linje 3: "abc" er ikke et tal.',
    ]);
  });
});
