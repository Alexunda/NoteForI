// Tests af grafværktøjets gemte data (src/lib/grafvaerktoej.ts) og
// formateringen af de tal, værktøjet finder (src/lib/graf/tal.ts).

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { formaterFundet, formaterPunkt } from '../src/lib/graf/tal.ts';
import { laesGrafvaerktoej, MAKS_DATA, MAKS_FORSKRIFTER, START } from '../src/lib/grafvaerktoej.ts';

describe('gemte data', () => {
  test('tomme eller ugyldige data giver startforskriften', () => {
    for (const raa of [null, 'tekst', 3, { forskrifter: [] }, { forskrifter: [1, null] }]) {
      assert.deepEqual(laesGrafvaerktoej(raa), START);
    }
  });

  test('gyldige data læses, og der er højst fire forskrifter', () => {
    const data = laesGrafvaerktoej({
      forskrifter: ['x', 2, '', 'x^2', 'sin(x)', 'e^x', 'ln(x)'],
      data: '1\t2',
      model: 'potens',
    });
    assert.deepEqual(data.forskrifter, ['x', '', 'x^2', 'sin(x)']);
    assert.equal(data.forskrifter.length, MAKS_FORSKRIFTER);
    assert.equal(data.data, '1\t2');
    assert.equal(data.model, 'potens');
    assert.equal(laesGrafvaerktoej({ model: 'logistisk' }).model, 'lineaer');
  });

  test('for lang data skæres af', () => {
    assert.equal(laesGrafvaerktoej({ data: 'x'.repeat(MAKS_DATA + 5) }).data.length, MAKS_DATA);
  });
});

describe('fundne tal', () => {
  test('to decimaler, men små tal får betydende cifre', () => {
    assert.equal(formaterFundet(Math.SQRT2), '1,41');
    assert.equal(formaterFundet(-Math.SQRT2, 6), '−1,414214');
    assert.equal(formaterFundet(0.000123), '0,000123');
    assert.equal(formaterFundet(3e-14), '0');
    assert.equal(formaterFundet(2), '2');
  });

  test('punkter med decimalpunktum og komma mellem x og y', () => {
    assert.equal(formaterPunkt(-Math.SQRT2, 0), '(−1.41, 0)');
    assert.equal(formaterPunkt(0.5, 2.25), '(0.5, 2.25)');
  });
});
