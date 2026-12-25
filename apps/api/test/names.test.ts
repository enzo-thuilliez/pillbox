import { expect, test } from "vitest";
import { maskNames } from "../src/names";

const team = [
  { id: "E1", name: "Chloé", active: true },
  { id: "E2", name: "Jean-Marc Le Tellier", active: true },
  { id: "E3", name: "Sam Dubois", active: true },
  { id: "E4", name: "Sam Petit", active: true },
  { id: "E5", name: "Lou", active: false },
];
const mask = (text: string) => maskNames(text, team);

test("names become IDs, whatever their case, accents and form", () => {
  expect(mask("CHLOE est malade").text).toBe("E1 est malade");
  expect(mask("Chloe\u0301 est malade").text).toBe("E1 est malade");
  expect(mask("l'absence de jean marc le tellier").text).toBe("l'absence de E2");
  expect(mask("Tellier et Sam Petit échangent").text).toBe("E2 et E4 échangent");
  expect([...mask("Tellier et Sam Petit échangent").ids]).toEqual(["E2", "E4"]);
});

test("ordinary words stay, even when they contain a name or a particle", () => {
  const text = "Le renfort de samedi : il en faut le plus possible, 😀 merci";
  expect(mask(text)).toEqual({ text, ids: new Set(), ambiguous: false });
});

test("a name shared by two people, or of someone who left, is hidden without an ID", () => {
  for (const name of ["Sam", "Lou"]) {
    expect(mask(`${name} est malade`)).toEqual({
      text: "quelqu'un est malade",
      ids: new Set(),
      ambiguous: true,
    });
  }
});

test("a misspelled name is masked too", () => {
  const mask = (text: string) =>
    maskNames(text, [
      { id: "E1", name: "Chloé Garnier", active: true },
      { id: "E2", name: "Bastien Leroy", active: true },
      { id: "E3", name: "Elsa Petit", active: true },
      { id: "E4", name: "Elsa Roux", active: true },
      { id: "E5", name: "Marine", active: true },
      { id: "E6", name: "Martine", active: true },
      { id: "E7", name: "Hugo", active: false },
    ]);
  expect(mask("Cloé est malade").text).toBe("E1 est malade");
  expect(mask("Chloée, Bastein et Bastienne").text).toBe("E1, E2 et Bastienne");
  expect(mask("GARNEIR est malade").text).toBe("E1 est malade");
  // Each word is corrected, then the full name decides.
  expect(mask("Elssa Roux est malade")).toMatchObject({ text: "E4 est malade", ambiguous: false });
  expect(mask("Elssa est malade")).toMatchObject({ text: "quelqu'un est malade", ambiguous: true });
  // The closest name wins. As close to Marine as to Martine, or to someone who left: ask.
  expect(mask("Martin est malade")).toMatchObject({ text: "E6 est malade" });
  for (const name of ["Margine", "Hugoo"]) {
    expect(mask(`${name} est malade`)).toMatchObject({
      text: "quelqu'un est malade",
      ambiguous: true,
    });
  }
});

test("everyday words are not taken for names that look like them", () => {
  const team = [
    ..."Marc Martin Marie Anne Rose Paul Jean Denis Julie Louis Jules Claire Victor Alix Lina Laure Aude Pierre Simon Sophie Mathis Perrine Garance Lucie Remy Emma Lena Noel Aline Maude Reine Desire Celia"
      .split(" ")
      .map((name, index) => ({ id: `E${index}`, name, active: true })),
  ];
  for (const text of [
    "il faut du monde mardi matin et samedi 14 mars, de 8h30 à 13h",
    "absente toute l'année, elle est malade depuis hier après-midi",
    "pose des congés en juin, juillet et août, pour cause de mariage",
    "prévois quatre personnes présentes pendant la livraison, sans faute",
    "je voudrais échanger mon jeudi contre le vendredi suivant, merci",
    "arrêt maladie à partir de demain jusqu'à la fin du mois, rendez-vous chez le médecin",
    "on doit être cinq en même temps entre 16h30 et 19h, grosse journée",
    "ne sera pas là, c'est pour une formation, elle reviendra la semaine prochaine",
  ]) {
    expect(maskNames(text, team).text).toBe(text);
  }
});
