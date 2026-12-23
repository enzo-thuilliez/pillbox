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
