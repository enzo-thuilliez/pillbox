import { useSyncExternalStore } from "react";
import { isDemo } from "./demo";
import { ReferenceScreen } from "./ReferenceScreen";
import { RulesScreen } from "./RulesScreen";
import { TeamScreen } from "./TeamScreen";
import { WeekScreen } from "./WeekScreen";

const SCREENS = [
  { hash: "#semaine", label: "Semaine", Screen: WeekScreen },
  { hash: "#reference", label: "Planning de référence", Screen: ReferenceScreen },
  { hash: "#equipe", label: "Équipe", Screen: TeamScreen },
  { hash: "#regles", label: "Règles", Screen: RulesScreen },
];

function onHashChange(notify: () => void) {
  addEventListener("hashchange", notify);
  return () => removeEventListener("hashchange", notify);
}

export function App() {
  const hash = useSyncExternalStore(onHashChange, () => location.hash);
  const current = SCREENS.find((screen) => screen.hash === hash) ?? SCREENS[0];
  return (
    <>
      <nav aria-label="Écrans">
        {SCREENS.map((screen) => (
          <a
            key={screen.hash}
            href={screen.hash}
            aria-current={screen === current ? "page" : undefined}
          >
            {screen.label}
          </a>
        ))}
      </nav>
      {isDemo() && (
        <p className="demo" role="note">
          Démonstration avec une équipe inventée, remise à zéro chaque nuit. Tout le monde voit ce
          que vous saisissez : n'entrez aucun vrai nom.
        </p>
      )}
      <main>{current && <current.Screen />}</main>
    </>
  );
}
