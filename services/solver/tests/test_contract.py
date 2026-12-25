"""The Pydantic models match the Zod schemas, which are the source of truth (ADR-004)."""

import json
from pathlib import Path
from typing import Any

import pytest
from pydantic import BaseModel

from pillbox_solver.schemas import ExplainResponse, SolveRequest, SolveResponse

CONTRACT = Path(__file__).parents[3] / "packages/schema/solver.schema.json"
SAFE_INTEGER = 2**53 - 1

# Wording and notation only: they do not change which documents are valid.
IGNORED = {"$defs", "$schema", "title", "description", "default", "discriminator", "uniqueItems"}


def normalize(node: Any, defs: dict[str, Any]) -> Any:
    """Rewrites a JSON Schema so that Zod's and Pydantic's notations compare equal."""
    if isinstance(node, list):
        return [normalize(item, defs) for item in node]
    if not isinstance(node, dict):
        return node
    if "$ref" in node:
        return normalize(defs[node["$ref"].removeprefix("#/$defs/")], defs)

    result: dict[str, Any] = {}
    for key, value in node.items():
        if key == "properties":
            result[key] = {name: normalize(schema, defs) for name, schema in value.items()}
        elif key in ("oneOf", "anyOf"):
            result["anyOf"] = sorted(normalize(value, defs), key=json.dumps)
        elif key in ("enum", "required"):
            result[key] = sorted(value)
        elif key not in IGNORED:
            result[key] = normalize(value, defs)

    # Zod bounds every integer to what JavaScript represents exactly.
    if result.get("type") == "integer":
        result = {k: v for k, v in result.items() if v not in (SAFE_INTEGER, -SAFE_INTEGER)}
    # A record keyed by ID: `patternProperties` for Pydantic, `propertyNames` for Zod.
    if "patternProperties" in result:
        [(pattern, values)] = result.pop("patternProperties").items()
        result.pop("additionalProperties", None)
        result["propertyNames"] = {"type": "string", "pattern": pattern}
        result["additionalProperties"] = values
    return dict(sorted(result.items()))


@pytest.mark.parametrize(
    ("name", "model"),
    [("request", SolveRequest), ("response", SolveResponse), ("explanation", ExplainResponse)],
)
def test_models_match_the_zod_schemas(name: str, model: type[BaseModel]) -> None:
    expected = json.loads(CONTRACT.read_text())[name]
    # "serialization" lists fields with a default as required, as the Zod schemas do.
    actual = model.model_json_schema(mode="serialization")
    assert normalize(actual, actual["$defs"]) == normalize(expected, {})
