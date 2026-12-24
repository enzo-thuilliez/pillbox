import {
  type CopilotReply,
  copilotRequestSchema,
  type Draft,
  type EventType,
  eventTools,
  readDraft,
} from "@pillbox/schema";
import { Hono } from "hono";
import type { AppEnv } from "./env";
import { maskNames } from "./names";
import { systemPrompt } from "./prompt";
import { validate } from "./validate";

const MODEL = "@cf/google/gemma-4-26b-a4b-it";

const QUESTIONS: Record<EventType, Record<string, string>> = {
  absence: {
    employee_id: "Qui est absent ?",
    type: "Quel est le motif : congés, maladie, congé parental ou autre ?",
    start_date: "Quel est le premier jour d'absence ?",
    end_date: "Quel est le dernier jour d'absence ?",
  },
  peak: {
    date: "Quel jour faut-il du renfort ?",
    start: "À partir de quelle heure ?",
    end: "Jusqu'à quelle heure ?",
    staff: "Combien de personnes faut-il en même temps ?",
  },
  swap: {
    employee_id: "Qui demande l'échange ?",
    date: "Quel jour cette personne cède-t-elle ?",
    other_employee_id: "Avec qui se fait l'échange ?",
    other_date: "Quel jour l'autre personne cède-t-elle en retour ?",
  },
};
const NOT_UNDERSTOOD =
  "Je n'ai pas compris. Décrivez une absence, un besoin de renfort ou un échange de jours.";
const ONE_AT_A_TIME = "Une seule demande à la fois, s'il vous plaît. Laquelle traiter en premier ?";
const AMBIGUOUS = "Ce nom ne désigne pas une seule personne de l'équipe. ";

interface ToolCall {
  name: string;
  data: Record<string, unknown>;
}

/** The arguments come as a JSON string written by the model: anything may be in it. */
function parseArguments(json: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(json);
    return value && typeof value === "object" ? { ...value } : {};
  } catch {
    return {};
  }
}

async function callTools(ai: Ai, text: string, draft?: Draft): Promise<ToolCall[]> {
  const output = await ai.run(MODEL, {
    messages: [
      { role: "system", content: systemPrompt(new Date(), draft) },
      { role: "user", content: text },
    ],
    tools: eventTools
      .filter((tool) => !draft || tool.name === draft.type)
      .map((tool) => ({ type: "function", function: tool })),
    temperature: 0,
    max_completion_tokens: 500,
    chat_template_kwargs: { enable_thinking: false },
  });
  return (output.choices[0]?.message.tool_calls ?? []).flatMap((call) =>
    call.type === "function"
      ? [{ name: call.function.name, data: parseArguments(call.function.arguments) }]
      : [],
  );
}

/** Keeps only the employees the user named: a model may invent an ID. */
const withKnownEmployees = (data: Record<string, unknown>, ids: Set<string>) =>
  Object.fromEntries(
    Object.entries(data).filter(
      ([field, value]) => !field.endsWith("employee_id") || ids.has(String(value)),
    ),
  );

/** Turns a sentence into an event, or asks for what is missing. It changes nothing in D1. */
export const copilot = new Hono<AppEnv>().post(
  "/",
  validate("json", copilotRequestSchema),
  async (c) => {
    const { text, draft: previous } = c.req.valid("json");
    // Only valid fields go back to the model: the draft must not carry free text either.
    const read = previous && readDraft(previous.type, previous.data);
    const draft = read && {
      type: previous.type,
      data: "event" in read ? { ...read.event.data } : read.data,
    };

    const { results } = await c.env.DB.prepare("SELECT id, name, active FROM employees").all<{
      id: number;
      name: string;
      active: number;
    }>();
    const masked = maskNames(
      text,
      results.map(({ id, name, active }) => ({ id: `E${id}`, name, active: active === 1 })),
    );

    let calls: ToolCall[];
    try {
      calls = await callTools(c.env.AI, masked.text, draft);
    } catch (error) {
      console.error("LLM call failed", error instanceof Error ? error.name : "unknown");
      return c.json({ error: "llm_unavailable" }, 503);
    }

    const reply = (body: CopilotReply) => c.json(body);
    if (calls.length > 1) return reply({ question: ONE_AT_A_TIME, ...(draft && { draft }) });
    const tool = eventTools.find(({ name }) => name === calls[0]?.name);
    const type = draft?.type ?? tool?.name;
    if (!type) return reply({ question: NOT_UNDERSTOOD });

    const added = tool?.name === type ? withKnownEmployees(calls[0]?.data ?? {}, masked.ids) : {};
    const result = readDraft(type, { ...draft?.data, ...added });
    if ("event" in result) return reply({ event: result.event });

    const [field = ""] = result.missing;
    const hint = masked.ambiguous && field.endsWith("employee_id") ? AMBIGUOUS : "";
    return reply({
      question: hint + QUESTIONS[type][field],
      draft: { type, data: result.data },
    });
  },
);
