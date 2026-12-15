// Læseplanen på /vaerktoejer/laeseplan/. Eksamenerne kommer fra nedtællingen
// og forløbene fra pensumtjeklisten. Logikken ligger i src/lib/laeseplan.ts,
// og planerne gemmes under gh:v1:laeseplan.

import { useEffect, useRef, useState } from 'preact/hooks';
import Fortryd, { type FortrydInfo } from '../Fortryd';
import Afkrydsning from './Afkrydsning';
import NyPlan, { type PensumFag } from './NyPlan';
import PlanVisning, { OpgaveListe } from './PlanVisning';
import { dageTil, datoForDag, datoTekst } from '../../lib/dato';
import {
  type LaeseplanData,
  type Plan,
  type PlanForloeb,
  MAKS_PLANER,
  fremgang,
  laesLaeseplan,
  lavIgen,
  naesteDag,
} from '../../lib/laeseplan';
import { NOEGLER, gem, hentJson, hentPensum, kanGemme } from '../../lib/lager';
import { dageTekst, laesEksamener, opdel, type Eksamen } from '../../lib/nedtaelling';
import { forloebStatus, laesPensum } from '../../lib/pensum';

function hentPensumFag(): PensumFag[] {
  try {
    return laesPensum(hentPensum(laesPensum)).fag.map((f) => ({
      id: f.id,
      navn: `${f.navn} ${f.niveau}`,
      forloeb: f.forloeb.map((fl) => ({ id: fl.id, navn: fl.navn, status: forloebStatus(fl).status })),
    }));
  } catch {
    return [];
  }
}

function hentEksamener(): Eksamen[] {
  return laesEksamener(hentJson(NOEGLER.nedtaelling));
}

type Visning = { type: 'oversigt' } | { type: 'ny' } | { type: 'plan'; id: string };

interface Props {
  /** Adresserne på nedtællingen og pensumtjeklisten */
  links: { nedtaelling: string; pensum: string };
}

export default function Laeseplan({ links }: Props) {
  const [data, saetData] = useState<LaeseplanData>(() => laesLaeseplan(hentJson(NOEGLER.laeseplan)));
  const [idag, saetIdag] = useState(() => datoForDag(new Date()));
  const [gemmer] = useState(kanGemme);
  const [eksamener, saetEksamener] = useState(hentEksamener);
  const [pensum, saetPensum] = useState(hentPensumFag);
  const [visning, saetVisning] = useState<Visning>({ type: 'oversigt' });
  const [fortryd, saetFortryd] = useState<FortrydInfo | null>(null);
  const fortrydNr = useRef(0);
  const fokusEfter = useRef<string | null>(null);
  const seneste = useRef(data);
  seneste.current = data;

  useEffect(() => {
    // Når man kommer tilbage til fanen, kan dagen, nedtællingen og pensum have ændret sig
    const opdater = () => {
      if (document.visibilityState !== 'visible') return;
      saetIdag(datoForDag(new Date()));
      saetEksamener(hentEksamener());
      saetPensum(hentPensumFag());
    };
    const andenFane = (haendelse: StorageEvent) => {
      if (haendelse.key === NOEGLER.laeseplan) {
        const ny = laesLaeseplan(hentJson(NOEGLER.laeseplan));
        seneste.current = ny;
        saetData(ny);
      } else if (haendelse.key === NOEGLER.nedtaelling) saetEksamener(hentEksamener());
      else if (haendelse.key === NOEGLER.pensum) saetPensum(hentPensumFag());
    };
    document.addEventListener('visibilitychange', opdater);
    window.addEventListener('storage', andenFane);
    return () => {
      document.removeEventListener('visibilitychange', opdater);
      window.removeEventListener('storage', andenFane);
    };
  }, []);

  useEffect(() => {
    const id = fokusEfter.current;
    if (!id) return;
    fokusEfter.current = null;
    document.getElementById(id)?.focus();
  });

  function gemData(ny: LaeseplanData) {
    seneste.current = ny;
    saetData(ny);
    gem(NOEGLER.laeseplan, JSON.stringify(ny));
  }

  function kanFortrydes(tekst: string, efter?: () => void) {
    const foer = seneste.current;
    fortrydNr.current += 1;
    saetFortryd({
      nr: fortrydNr.current,
      besked: tekst,
      fortryd: () => {
        gemData(foer);
        efter?.();
      },
    });
  }

  function aendrPlan(id: string, aendring: (plan: Plan) => Plan) {
    const d = seneste.current;
    gemData({ planer: d.planer.map((p) => (p.id === id ? aendring(p) : p)) });
  }

  function saetKlaret(id: string, dato: string, klaret: boolean) {
    aendrPlan(id, (p) => ({ ...p, dage: p.dage.map((d) => (d.dato === dato ? { ...d, klaret } : d)) }));
  }

  function opret(plan: Plan) {
    gemData({ planer: [...seneste.current.planer, plan] });
    saetVisning({ type: 'plan', id: plan.id });
    fokusEfter.current = 'lp-plan-overskrift';
  }

  /** Forløbene med den status, de har i pensumtjeklisten nu */
  function nyeForloeb(plan: Plan): PlanForloeb[] {
    const fag = pensum.find((f) => f.id === plan.fagId);
    return plan.forloeb.map((fl) => {
      const nu = fag?.forloeb.find((x) => x.id === fl.id);
      return nu ? { id: fl.id, navn: nu.navn, status: nu.status } : fl;
    });
  }

  function lavPlanenIgen(plan: Plan) {
    kanFortrydes('Planen er lavet igen fra i dag.');
    aendrPlan(plan.id, (p) => lavIgen(p, nyeForloeb(p), idag));
  }

  function sletPlan(plan: Plan) {
    kanFortrydes(`Læseplanen til ${plan.navn} er slettet.`);
    gemData({ planer: seneste.current.planer.filter((p) => p.id !== plan.id) });
    saetVisning({ type: 'oversigt' });
    fokusEfter.current = 'lp-oversigt';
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
    <p class="vaerktoej-note">Din browser vil ikke gemme, så planen forsvinder, når du lukker siden.</p>
  );

  const planer = data.planer;
  const aaben = visning.type === 'plan' ? planer.find((p) => p.id === visning.id) : undefined;

  if (aaben) {
    return (
      <div class="lp">
        <PlanVisning
          plan={aaben}
          idag={idag}
          onKlaret={(dato, klaret) => saetKlaret(aaben.id, dato, klaret)}
          onLavIgen={() => lavPlanenIgen(aaben)}
          onSlet={() => sletPlan(aaben)}
          onTilbage={() => {
            saetVisning({ type: 'oversigt' });
            fokusEfter.current = `lp-aabn-${aaben.id}`;
          }}
        />
        {gemNote}
        {fortrydBjaelke}
      </div>
    );
  }

  if (visning.type === 'ny' || planer.length === 0) {
    return (
      <div class="lp">
        <NyPlan
          idag={idag}
          eksamener={opdel(eksamener, idag).kommende}
          pensum={pensum}
          brugteIder={new Set(planer.map((p) => p.id))}
          links={links}
          onOpret={opret}
          onAnnuller={
            planer.length > 0
              ? () => {
                  saetVisning({ type: 'oversigt' });
                  fokusEfter.current = 'lp-ny-knap';
                }
              : undefined
          }
        />
        {gemNote}
        {fortrydBjaelke}
      </div>
    );
  }

  const sorteret = [...planer].sort((a, b) => (a.eksamen < b.eksamen ? -1 : a.eksamen > b.eksamen ? 1 : 0));
  return (
    <div class="lp">
      <h2 class="lp-overskrift" id="lp-oversigt" tabIndex={-1}>
        Dine læseplaner
      </h2>
      <ul class="lp-planer">
        {sorteret.map((plan) => {
          const tal = fremgang(plan, idag);
          const dage = dageTil(plan.eksamen, idag) ?? 0;
          const dag = naesteDag(plan, idag);
          const overstaaet = dage < 0;
          return (
            <li class="lp-plan" key={plan.id}>
              <h3 class="lp-plan-navn">{plan.navn}</h3>
              <p class="lp-plan-info">
                {plan.fag && <>{plan.fag} · </>}
                Eksamen {datoTekst(plan.eksamen, false)}, {dageTekst(dage)}
              </p>
              <p class="lp-plan-info">
                {tal.klaret} af {tal.dage} {tal.dage === 1 ? 'dag' : 'dage'} er klaret.
                {tal.bagud > 0 && ` Du er bagud med ${tal.bagud} ${tal.bagud === 1 ? 'dag' : 'dage'}.`}
              </p>
              {!overstaaet && dag && (
                <div class="lp-naeste">
                  <p class="lp-naeste-dato">{dag.dato === idag ? 'I dag' : `Næste gang: ${datoTekst(dag.dato, false)}`}</p>
                  <OpgaveListe opgaver={dag.opgaver} />
                  {dag.dato === idag && (
                    <Afkrydsning
                      tekst="Klaret i dag"
                      markeret={dag.klaret}
                      onSkift={(klaret) => saetKlaret(plan.id, dag.dato, klaret)}
                    />
                  )}
                </div>
              )}
              {overstaaet && <p class="vaerktoej-note">Eksamen er overstået. Du kan slette planen.</p>}
              <div class="lp-knapper">
                <button
                  type="button"
                  id={`lp-aabn-${plan.id}`}
                  class="vaerktoej-knap vaerktoej-knap-primaer"
                  onClick={() => {
                    saetVisning({ type: 'plan', id: plan.id });
                    fokusEfter.current = 'lp-plan-overskrift';
                  }}
                >
                  Se hele planen
                </button>
                {overstaaet && (
                  <button type="button" class="vaerktoej-knap" onClick={() => sletPlan(plan)}>
                    Slet planen
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {planer.length < MAKS_PLANER ? (
        <p class="lp-knapper">
          <button
            type="button"
            id="lp-ny-knap"
            class="vaerktoej-knap"
            onClick={() => {
              saetVisning({ type: 'ny' });
              fokusEfter.current = 'lp-ny-overskrift';
            }}
          >
            Lav en ny læseplan
          </button>
        </p>
      ) : (
        <p class="vaerktoej-note">Du kan højst have {MAKS_PLANER} læseplaner. Slet en, før du laver en ny.</p>
      )}
      {gemNote}
      {fortrydBjaelke}
    </div>
  );
}
