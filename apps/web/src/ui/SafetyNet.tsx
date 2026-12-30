import { Component, type ReactNode } from "react";
import { Problem } from "./Problem";

/** A mistake in the app shows a way out, not a blank page. Nothing about it is sent anywhere. */
export class SafetyNet extends Component<{ children: ReactNode }, { broken: boolean }> {
  override state = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  override render() {
    if (!this.state.broken) return this.props.children;
    return (
      <Problem
        title="Cet écran s'est arrêté"
        detail="Ce qui était enregistré l'est toujours. Réessayez pour continuer ; si cela recommence, passez par un autre écran."
        onRetry={() => this.setState({ broken: false })}
      />
    );
  }
}
