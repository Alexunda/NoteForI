// Begreberne fra emnesiderne som JSON, én fil pr. fag, fx
// /data/begreber/matematik.json. Laves ved build og bruges af flashcards
// (/vaerktoejer/flashcards/). Der er en fil pr. fag, så telefonen kun henter
// det fag, man øver. Formatet har et versionsnummer, så det kan ændres senere.
import type { APIRoute, GetStaticPaths } from 'astro';
import { type Flashcard, hentFlashcards } from '../../../lib/emner';

export const getStaticPaths = (async () => {
  const alle = await hentFlashcards();
  const fag = [...new Set(alle.map((kort) => kort.fag))];
  return fag.map((et) => ({
    params: { fag: et },
    props: { begreber: alle.filter((kort) => kort.fag === et) },
  }));
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ params, props }) => {
  const begreber = (props as { begreber: Flashcard[] }).begreber.map(
    ({ id, begreb, forklaring, emne, url, verificeret, niveau, laereplan }) => ({
      id,
      begreb,
      forklaring,
      emne,
      url,
      verificeret,
      niveau,
      laereplan,
    }),
  );
  return new Response(JSON.stringify({ version: 1, fag: params.fag, begreber }), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
