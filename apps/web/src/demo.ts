/** Set when building the public demo and the previews of pull requests (ADR-015). */
export const isDemo = () => import.meta.env.VITE_DEMO === "true";
