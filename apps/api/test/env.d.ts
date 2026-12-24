declare namespace Cloudflare {
  interface Env extends Readonly<import("../src/env").Env> {
    TEST_MIGRATIONS: import("cloudflare:test").D1Migration[];
  }
}
