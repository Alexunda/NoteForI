// Kalenderdatoer som "ÅÅÅÅ-MM-DD" uden klokkeslæt. De regnes om til et
// dagsnummer i UTC, så sommertid ikke kan give en dag for meget eller for
// lidt. Bruges af nedtællingen, flashcards og læseplanen.

const DATO = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAG = 86_400_000;

/** Dage siden 1. januar 1970 for en dato som "2027-05-20", eller null, hvis datoen ikke findes. */
export function dagsnummer(dato: string): number | null {
  const dele = DATO.exec(dato);
  if (!dele) return null;
  const [aar, maaned, dag] = dele.slice(1).map(Number);
  const tid = Date.UTC(aar, maaned - 1, dag);
  const tjek = new Date(tid);
  // Fanger datoer, der ikke findes, fx 2027-02-30
  if (tjek.getUTCFullYear() !== aar || tjek.getUTCMonth() !== maaned - 1 || tjek.getUTCDate() !== dag) return null;
  return Math.round(tid / DAG);
}

export function erDato(dato: string): boolean {
  return dagsnummer(dato) !== null;
}

/** Datoen for et dagsnummer */
export function datoFraDagsnummer(nummer: number): string {
  return new Date(nummer * DAG).toISOString().slice(0, 10);
}

/** Dagens dato i brugerens egen tidszone som "ÅÅÅÅ-MM-DD" */
export function datoForDag(nu: Date): string {
  const maaned = String(nu.getMonth() + 1).padStart(2, '0');
  const dag = String(nu.getDate()).padStart(2, '0');
  return `${nu.getFullYear()}-${maaned}-${dag}`;
}

/** Datoen et antal dage senere (eller tidligere, hvis dage er negativ) */
export function plusDage(dato: string, dage: number): string {
  const nummer = dagsnummer(dato);
  if (nummer === null) throw new Error(`Ikke en dato: ${dato}`);
  return datoFraDagsnummer(nummer + dage);
}

/** Antal dage fra idag til dato. Negativt, hvis datoen er overstået. */
export function dageTil(dato: string, idag: string): number | null {
  const til = dagsnummer(dato);
  const fra = dagsnummer(idag);
  if (til === null || fra === null) return null;
  return til - fra;
}

/** Fx "torsdag den 20. maj 2027". Den præcise form afhænger af browseren. */
export function datoTekst(dato: string, medAar = true): string {
  const dag = dagsnummer(dato);
  if (dag === null) return dato;
  return new Intl.DateTimeFormat('da-DK', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(medAar ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  }).format(new Date(dag * DAG));
}
