// Tests af søgningens logik (src/lib/soegning.ts). Selve indekset tjekkes af
// scripts/byg-soegning.mjs efter buildet.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  FILTRE,
  SOEGETYPER,
  antalTekst,
  delUddrag,
  laesSoegning,
  pagefindFiltre,
  soegefiltre,
  soegeinfo,
  soegetype,
  soegningTilQuery,
} from '../src/lib/soegning.ts';

describe('soegetype', () => {
  test('giver typen ud fra stien', () => {
    assert.equal(soegetype('/fag/matematik/'), 'Fag');
    assert.equal(soegetype('/fag/matematik/vektorer-i-planen/'), 'Emne');
    assert.equal(soegetype('/eksamen/'), 'Eksamen');
    assert.equal(soegetype('/eksamen/srp/'), 'Eksamen');
    assert.equal(soegetype('/vaerktoejer/timer/'), 'Værktøj');
    assert.equal(soegetype('/studieteknik/opgaveverber/'), 'Studieteknik');
    assert.equal(soegetype('/kilder/'), 'Om siden');
    assert.equal(soegetype('/om/'), 'Om siden');
  });

  test('lister over andre sider, søgesiden og ukendte sider kommer ikke med', () => {
    for (const sti of ['/', '/fag/', '/vaerktoejer/', '/studieteknik/', '/soeg/', '/404/', '/404.html', '/test/komponenter/', '/fag/a/b/c/']) {
      assert.equal(soegetype(sti), null, sti);
    }
  });

  test('alle typer kan forekomme', () => {
    const typer = ['/fag/x/y/', '/fag/x/', '/eksamen/', '/vaerktoejer/x/', '/studieteknik/x/', '/om/'].map(soegetype);
    assert.deepEqual(typer, SOEGETYPER.map((t) => t.vaerdi));
  });
});

describe('soegefiltre og soegeinfo', () => {
  const emne = {
    fag: [
      { navn: 'Bioteknologi', niveau: ['A'] },
      { navn: 'Kemi', niveau: ['B', 'A'] },
    ],
    klassetrin: ['1.g', '2.g'],
  };

  test('filtrene har typen, fagene og niveauerne én gang hver', () => {
    assert.deepEqual(soegefiltre('Emne', emne), [
      ['type', 'Emne'],
      ['fag', 'Bioteknologi'],
      ['fag', 'Kemi'],
      ['niveau', 'A'],
      ['niveau', 'B'],
    ]);
    assert.deepEqual(soegefiltre('Værktøj'), [['type', 'Værktøj']]);
  });

  test('filtrene bruger kun de kendte filternavne', () => {
    for (const [navn] of soegefiltre('Emne', emne)) assert.ok(FILTRE.includes(navn), navn);
  });

  test('linjen under titlen har type, fag med niveau og klassetrin', () => {
    assert.equal(soegeinfo('Emne', emne), 'Emne · Bioteknologi A · Kemi B, A · 1.g og 2.g');
    assert.equal(soegeinfo('Eksamen', { klassetrin: ['1.g', '2.g', '3.g'] }), 'Eksamen · 1.g, 2.g og 3.g');
    assert.equal(soegeinfo('Eksamen', { klassetrin: ['3.g'] }), 'Eksamen · 3.g');
    assert.equal(soegeinfo('Fag', { fag: [{ navn: 'Dansk', niveau: [] }] }), 'Fag · Dansk');
    assert.equal(soegeinfo('Værktøj'), 'Værktøj');
  });
});

describe('delUddrag', () => {
  test('deler uddraget i tekst og markeringer', () => {
    assert.deepEqual(delUddrag('Brug <mark>fremskrivningsfaktoren</mark>, når du regner.'), [
      { tekst: 'Brug ', markeret: false },
      { tekst: 'fremskrivningsfaktoren', markeret: true },
      { tekst: ', når du regner.', markeret: false },
    ]);
  });

  test('afkoder tegn, som Pagefind har escapet', () => {
    assert.deepEqual(delUddrag('a &lt; b &amp;&amp; &quot;c&quot; &#39;d&#39; &#x2019;'), [
      { tekst: 'a < b && "c" \'d\' ’', markeret: false },
    ]);
  });

  test('HTML i teksten bliver aldrig til tags, og andre tags fjernes', () => {
    const dele = delUddrag('&lt;script&gt;alert(1)&lt;/script&gt; <b>fed</b> <mark class="x">ord</mark>');
    assert.deepEqual(dele, [
      { tekst: '<script>alert(1)</script> fed ', markeret: false },
      { tekst: 'ord', markeret: true },
    ]);
  });

  test('ukendte og ugyldige entiteter står uændret', () => {
    assert.deepEqual(delUddrag('&ukendt; &#0; &#x110000;'), [{ tekst: '&ukendt; &#0; &#x110000;', markeret: false }]);
  });

  test('tomt uddrag giver ingen dele', () => {
    assert.deepEqual(delUddrag(''), []);
    assert.deepEqual(delUddrag('<mark></mark>'), []);
  });

  test('to markeringer i træk bliver til én del', () => {
    assert.deepEqual(delUddrag('<mark>syre</mark><mark>base</mark>'), [{ tekst: 'syrebase', markeret: true }]);
  });
});

describe('antalTekst', () => {
  test('bøjer resultat', () => {
    assert.equal(antalTekst(0), 'Ingen resultater');
    assert.equal(antalTekst(1), '1 resultat');
    assert.equal(antalTekst(12), '12 resultater');
  });
});

describe("søgningen i URL'en", () => {
  test('læser søgeord og filtre', () => {
    assert.deepEqual(laesSoegning('?q=vektor&fag=Matematik&niveau=A&type=Emne'), {
      q: 'vektor',
      filtre: { type: 'Emne', fag: 'Matematik', niveau: 'A' },
    });
  });

  test('ukendte og tomme parametre ignoreres', () => {
    assert.deepEqual(laesSoegning('?fag=&klassetrin=3.g&x=1'), { q: '', filtre: {} });
    assert.deepEqual(laesSoegning(''), { q: '', filtre: {} });
  });

  test('æ, ø, å og mellemrum kommer sikkert frem og tilbage', () => {
    const query = soegningTilQuery('kemisk ligevægt', { type: 'Værktøj', fag: 'Kemi' });
    assert.equal(query, '?q=kemisk+ligev%C3%A6gt&type=V%C3%A6rkt%C3%B8j&fag=Kemi');
    assert.deepEqual(laesSoegning(query), { q: 'kemisk ligevægt', filtre: { type: 'Værktøj', fag: 'Kemi' } });
  });

  test('en tom søgning giver en tom query string', () => {
    assert.equal(soegningTilQuery('  ', {}), '');
    assert.equal(soegningTilQuery('', { fag: 'Dansk' }), '?fag=Dansk');
  });
});

describe('pagefindFiltre', () => {
  test('tomme filtre kommer ikke med', () => {
    assert.deepEqual(pagefindFiltre({ fag: 'Kemi', niveau: '' }), { fag: 'Kemi' });
    assert.deepEqual(pagefindFiltre({}), {});
  });
});
