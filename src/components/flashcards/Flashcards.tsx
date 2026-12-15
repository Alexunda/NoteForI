// Flashcards på /vaerktoejer/flashcards/. Oversigten viser de indbyggede dæk
// (begreberne fra emnesiderne, ét dæk pr. fag) og elevens egne dæk.
// Logikken ligger i src/lib/flashcards.ts, og data gemmes under
// gh:v1:flashcards.

import { useEffect, useRef, useState } from 'preact/hooks';
import Fortryd, { type FortrydInfo } from '../Fortryd';
import EgetDaekVisning from './EgetDaek';
import Runde, { type Kort } from './Runde';
import { datoForDag, datoTekst } from '../../lib/dato';
import {
  type EgetDaek,
  type EgetKort,
  type FlashcardData,
  MAKS_DAEK,
  MAKS_DAEKNAVN,
  daekPraefiks,
  egetKortId,
  laesFlashcards,
  lavRunde,
  nulstilStatus,
  nytId,
  optael,
  svar,
} from '../../lib/flashcards';
import { NOEGLER, gem, hentJson, kanGemme } from '../../lib/lager';

export interface IndbyggetDaek {
  fag: string;
  navn: string;
  ialt: number;
  /** Adressen på JSON-filen med begreberne */
  data: string;
  emner: { id: string; navn: string; ialt: number }[];
}

interface Begreb {
  id: string;
  begreb: string;
  forklaring: string;
  emne: string;
  url: string;
  verificeret: boolean;
}

type Visning =
  | { type: 'oversigt' }
  | { type: 'runde'; titel: string; kort: Kort[]; tilbageTil: string }
  | { type: 'ret'; id: string };

// Hentede dæk gemmes, så de kun hentes én gang, mens siden er åben
const hentede = new Map<string, Promise<Begreb[]>>();

function hentBegreber(adresse: string): Promise<Begreb[]> {
  let svarPaa = hentede.get(adresse);
  if (!svarPaa) {
    svarPaa = fetch(adresse)
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then((json: { begreber?: Begreb[] }) => (Array.isArray(json.begreber) ? json.begreber : []));
    // Gik det galt, skal man kunne prøve igen
    svarPaa.catch(() => hentede.delete(adresse));
    hentede.set(adresse, svarPaa);
  }
  return svarPaa;
}

export default function Flashcards({ daek }: { daek: IndbyggetDaek[] }) {
  const [data, saetData] = useState<FlashcardData>(() => laesFlashcards(hentJson(NOEGLER.flashcards)));
  const [idag, saetIdag] = useState(() => datoForDag(new Date()));
  const [gemmer] = useState(kanGemme);
  const [visning, saetVisning] = useState<Visning>({ type: 'oversigt' });
  const [valgtEmne, saetValgtEmne] = useState<Record<string, string>>({});
  const [henter, saetHenter] = useState<string | null>(null);
  const [besked, saetBesked] = useState('');
  const [nytNavn, saetNytNavn] = useState('');
  const [fortryd, saetFortryd] = useState<FortrydInfo | null>(null);
  const fortrydNr = useRef(0);
  const fokusEfter = useRef<string | null>(null);
  // De nyeste data, så svar i en runde altid bygger på det, der er gemt
  const seneste = useRef(data);
  seneste.current = data;

  useEffect(() => {
    const opdaterDag = () => saetIdag(datoForDag(new Date()));
    // Øver man i to faner, skal den ene ikke overskrive den andens svar
    const andenFane = (haendelse: StorageEvent) => {
      if (haendelse.key !== NOEGLER.flashcards) return;
      const ny = laesFlashcards(hentJson(NOEGLER.flashcards));
      seneste.current = ny;
      saetData(ny);
    };
    document.addEventListener('visibilitychange', opdaterDag);
    window.addEventListener('storage', andenFane);
    return () => {
      document.removeEventListener('visibilitychange', opdaterDag);
      window.removeEventListener('storage', andenFane);
    };
  }, []);

  useEffect(() => {
    const id = fokusEfter.current;
    if (!id) return;
    fokusEfter.current = null;
    const element = document.getElementById(id);
    if (id === 'fc-top') {
      // En ny runde: Runde.tsx sætter fokus på kortet, her rulles der kun op
      if (element && element.getBoundingClientRect().top < 0) element.scrollIntoView();
      return;
    }
    element?.focus();
  });

  function gemData(ny: FlashcardData) {
    seneste.current = ny;
    saetData(ny);
    gem(NOEGLER.flashcards, JSON.stringify(ny));
  }

  function kanFortrydes(tekst: string) {
    const foer = seneste.current;
    fortrydNr.current += 1;
    saetFortryd({ nr: fortrydNr.current, besked: tekst, fortryd: () => gemData(foer) });
  }

  function besvar(id: string, kunne: boolean) {
    const d = seneste.current;
    gemData({ ...d, status: { ...d.status, [id]: svar(d.status[id], kunne, idag) } });
  }

  function tilOversigt(fokus: string) {
    saetVisning({ type: 'oversigt' });
    fokusEfter.current = fokus;
  }

  async function oevFag(et: IndbyggetDaek) {
    const emne = valgtEmne[et.fag] || null;
    saetBesked('');
    saetHenter(et.fag);
    let begreber: Begreb[];
    try {
      begreber = await hentBegreber(et.data);
    } catch {
      saetHenter(null);
      saetBesked(`Kortene i ${et.navn} kunne ikke hentes. Tjek din forbindelse, og prøv igen.`);
      return;
    }
    saetHenter(null);
    const praefiks = daekPraefiks({ type: 'fag', fag: et.fag, emne });
    const udvalgte = begreber.filter((b) => b.id.startsWith(praefiks));
    const ider = lavRunde(
      udvalgte.map((b) => b.id),
      seneste.current.status,
      idag,
    );
    if (ider.length === 0) {
      saetBesked(`Der er ingen kort klar i ${et.navn} lige nu.`);
      return;
    }
    const opslag = new Map(udvalgte.map((b) => [b.id, b]));
    const emneNavn = emne ? et.emner.find((e) => e.id === emne)?.navn : null;
    saetVisning({
      type: 'runde',
      titel: emneNavn ? `${et.navn}: ${emneNavn}` : et.navn,
      tilbageTil: `fc-oev-${et.fag}`,
      kort: ider.map((id) => {
        const b = opslag.get(id)!;
        return {
          id,
          forside: b.begreb,
          bagside: { html: b.forklaring },
          emne: b.emne,
          url: b.url,
          verificeret: b.verificeret,
        };
      }),
    });
    fokusEfter.current = 'fc-top';
  }

  function oevEget(d: EgetDaek) {
    saetBesked('');
    const ider = lavRunde(
      d.kort.map((k) => egetKortId(d.id, k.id)),
      seneste.current.status,
      idag,
    );
    if (ider.length === 0) {
      saetBesked(
        d.kort.length === 0 ? `${d.navn} har ingen kort endnu.` : `Der er ingen kort klar i ${d.navn} lige nu.`,
      );
      return;
    }
    const opslag = new Map(d.kort.map((k) => [egetKortId(d.id, k.id), k]));
    saetVisning({
      type: 'runde',
      titel: d.navn,
      tilbageTil: `fc-oev-egen-${d.id}`,
      kort: ider.map((id) => {
        const k = opslag.get(id)!;
        return { id, forside: k.forside, bagside: { tekst: k.bagside } };
      }),
    });
    fokusEfter.current = 'fc-top';
  }

  function opretDaek(haendelse: Event) {
    haendelse.preventDefault();
    const navn = nytNavn.trim().slice(0, MAKS_DAEKNAVN);
    if (!navn) {
      saetBesked('Skriv et navn til dækket.');
      document.getElementById('fc-nyt-daek')?.focus();
      return;
    }
    const id = nytId(new Set(data.egne.map((d) => d.id)));
    gemData({ ...data, egne: [...data.egne, { id, navn, kort: [] }] });
    saetNytNavn('');
    saetBesked('');
    saetVisning({ type: 'ret', id });
    fokusEfter.current = 'fc-ny-forside';
  }

  function aendrDaek(ny: EgetDaek) {
    const d = seneste.current;
    gemData({ ...d, egne: d.egne.map((e) => (e.id === ny.id ? ny : e)) });
  }

  function sletKort(daekId: string, kort: EgetKort) {
    kanFortrydes(`Kortet "${kort.forside}" er slettet.`);
    const d = seneste.current;
    const status = { ...d.status };
    delete status[egetKortId(daekId, kort.id)];
    gemData({
      egne: d.egne.map((e) => (e.id === daekId ? { ...e, kort: e.kort.filter((k) => k.id !== kort.id) } : e)),
      status,
    });
  }

  function sletDaek(daekId: string) {
    const d = seneste.current;
    const navn = d.egne.find((e) => e.id === daekId)?.navn ?? 'Dækket';
    kanFortrydes(`${navn} er slettet.`);
    gemData({
      egne: d.egne.filter((e) => e.id !== daekId),
      status: nulstilStatus(d.status, daekPraefiks({ type: 'egen', id: daekId })),
    });
    tilOversigt('fc-egne');
  }

  function startForfra(praefiks: string, navn: string) {
    kanFortrydes(`${navn} starter forfra. Alle kort er nye igen.`);
    const d = seneste.current;
    gemData({ ...d, status: nulstilStatus(d.status, praefiks) });
  }

  const fortrydBjaelke = (
    <Fortryd
      info={fortryd}
      onFortryd={() => {
        fortryd?.fortryd();
        saetFortryd(null);
      }}
      onLuk={() => saetFortryd(null)}
    />
  );
  const gemNote = !gemmer && (
    <p class="vaerktoej-note">
      Din browser vil ikke gemme, så kortene og dit fremskridt forsvinder, når du lukker siden.
    </p>
  );

  if (visning.type === 'runde') {
    return (
      <div class="fc" id="fc-top">
        <Runde
          titel={visning.titel}
          kort={visning.kort}
          onSvar={besvar}
          onSlut={() => tilOversigt(visning.tilbageTil)}
        />
        {gemNote}
      </div>
    );
  }

  if (visning.type === 'ret') {
    const d = data.egne.find((e) => e.id === visning.id);
    if (d) {
      return (
        <div class="fc" id="fc-top">
          <EgetDaekVisning
            daek={d}
            onAendr={aendrDaek}
            onSletKort={(k) => sletKort(d.id, k)}
            onSletDaek={() => sletDaek(d.id)}
            onTilbage={() => tilOversigt(`fc-ret-${d.id}`)}
          />
          {gemNote}
          {fortrydBjaelke}
        </div>
      );
    }
  }

  return (
    <div class="fc" id="fc-top">
      <p class="fc-besked" role="status">
        {besked}
      </p>

      <h2 class="fc-overskrift">Begreberne fra emnesiderne</h2>
      <ul class="fc-daekliste">
        {daek.map((et) => {
          const emne = valgtEmne[et.fag] || '';
          const ialt = emne ? (et.emner.find((e) => e.id === emne)?.ialt ?? 0) : et.ialt;
          const praefiks = daekPraefiks({ type: 'fag', fag: et.fag, emne: emne || null });
          const tal = optael({ praefiks, ialt }, data.status, idag);
          return (
            <li class="fc-daek" key={et.fag}>
              <h3 class="fc-daeknavn">{et.navn}</h3>
              <div class="vaerktoej-felt">
                <label for={`fc-emne-${et.fag}`}>Emne</label>
                <select
                  id={`fc-emne-${et.fag}`}
                  class="vaerktoej-input"
                  value={emne}
                  onChange={(h) => saetValgtEmne({ ...valgtEmne, [et.fag]: (h.target as HTMLSelectElement).value })}
                >
                  <option value="">Alle emner ({et.ialt})</option>
                  {et.emner.map((e) => (
                    <option value={e.id} key={e.id}>
                      {e.navn} ({e.ialt})
                    </option>
                  ))}
                </select>
              </div>
              <Status tal={tal} />
              <div class="fc-daek-knapper">
                <button
                  type="button"
                  id={`fc-oev-${et.fag}`}
                  class="vaerktoej-knap vaerktoej-knap-primaer"
                  onClick={() => oevFag(et)}
                  disabled={henter !== null}
                >
                  {henter === et.fag ? 'Henter kortene …' : 'Øv'}
                </button>
                {tal.ialt - tal.nye > 0 && (
                  <button type="button" class="vaerktoej-knap" onClick={() => startForfra(praefiks, et.navn)}>
                    Start forfra
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <h2 class="fc-overskrift" id="fc-egne" tabIndex={-1}>
        Dine egne dæk
      </h2>
      {data.egne.length === 0 ? (
        <p class="vaerktoej-note">Du har ikke lavet nogen dæk endnu. Lav et til fx gloser, årstal eller formler.</p>
      ) : (
        <ul class="fc-daekliste">
          {data.egne.map((d) => {
            const tal = optael({ ider: d.kort.map((k) => egetKortId(d.id, k.id)) }, data.status, idag);
            return (
              <li class="fc-daek" key={d.id}>
                <h3 class="fc-daeknavn">{d.navn}</h3>
                <Status tal={tal} />
                <div class="fc-daek-knapper">
                  <button
                    type="button"
                    id={`fc-oev-egen-${d.id}`}
                    class="vaerktoej-knap vaerktoej-knap-primaer"
                    onClick={() => oevEget(d)}
                  >
                    Øv
                  </button>
                  <button
                    type="button"
                    id={`fc-ret-${d.id}`}
                    class="vaerktoej-knap"
                    onClick={() => {
                      saetBesked('');
                      saetVisning({ type: 'ret', id: d.id });
                      fokusEfter.current = 'fc-ret-overskrift';
                    }}
                  >
                    Ret
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {data.egne.length < MAKS_DAEK ? (
        <form class="fc-opret" onSubmit={opretDaek} noValidate>
          <div class="vaerktoej-felt">
            <label for="fc-nyt-daek">Lav et nyt dæk</label>
            <input
              id="fc-nyt-daek"
              class="vaerktoej-input"
              type="text"
              value={nytNavn}
              maxLength={MAKS_DAEKNAVN}
              placeholder="fx Tyske gloser"
              autoComplete="off"
              onInput={(h) => saetNytNavn((h.target as HTMLInputElement).value)}
            />
          </div>
          <button type="submit" class="vaerktoej-knap">
            Opret dækket
          </button>
        </form>
      ) : (
        <p class="vaerktoej-note">Du kan højst have {MAKS_DAEK} dæk.</p>
      )}

      {gemNote}
      {fortrydBjaelke}
    </div>
  );
}

function Status({ tal }: { tal: ReturnType<typeof optael> }) {
  const sete = tal.ialt - tal.nye;
  return (
    <div class="fc-status">
      <p class="fc-tal">
        <span>
          <strong>{tal.klar}</strong> klar i dag
        </span>
        <span>
          <strong>{tal.nye}</strong> nye
        </span>
        <span>
          <strong>{tal.ialt}</strong> i alt
        </span>
      </p>
      {sete > 0 && (
        <p class="fc-bokse">
          <span class="skjult-visuelt">Kort i boksene: </span>
          {tal.bokse.map((antal, i) => (
            <span class="fc-boks" key={i} title={`Boks ${i + 1}`}>
              <span class="fc-boks-nr" aria-hidden="true">
                {i + 1}
              </span>
              <span class="skjult-visuelt">boks {i + 1}: </span>
              {antal}
            </span>
          ))}
        </p>
      )}
      {tal.naeste && <p class="vaerktoej-note">Næste kort er klar {datoTekst(tal.naeste, false)}.</p>}
    </div>
  );
}
