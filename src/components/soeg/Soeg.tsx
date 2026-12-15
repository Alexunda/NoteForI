// Søgningen på /soeg/. Indekset bygges af Pagefind efter buildet
// (scripts/byg-soegning.mjs) og hentes først, når siden åbnes. Logikken, der
// kan testes uden browser, ligger i src/lib/soegning.ts.
//
// Søgeordet og filtrene står i URL'en (?q=…&fag=…), så formularen i
// sidehovedet kan sende en søgning hertil, og så siden kan genindlæses og
// deles uden at miste søgningen. Der gemmes intet i localStorage.

import { useEffect, useRef, useState } from 'preact/hooks';
import {
  FILTRE,
  type Filternavn,
  type Filtre,
  antalTekst,
  delUddrag,
  laesSoegning,
  pagefindFiltre,
  soegningTilQuery,
} from '../../lib/soegning';

export interface Valg {
  vaerdi: string;
  navn: string;
}

interface Props {
  /** Sidens base-sti med / til sidst, fx '/NoteForI/' */
  base: string;
  /** Mulighederne i hvert filter */
  valg: Record<Filternavn, Valg[]>;
}

/** Det, vi bruger fra Pagefinds API (pagefind.js) */
interface PagefindData {
  url: string;
  excerpt: string;
  meta: Record<string, string | undefined>;
}

interface PagefindResultat {
  id: string;
  data: () => Promise<PagefindData>;
}

interface PagefindSvar {
  results: PagefindResultat[];
}

interface Pagefind {
  options: (valg: Record<string, unknown>) => Promise<void>;
  init: () => Promise<void>;
  debouncedSearch: (
    ord: string,
    valg: { filters: Record<string, string> },
    ventetid: number,
  ) => Promise<PagefindSvar | null>;
}

interface Resultat {
  id: string;
  url: string;
  titel: string;
  info: string;
  uddrag: string;
}

interface Svar {
  ord: string;
  /** Antal filtre i søgningen, der gav svaret */
  antalFiltre: number;
  alle: PagefindResultat[];
  viste: Resultat[];
}

const PR_GANG = 10;

const FILTERTEKST: Record<Filternavn, { navn: string; alle: string }> = {
  type: { navn: 'Type', alle: 'Alle typer' },
  fag: { navn: 'Fag', alle: 'Alle fag' },
  niveau: { navn: 'Niveau', alle: 'Alle niveauer' },
};

async function hentData(resultater: PagefindResultat[]): Promise<Resultat[]> {
  const data = await Promise.all(resultater.map((r) => r.data()));
  return data.map((d, i) => ({
    id: resultater[i].id,
    url: d.url,
    titel: d.meta.title?.trim() || d.url,
    info: d.meta.info?.trim() ?? '',
    uddrag: d.excerpt,
  }));
}

function Uddrag({ html }: { html: string }) {
  return (
    <p class="soeg-uddrag">
      {delUddrag(html).map((del) => (del.markeret ? <mark>{del.tekst}</mark> : del.tekst))}
    </p>
  );
}

export default function Soeg({ base, valg }: Props) {
  const [start] = useState(() => laesSoegning(location.search));
  const [ord, setOrd] = useState(start.q);
  const [filtre, setFiltre] = useState<Filtre>(start.filtre);
  const [status, setStatus] = useState<'henter' | 'klar' | 'fejl'>('henter');
  const [svar, setSvar] = useState<Svar | null>(null);
  const [henterFlere, setHenterFlere] = useState(false);
  const pagefind = useRef<Pagefind | null>(null);
  const felt = useRef<HTMLInputElement>(null);
  const liste = useRef<HTMLOListElement>(null);
  const soegningNr = useRef(0);
  const fokusEfter = useRef<number | null>(null);

  // Henter Pagefind. Kom man uden søgeord, står markøren klar i feltet.
  useEffect(() => {
    let aktiv = true;
    if (!start.q) felt.current?.focus();
    (async () => {
      try {
        const modul = (await import(/* @vite-ignore */ `${base}pagefind/pagefind.js`)) as Pagefind;
        await modul.options({ baseUrl: base, excerptLength: 24 });
        await modul.init();
        if (!aktiv) return;
        pagefind.current = modul;
        setStatus('klar');
      } catch {
        if (aktiv) setStatus('fejl');
      }
    })();
    return () => {
      aktiv = false;
    };
  }, []);

  // Søgningen står i URL'en
  useEffect(() => {
    try {
      history.replaceState(history.state, '', `${location.pathname}${soegningTilQuery(ord, filtre)}`);
    } catch {
      // Uden historik virker søgningen stadig, den kommer bare ikke i URL'en
    }
  }, [ord, filtre]);

  // Søger, mens man skriver. Et svar på en ældre søgning bliver kasseret.
  useEffect(() => {
    const nr = ++soegningNr.current;
    const soegeord = ord.trim();
    if (status !== 'klar' || !pagefind.current || !soegeord) {
      setSvar(null);
      return;
    }
    (async () => {
      const resultat = await pagefind.current!.debouncedSearch(soegeord, { filters: pagefindFiltre(filtre) }, 200);
      if (!resultat || nr !== soegningNr.current) return;
      const viste = await hentData(resultat.results.slice(0, PR_GANG));
      if (nr !== soegningNr.current) return;
      setSvar({ ord: soegeord, antalFiltre: Object.keys(pagefindFiltre(filtre)).length, alle: resultat.results, viste });
    })().catch(() => {
      if (nr === soegningNr.current) setStatus('fejl');
    });
  }, [ord, filtre, status]);

  // Efter "Vis flere" flyttes fokus til det første nye resultat
  useEffect(() => {
    if (fokusEfter.current === null) return;
    const link = liste.current?.querySelectorAll<HTMLAnchorElement>('.soeg-titel a')[fokusEfter.current];
    fokusEfter.current = null;
    link?.focus();
  }, [svar]);

  async function visFlere() {
    if (!svar || henterFlere) return;
    const nr = soegningNr.current;
    setHenterFlere(true);
    try {
      const flere = await hentData(svar.alle.slice(svar.viste.length, svar.viste.length + PR_GANG));
      if (nr !== soegningNr.current) return;
      fokusEfter.current = svar.viste.length;
      setSvar({ ...svar, viste: [...svar.viste, ...flere] });
    } catch {
      if (nr === soegningNr.current) setStatus('fejl');
    } finally {
      setHenterFlere(false);
    }
  }

  function vaelg(navn: Filternavn, vaerdi: string) {
    setFiltre((gamle) => {
      const nye = { ...gamle };
      if (vaerdi) nye[navn] = vaerdi;
      else delete nye[navn];
      return nye;
    });
  }

  const antalFiltre = FILTRE.filter((navn) => filtre[navn]).length;

  let statusTekst = '';
  if (status === 'henter') statusTekst = 'Henter søgningen …';
  else if (status === 'fejl') statusTekst = 'Søgningen kunne ikke hentes. Prøv at genindlæse siden.';
  else if (!ord.trim()) statusTekst = 'Skriv et ord for at søge i emner, eksamensguider og værktøjer.';
  else if (svar) {
    statusTekst = `${antalTekst(svar.alle.length)} for "${svar.ord}"`;
    if (svar.antalFiltre > 0) statusTekst += svar.alle.length === 0 ? '. Prøv uden filtre.' : ' med de valgte filtre.';
    else statusTekst += '.';
  }

  return (
    <div class="soeg">
      <form
        class="soeg-form"
        role="search"
        onSubmit={(e) => {
          // Søgningen sker, mens man skriver. Enter lukker bare tastaturet på mobilen.
          e.preventDefault();
          felt.current?.blur();
        }}
      >
        <label class="soeg-label" for="soeg-felt">
          Søg på siden
        </label>
        <input
          id="soeg-felt"
          ref={felt}
          class="vaerktoej-input soeg-felt"
          type="search"
          value={ord}
          onInput={(e) => setOrd(e.currentTarget.value)}
          autocomplete="off"
          enterKeyHint="search"
          spellcheck={false}
          aria-describedby="soeg-status"
        />

        <details class="soeg-filtre" open={start.filtre && Object.keys(start.filtre).length > 0}>
          <summary>{antalFiltre > 0 ? `Filtre (${antalFiltre} valgt)` : 'Filtre'}</summary>
          <div class="soeg-filtre-indhold">
            {FILTRE.map((navn) => (
              <div class="soeg-filter" key={navn}>
                <label for={`soeg-${navn}`}>{FILTERTEKST[navn].navn}</label>
                <select
                  id={`soeg-${navn}`}
                  class="vaerktoej-input"
                  value={filtre[navn] ?? ''}
                  onChange={(e) => vaelg(navn, e.currentTarget.value)}
                >
                  <option value="">{FILTERTEKST[navn].alle}</option>
                  {valg[navn].map((v) => (
                    <option value={v.vaerdi} key={v.vaerdi}>
                      {v.navn}
                    </option>
                  ))}
                </select>
              </div>
            ))}
            {antalFiltre > 0 && (
              <button type="button" class="vaerktoej-knap soeg-nulstil" onClick={() => setFiltre({})}>
                Fjern filtrene
              </button>
            )}
          </div>
        </details>
      </form>

      <p id="soeg-status" class="soeg-status" role="status">
        {statusTekst}
      </p>

      {svar && svar.viste.length > 0 && (
        <ol class="soeg-resultater" ref={liste}>
          {svar.viste.map((r) => (
            <li class="soeg-resultat" key={r.id}>
              <h2 class="soeg-titel">
                <a href={r.url}>{r.titel}</a>
              </h2>
              {r.info && <p class="soeg-info">{r.info}</p>}
              {r.uddrag && <Uddrag html={r.uddrag} />}
            </li>
          ))}
        </ol>
      )}

      {svar && svar.viste.length < svar.alle.length && (
        <button type="button" class="vaerktoej-knap soeg-flere" onClick={visFlere} disabled={henterFlere}>
          {henterFlere ? 'Henter …' : 'Vis flere'}
        </button>
      )}
    </div>
  );
}
