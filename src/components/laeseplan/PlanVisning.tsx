// Én læseplan med alle dagene frem til eksamen. Dage uden opgaver samles.

import { StatusIkon } from '../pensum/Ikon';
import Afkrydsning from './Afkrydsning';
import { dageTil, datoTekst } from '../../lib/dato';
import { type Opgave, type Plan, type PlanDag, fremgang } from '../../lib/laeseplan';
import { dageTekst } from '../../lib/nedtaelling';
import { STATUS_TEKST } from '../../lib/pensum';

interface Props {
  plan: Plan;
  idag: string;
  onKlaret: (dato: string, klaret: boolean) => void;
  onLavIgen: () => void;
  onSlet: () => void;
  onTilbage: () => void;
}

const TYPE_TEKST = { laes: 'Læs', gentag: 'Gentag' } as const;

export function OpgaveListe({ opgaver }: { opgaver: Opgave[] }) {
  return (
    <ul class="lp-opgaver">
      {opgaver.map((o, i) =>
        o.type === 'overblik' ? (
          <li key={i} class="lp-opgave">
            <span>
              <strong>Overblik:</strong> Kig alle forløbene igennem, og find det, du stadig er usikker på.
            </span>
          </li>
        ) : (
          <li key={i} class="lp-opgave">
            {o.status && <StatusIkon status={o.status} />}
            <span>
              <strong>{TYPE_TEKST[o.type]}:</strong> {o.navn}
              {o.status && <span class="skjult-visuelt"> ({STATUS_TEKST[o.status]})</span>}
            </span>
          </li>
        ),
      )}
    </ul>
  );
}

/** Dagene, hvor dage uden opgaver i træk er samlet til én række */
type Raekke = { type: 'dag'; dag: PlanDag } | { type: 'fri'; fra: string; til: string; antal: number };

function raekker(dage: readonly PlanDag[]): Raekke[] {
  const ud: Raekke[] = [];
  for (const dag of dage) {
    const sidste = ud.at(-1);
    if (dag.opgaver.length > 0) ud.push({ type: 'dag', dag });
    else if (sidste?.type === 'fri' && dageTil(dag.dato, sidste.til) === 1) {
      sidste.til = dag.dato;
      sidste.antal += 1;
    } else ud.push({ type: 'fri', fra: dag.dato, til: dag.dato, antal: 1 });
  }
  return ud;
}

export default function PlanVisning({ plan, idag, onKlaret, onLavIgen, onSlet, onTilbage }: Props) {
  const tal = fremgang(plan, idag);
  const tilEksamen = dageTil(plan.eksamen, idag) ?? 0;

  return (
    <section class="lp-plan-visning" aria-labelledby="lp-plan-overskrift">
      <p>
        <button type="button" class="vaerktoej-knap" onClick={onTilbage}>
          Tilbage til planerne
        </button>
      </p>
      <h2 class="lp-overskrift" id="lp-plan-overskrift" tabIndex={-1}>
        {plan.navn}
      </h2>
      <p class="lp-plan-info">
        {plan.fag && <>{plan.fag} · </>}
        Eksamen {datoTekst(plan.eksamen)}, {dageTekst(tilEksamen)}
      </p>
      <p class="lp-plan-info" role="status">
        {tal.klaret} af {tal.dage} {tal.dage === 1 ? 'dag' : 'dage'} er klaret.
      </p>
      {tal.bagud > 0 && tilEksamen > 0 && (
        <p class="lp-bagud">
          Du er bagud med {tal.bagud} {tal.bagud === 1 ? 'dag' : 'dage'}. Lav planen igen, så bliver det, du mangler,
          fordelt på dagene fra i dag.
        </p>
      )}

      <ol class="lp-dage">
        {raekker(plan.dage).map((r) => {
          if (r.type === 'fri') {
            return (
              <li class={`lp-dag lp-fri${r.til < idag ? ' lp-forbi' : ''}`} key={r.fra}>
                <p class="lp-dato">
                  {r.antal === 1
                    ? datoTekst(r.fra, false)
                    : `${datoTekst(r.fra, false)} til ${datoTekst(r.til, false)}`}
                </p>
                <p class="lp-svag">Ingen læsning planlagt{r.antal > 1 ? ` (${r.antal} dage)` : ''}</p>
              </li>
            );
          }
          const { dag } = r;
          const forbi = dag.dato < idag;
          return (
            <li
              class={`lp-dag${dag.dato === idag ? ' lp-idag' : ''}${forbi ? ' lp-forbi' : ''}${dag.klaret ? ' lp-klaret' : ''}`}
              key={dag.dato}
              aria-current={dag.dato === idag ? 'date' : undefined}
            >
              <p class="lp-dato">
                {datoTekst(dag.dato, false)}
                {dag.dato === idag && <span class="lp-idag-maerke">I dag</span>}
              </p>
              <OpgaveListe opgaver={dag.opgaver} />
              <Afkrydsning tekst="Klaret" markeret={dag.klaret} onSkift={(klaret) => onKlaret(dag.dato, klaret)} />
              {forbi && !dag.klaret && <p class="lp-svag">Ikke krydset af</p>}
            </li>
          );
        })}
        <li class="lp-dag lp-eksamensdag">
          <p class="lp-dato">{datoTekst(plan.eksamen, false)}</p>
          <p>
            <strong>Eksamen.</strong> Held og lykke!
          </p>
        </li>
      </ol>

      <div class="lp-knapper lp-plan-knapper">
        {tilEksamen > 0 && (
          <button type="button" class="vaerktoej-knap" onClick={onLavIgen}>
            Lav planen igen fra i dag
          </button>
        )}
        <button type="button" class="vaerktoej-knap" onClick={onSlet}>
          Slet planen
        </button>
      </div>
      <p class="lp-hjaelp">
        Har du krydset flere punkter af i pensumtjeklisten, så lav planen igen. Så bruger den forløbenes nye status.
      </p>
    </section>
  );
}
