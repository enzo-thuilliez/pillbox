import { useSyncExternalStore } from "react";
import { isDemo } from "./demo";
import { ReferenceScreen } from "./ReferenceScreen";
import { RulesScreen } from "./RulesScreen";
import { SolverLamp } from "./SolverLamp";
import { TeamScreen } from "./TeamScreen";
import { Background } from "./ui/Background";
import { Mark } from "./ui/Capsule";
import { Icon, type IconName } from "./ui/Icon";
import { SafetyNet } from "./ui/SafetyNet";
import { Toaster } from "./ui/Toaster";
import { WeekScreen } from "./WeekScreen";

interface Screen {
  hash: string;
  label: string;
  /** For the tab bar of a phone. */
  short: string;
  icon: IconName;
  Screen: () => React.ReactNode;
}

const SCREENS: Screen[] = [
  { hash: "#semaine", label: "Semaine", short: "Semaine", icon: "week", Screen: WeekScreen },
  {
    hash: "#reference",
    label: "Planning de référence",
    short: "Référence",
    icon: "reference",
    Screen: ReferenceScreen,
  },
  { hash: "#equipe", label: "Équipe", short: "Équipe", icon: "team", Screen: TeamScreen },
  { hash: "#regles", label: "Règles", short: "Règles", icon: "rules", Screen: RulesScreen },
];

function onHashChange(notify: () => void) {
  /** Fades from one screen to the next where the browser can, and just switches elsewhere. */
  const change = () => {
    if (document.startViewTransition) document.startViewTransition(notify);
    else notify();
  };
  addEventListener("hashchange", change);
  return () => removeEventListener("hashchange", change);
}

export function App() {
  const hash = useSyncExternalStore(onHashChange, () => location.hash);
  const current = SCREENS.find((screen) => screen.hash === hash) ?? SCREENS[0];
  return (
    <>
      <Background />
      <div className="topbar">
        <a className="brand" href="#semaine" aria-label="pillbox, retour à la semaine">
          <Mark />
          <span>pillbox</span>
        </a>
        <SolverLamp />
        <nav aria-label="Écrans">
          {SCREENS.map((screen) => (
            <a
              key={screen.hash}
              href={screen.hash}
              aria-label={screen.label}
              aria-current={screen === current ? "page" : undefined}
            >
              <Icon name={screen.icon} />
              <span className="long">{screen.label}</span>
              <span className="short">{screen.short}</span>
            </a>
          ))}
        </nav>
      </div>
      {isDemo() && (
        <p className="demo" role="note">
          Démonstration avec une équipe inventée, remise à zéro chaque nuit. Tout le monde voit ce
          que vous saisissez : n'entrez aucun vrai nom.
        </p>
      )}
      <main>
        {current && (
          // The key gives another screen its chance when one breaks.
          <SafetyNet key={current.hash}>
            <current.Screen />
          </SafetyNet>
        )}
      </main>
      <Toaster />
    </>
  );
}
