// Redigering af et eget dæk: navn, kort (forside og bagside), sletning.

import { useRef, useState } from 'preact/hooks';
import { type EgetDaek as Daek, type EgetKort, MAKS_DAEKNAVN, MAKS_KORT, MAKS_TEKST, nytId } from '../../lib/flashcards';

interface Props {
  daek: Daek;
  onAendr: (daek: Daek) => void;
  onSletKort: (kort: EgetKort) => void;
  onSletDaek: () => void;
  onTilbage: () => void;
}

export default function EgetDaek({ daek, onAendr, onSletKort, onSletDaek, onTilbage }: Props) {
  const [forside, saetForside] = useState('');
  const [bagside, saetBagside] = useState('');
  const [fejl, saetFejl] = useState('');
  const [besked, saetBesked] = useState('');
  const forsideFelt = useRef<HTMLTextAreaElement>(null);
  const fuld = daek.kort.length >= MAKS_KORT;

  function tilfoej(haendelse: Event) {
    haendelse.preventDefault();
    const f = forside.trim();
    const b = bagside.trim();
    if (!f) {
      saetFejl('Skriv noget på forsiden.');
      forsideFelt.current?.focus();
      return;
    }
    saetFejl('');
    const id = nytId(new Set(daek.kort.map((k) => k.id)));
    onAendr({ ...daek, kort: [...daek.kort, { id, forside: f, bagside: b }] });
    saetForside('');
    saetBagside('');
    saetBesked(`Kortet "${f}" er tilføjet. Dækket har nu ${daek.kort.length + 1} kort.`);
    forsideFelt.current?.focus();
  }

  function aendrKort(id: string, aendring: Partial<EgetKort>) {
    onAendr({ ...daek, kort: daek.kort.map((k) => (k.id === id ? { ...k, ...aendring } : k)) });
  }

  return (
    <section class="fc-ret" aria-labelledby="fc-ret-overskrift">
      <p>
        <button type="button" class="vaerktoej-knap" onClick={onTilbage}>
          Tilbage til dækkene
        </button>
      </p>
      <h2 id="fc-ret-overskrift" class="fc-overskrift" tabIndex={-1}>
        Ret dækket
      </h2>
      <div class="vaerktoej-felt">
        <label for="fc-daeknavn">Dækkets navn</label>
        <input
          id="fc-daeknavn"
          class="vaerktoej-input"
          type="text"
          value={daek.navn}
          maxLength={MAKS_DAEKNAVN}
          onInput={(h) => onAendr({ ...daek, navn: (h.target as HTMLInputElement).value })}
        />
      </div>

      <form class="fc-nyt-kort" onSubmit={tilfoej} noValidate>
        <h3 class="fc-underoverskrift">Nyt kort</h3>
        {fuld ? (
          <p class="vaerktoej-note">Dækket har {MAKS_KORT} kort. Slet nogle, eller lav et nyt dæk.</p>
        ) : (
          <>
            <div class="vaerktoej-felt">
              <label for="fc-ny-forside">Forside (spørgsmål eller begreb)</label>
              <textarea
                id="fc-ny-forside"
                ref={forsideFelt}
                class="vaerktoej-input fc-tekstfelt"
                rows={2}
                maxLength={MAKS_TEKST}
                value={forside}
                aria-invalid={fejl ? 'true' : undefined}
                aria-describedby={fejl ? 'fc-ny-fejl' : undefined}
                onInput={(h) => saetForside((h.target as HTMLTextAreaElement).value)}
              />
              {fejl && (
                <p id="fc-ny-fejl" class="vaerktoej-fejl">
                  {fejl}
                </p>
              )}
            </div>
            <div class="vaerktoej-felt">
              <label for="fc-ny-bagside">Bagside (svar eller forklaring)</label>
              <textarea
                id="fc-ny-bagside"
                class="vaerktoej-input fc-tekstfelt"
                rows={3}
                maxLength={MAKS_TEKST}
                value={bagside}
                onInput={(h) => saetBagside((h.target as HTMLTextAreaElement).value)}
              />
            </div>
            <button type="submit" class="vaerktoej-knap vaerktoej-knap-primaer">
              Tilføj kort
            </button>
          </>
        )}
        <p class="fc-besked" role="status">
          {besked}
        </p>
      </form>

      <h3 class="fc-underoverskrift">
        Kortene i dækket <span class="fc-antal">({daek.kort.length})</span>
      </h3>
      {daek.kort.length === 0 ? (
        <p class="vaerktoej-note">Dækket har ingen kort endnu.</p>
      ) : (
        <ol class="fc-kortliste">
          {daek.kort.map((k, i) => (
            <li class="fc-kortliste-punkt" key={k.id}>
              <div class="vaerktoej-felt">
                <label for={`fc-${k.id}-forside`}>Forside {i + 1}</label>
                <textarea
                  id={`fc-${k.id}-forside`}
                  class="vaerktoej-input fc-tekstfelt"
                  rows={1}
                  maxLength={MAKS_TEKST}
                  value={k.forside}
                  onInput={(h) => aendrKort(k.id, { forside: (h.target as HTMLTextAreaElement).value })}
                />
              </div>
              <div class="vaerktoej-felt">
                <label for={`fc-${k.id}-bagside`}>Bagside {i + 1}</label>
                <textarea
                  id={`fc-${k.id}-bagside`}
                  class="vaerktoej-input fc-tekstfelt"
                  rows={2}
                  maxLength={MAKS_TEKST}
                  value={k.bagside}
                  onInput={(h) => aendrKort(k.id, { bagside: (h.target as HTMLTextAreaElement).value })}
                />
              </div>
              <button
                type="button"
                class="vaerktoej-knap"
                aria-label={`Slet kort ${i + 1}: ${k.forside}`}
                onClick={() => onSletKort(k)}
              >
                Slet kortet
              </button>
            </li>
          ))}
        </ol>
      )}

      <p class="fc-slet-daek">
        <button type="button" class="vaerktoej-knap" onClick={onSletDaek}>
          Slet hele dækket
        </button>
      </p>
    </section>
  );
}
