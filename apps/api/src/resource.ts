import { type Context, Hono } from "hono";
import type { z } from "zod";
import type { AppEnv } from "./env";
import { validate } from "./validate";

type Column = string | number | null;
export type Row = Record<string, unknown> & { id: number };

export interface Resource<Schema extends z.ZodType> {
  table: "employees" | "rules" | "absences" | "peaks" | "swaps";
  /** Letter in front of the numeric key, e.g. `E` for `E3`. */
  prefix: string;
  input: Schema;
  toRow: (input: z.output<Schema>) => Record<string, Column>;
  fromRow: (row: Row) => z.output<Schema>;
}

const notFound = (c: Context) => c.json({ error: "not_found" }, 404);

/** Numeric key of an ID such as `E3`. */
export const keyOf = (id: string) => Number(id.slice(1));

export const defineResource = <Schema extends z.ZodType>(resource: Resource<Schema>) => resource;

/** List, create, replace and delete, with column names that only come from `toRow`. */
export function resourceRoutes<Schema extends z.ZodType>(resource: Resource<Schema>) {
  const { table, prefix, input, toRow, fromRow } = resource;
  const path = `/:id{${prefix}[0-9]+}` as "/:id";
  const present = (row: Row) => ({ id: `${prefix}${row.id}`, ...(fromRow(row) as object) });

  const body = validate("json", input);

  return new Hono<AppEnv>()
    .get("/", async (c) => {
      const { results } = await c.env.DB.prepare(`SELECT * FROM ${table} ORDER BY id`).all<Row>();
      return c.json(results.map(present));
    })
    .post("/", body, async (c) => {
      const row = toRow(c.req.valid("json"));
      const columns = Object.keys(row);
      const created = await c.env.DB.prepare(
        `INSERT INTO ${table} (${columns.join(", ")})
         VALUES (${columns.map(() => "?").join(", ")}) RETURNING *`,
      )
        .bind(...Object.values(row))
        .first<Row>();
      if (!created) throw new Error(`insert into ${table} returned no row`);
      return c.json(present(created), 201);
    })
    .put(path, body, async (c) => {
      const row = toRow(c.req.valid("json"));
      const updated = await c.env.DB.prepare(
        `UPDATE ${table} SET ${Object.keys(row)
          .map((column) => `${column} = ?`)
          .join(", ")} WHERE id = ? RETURNING *`,
      )
        .bind(...Object.values(row), keyOf(c.req.param("id")))
        .first<Row>();
      return updated ? c.json(present(updated)) : notFound(c);
    })
    .delete(path, async (c) => {
      const deleted = await c.env.DB.prepare(`DELETE FROM ${table} WHERE id = ? RETURNING id`)
        .bind(keyOf(c.req.param("id")))
        .first();
      return deleted ? c.body(null, 204) : notFound(c);
    });
}
