/** Wrangler bundles .sql files as text. */
declare module "*.sql" {
  const content: string;
  export default content;
}
