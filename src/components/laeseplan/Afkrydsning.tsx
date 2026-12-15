// En afkrydsningsboks i læseplanen. Den rigtige boks ligger usynligt over
// hele rækken, så hele rækken kan trykkes på (stilen er i laeseplan.css).

import { Ikon } from '../pensum/Ikon';

/** En afkrydsningsboks, hvor hele rækken kan trykkes på */
export default function Afkrydsning({
  tekst,
  markeret,
  onSkift,
}: {
  tekst: string;
  markeret: boolean;
  onSkift: (markeret: boolean) => void;
}) {
  return (
    <label class="lp-afkrydsning">
      <input type="checkbox" checked={markeret} onChange={(h) => onSkift(h.currentTarget.checked)} />
      <span class="lp-boks" aria-hidden="true">
        <Ikon navn="flueben" />
      </span>
      <span>{tekst}</span>
    </label>
  );
}
