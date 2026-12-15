// Timeren på /vaerktoejer/timer/. Logikken ligger i src/lib/timer.ts og
// lyden i src/lib/klokke.ts. Data gemmes under gh:v1:timer.

import { useEffect, useRef, useState } from 'preact/hooks';
import { Klokke } from '../../lib/klokke';
import { NOEGLER, gem, hentJson, kanGemme } from '../../lib/lager';
import { datoForDag } from '../../lib/nedtaelling';
import {
  GRAENSER,
  type Haendelse,
  type TimerData,
  fremad,
  koerer,
  laesTimer,
  lydTider,
  nulstil,
  nyeIndstillinger,
  rensMinutter,
  spring,
  start,
  stop,
  tidTilbage,
  varighed,
  visTid,
} from '../../lib/timer';

const FASENAVN = { laes: 'Læsning', pause: 'Pause' } as const;

function beskedFor(haendelser: Haendelse[]): string {
  if (haendelser.includes('pause-slut')) return 'Pausen er slut. Start den næste blok, når du er klar.';
  return 'Læseblokken er slut. Hold pause, og rejs dig gerne op.';
}

export default function Timer() {
  const [data, saetData] = useState<TimerData>(() => laesTimer(hentJson(NOEGLER.timer), datoForDag(new Date())));
  const [nu, saetNu] = useState(() => Date.now());
  const [besked, saetBesked] = useState('');
  const [gemmer] = useState(kanGemme);
  const [lydSovet, saetLydSovet] = useState(false);
  const klokke = useRef<Klokke | null>(null);
  const titel = useRef('');
  // De nyeste data, så en lytter, der blev sat op tidligere, ikke bruger gamle data
  const seneste = useRef(data);
  seneste.current = data;

  function hentKlokke(): Klokke {
    klokke.current ??= new Klokke();
    return klokke.current;
  }

  function gemData(ny: TimerData) {
    saetData(ny);
    // Vil browseren ikke gemme, virker timeren videre, til siden lukkes
    gem(NOEGLER.timer, JSON.stringify(ny));
  }

  /** Planlægger lyden for den nye tilstand (eller fjerner den) */
  function planlaegLyd(ny: TimerData) {
    const k = hentKlokke();
    if (ny.indstillinger.lyd && koerer(ny.tilstand)) k.planlaeg(lydTider(ny.tilstand, ny.indstillinger, Date.now()));
    else k.annuller();
  }

  // Uret: tiden regnes ud fra sluttidspunktet, så det gør ikke noget, at
  // browseren tikker sjældnere i baggrunden
  useEffect(() => {
    const tik = () => saetNu(Date.now());
    const id = window.setInterval(tik, 250);
    document.addEventListener('visibilitychange', tik);
    titel.current = document.title;
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tik);
      document.title = titel.current;
      klokke.current?.annuller();
    };
  }, []);

  // Skifter fase, når tiden er gået
  useEffect(() => {
    const { tilstand, haendelser } = fremad(data.tilstand, data.indstillinger, nu, datoForDag(new Date(nu)));
    if (tilstand === data.tilstand) return;
    gemData({ ...data, tilstand });
    if (haendelser.length > 0) saetBesked(beskedFor(haendelser));
  }, [nu]);

  // Kørte timeren, da siden blev åbnet, må lyden først komme efter et tryk
  useEffect(() => {
    if (!koerer(data.tilstand) || !data.indstillinger.lyd) return;
    saetLydSovet(true);
    const vaek = () => {
      hentKlokke().vaagn();
      planlaegLyd(seneste.current);
      saetLydSovet(false);
    };
    document.addEventListener('pointerdown', vaek, { once: true });
    document.addEventListener('keydown', vaek, { once: true });
    return () => {
      document.removeEventListener('pointerdown', vaek);
      document.removeEventListener('keydown', vaek);
    };
  }, []);

  const { tilstand, indstillinger } = data;
  const iGang = koerer(tilstand);
  const tilbage = tidTilbage(tilstand, nu);
  const fuld = varighed(tilstand.fase, indstillinger);
  const urort = !iGang && tilstand.tilbage === fuld;
  const andel = fuld > 0 ? Math.min(1, Math.max(0, 1 - tilbage / fuld)) : 0;

  // Tiden står i fanens titel, så man kan se den fra en anden fane
  useEffect(() => {
    if (!titel.current) return;
    document.title = iGang ? `${visTid(tilbage)} ${FASENAVN[tilstand.fase]} · ${titel.current}` : titel.current;
  });

  function startStop() {
    if (iGang) {
      const ny = { ...data, tilstand: stop(tilstand, Date.now()) };
      gemData(ny);
      planlaegLyd(ny);
      return;
    }
    if (indstillinger.lyd) hentKlokke().vaagn();
    saetLydSovet(false);
    saetBesked('');
    const ny = { ...data, tilstand: start(tilstand, Date.now()) };
    gemData(ny);
    planlaegLyd(ny);
  }

  function nulstilFase() {
    const ny = { ...data, tilstand: nulstil(tilstand, indstillinger) };
    gemData(ny);
    planlaegLyd(ny);
    saetBesked(`${FASENAVN[tilstand.fase]} starter forfra.`);
  }

  function springOver() {
    const ny = { ...data, tilstand: spring(tilstand, indstillinger, Date.now()) };
    gemData(ny);
    planlaegLyd(ny);
    saetBesked(ny.tilstand.fase === 'pause' ? 'Du holder pause nu.' : 'Klar til en ny læseblok.');
  }

  function aendrMinutter(hvad: 'laes' | 'pause', vaerdi: string) {
    const ny = nyeIndstillinger(data, { ...indstillinger, [hvad]: rensMinutter(vaerdi, hvad) });
    gemData(ny);
    planlaegLyd(ny);
  }

  function aendrLyd(lyd: boolean) {
    if (lyd) hentKlokke().vaagn();
    const ny = { ...data, indstillinger: { ...indstillinger, lyd } };
    gemData(ny);
    planlaegLyd(ny);
  }

  const knapTekst = iGang ? 'Stop' : urort ? (tilstand.fase === 'pause' ? 'Start pausen' : 'Start') : 'Fortsæt';

  return (
    <div class={`tm tm-${tilstand.fase}`}>
      <div class="tm-ur">
        <p class="tm-fase">{FASENAVN[tilstand.fase]}</p>
        <p class="tm-tid" role="timer" aria-label={`${FASENAVN[tilstand.fase]}: ${visTid(tilbage)} tilbage`}>
          {visTid(tilbage)}
        </p>
        <div
          class="tm-bjaelke"
          role="progressbar"
          aria-label={`Så meget af ${tilstand.fase === 'laes' ? 'læseblokken' : 'pausen'} er gået`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(andel * 100)}
        >
          <div class="tm-bjaelke-fyld" style={{ width: `${andel * 100}%` }} />
        </div>
        <div class="tm-knapper">
          <button type="button" class="vaerktoej-knap vaerktoej-knap-primaer tm-start" onClick={startStop}>
            {knapTekst}
          </button>
          <button type="button" class="vaerktoej-knap" onClick={nulstilFase} disabled={urort}>
            Forfra
          </button>
          <button type="button" class="vaerktoej-knap" onClick={springOver}>
            {tilstand.fase === 'laes' ? 'Til pause' : 'Til læsning'}
          </button>
        </div>
      </div>

      <p class="tm-besked" role="status">
        {besked}
      </p>
      <p class="tm-blokke">
        {tilstand.blokke === 0
          ? 'Du har ikke gjort en læseblok færdig i dag endnu.'
          : tilstand.blokke === 1
            ? 'Du har gjort 1 læseblok færdig i dag.'
            : `Du har gjort ${tilstand.blokke} læseblokke færdige i dag.`}
      </p>
      {lydSovet && iGang && indstillinger.lyd && (
        <p class="vaerktoej-note">Tryk et sted på siden, så kommer lyden, når tiden er gået.</p>
      )}

      <fieldset class="tm-indstillinger">
        <legend>Indstillinger</legend>
        <div class="tm-felter">
          <div class="vaerktoej-felt">
            <label for="tm-laes">Læsning (minutter)</label>
            <input
              id="tm-laes"
              class="vaerktoej-input"
              type="number"
              inputMode="numeric"
              min={GRAENSER.laes.min}
              max={GRAENSER.laes.maks}
              step={1}
              value={indstillinger.laes}
              onChange={(h) => aendrMinutter('laes', (h.target as HTMLInputElement).value)}
            />
          </div>
          <div class="vaerktoej-felt">
            <label for="tm-pause">Pause (minutter)</label>
            <input
              id="tm-pause"
              class="vaerktoej-input"
              type="number"
              inputMode="numeric"
              min={GRAENSER.pause.min}
              max={GRAENSER.pause.maks}
              step={1}
              value={indstillinger.pause}
              onChange={(h) => aendrMinutter('pause', (h.target as HTMLInputElement).value)}
            />
          </div>
        </div>
        <div class="tm-lyd">
          <label class="tm-afkryds">
            <input
              type="checkbox"
              checked={indstillinger.lyd}
              onChange={(h) => aendrLyd((h.target as HTMLInputElement).checked)}
            />
            Lyd, når tiden er gået
          </label>
          <button type="button" class="vaerktoej-knap" onClick={() => hentKlokke().proev()}>
            Prøv lyden
          </button>
        </div>
        {iGang && <p class="vaerktoej-note">Ændrer du tiden nu, gælder den fra næste gang.</p>}
      </fieldset>

      {!gemmer && (
        <p class="vaerktoej-note">
          Din browser vil ikke gemme, så timeren og dine indstillinger forsvinder, når du lukker siden.
        </p>
      )}
    </div>
  );
}
