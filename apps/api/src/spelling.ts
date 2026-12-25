/**
 * Words of everyday requests, so that "matin" is not read as a misspelled Martin. Without accents;
 * a final "e" or "s" is optional. A word missing here only matters when it is one or two letters
 * away from a name of the team.
 */
const COMMON = new Set(
  `
  lundi mardi mercredi jeudi vendredi samedi dimanche janvier fevrier mars avril juin juillet aout
  septembre octobre novembre decembre aujourd demain hier apres avant matin matinee midi soir soiree
  journee jour semaine mois annee heure minute demi quart date debut fin moment temps week
  prochain dernier premier deuxieme second suivant precedent passe futur entier toute tout tous
  absent absence malade maladie arret arrete conge parental maternite paternite vacance repos grippe
  rendez vous medecin medical formation enfant garde pose poser prend prendre pris part partir parti
  partira rentre rentrer retour revient revenir reprend reprendre travaille travailler travail
  present presence renfort affluence monde personne equipe pharmacie pharmacien preparateur etudiant
  conditionneur livraison inventaire client comptoir planning horaire poste service ouverture
  fermeture echange echanger cede ceder donne donner contre place remplace remplacer
  deux trois quatre cinq sept huit neuf onze douze treize quatorze quinze seize vingt trente
  dans pour avec sans sous chez vers depuis pendant jusqu lorsque quand comme mais donc alors aussi
  encore toujours jamais seulement plus moins tres trop assez beaucoup autre meme chaque quelque
  quelqu entre partir cause faut falloir faudra faudrait besoin veut veux voudrait voudrais vouloir
  peut peux pourra pourrait pouvoir doit dois devra devrait devoir sera serai serait seront sont
  etait etre avoir avait aura aurait fait faire fera reste rester vient venir viendra arrive arriver
  finit finir commence commencer change changer ajoute ajouter annule annuler prevois prevoir
  cette celui celle leur leurs notre votre nous elle elles merci bonjour bonsoir salut plait
  petit petite grand grosse gros bien mal mieux non oui peut etre juste vraiment normalement
  finalement malheureusement exceptionnellement heureusement
  mere pere mari femme fille fils frere soeur mariage deces enterrement examen hopital operation
  court longue long tard tot libre ferie noel paques nouvel port porte pont vide rien quoi
  `
    .trim()
    .split(/\s+/),
);

export const isCommonWord = (word: string) =>
  COMMON.has(word) || COMMON.has(word.replace(/s$/, "")) || COMMON.has(word.replace(/es?$/, ""));

/** Letters to add, remove, change or swap with their neighbour to go from one word to the other. */
export function distance(a: string, b: string): number {
  const rows: number[][] = [Array.from({ length: b.length + 1 }, (_, j) => j)];
  const at = (i: number, j: number) => rows[i]?.[j] ?? Number.POSITIVE_INFINITY;
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    rows.push(row);
    for (let j = 1; j <= b.length; j++) {
      const swapped = a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1];
      row.push(
        Math.min(
          at(i - 1, j) + 1,
          at(i, j - 1) + 1,
          at(i - 1, j - 1) + (a[i - 1] === b[j - 1] ? 0 : 1),
          swapped ? at(i - 2, j - 2) + 1 : Number.POSITIVE_INFINITY,
        ),
      );
    }
  }
  return at(a.length, b.length);
}

/** The names a word may be a misspelling of, closest only. Short words are too easily mistaken. */
export function closestNames(word: string, names: Iterable<string>): string[] {
  if (word.length < 4 || isCommonWord(word)) return [];
  let closest: string[] = [];
  let best = 3;
  for (const name of names) {
    if (name.length < 4) continue;
    const typos = distance(word, name);
    if (typos > (name.length < 8 ? 1 : 2) || typos > best) continue;
    closest = typos < best ? [name] : [...closest, name];
    best = typos;
  }
  return closest;
}
