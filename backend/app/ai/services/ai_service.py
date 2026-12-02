import json
import logging
import re
import time
import uuid
from typing import Any

from fastapi import HTTPException
from openai import OpenAI
from sqlalchemy.orm import Session

from app.ai.repositories.ai_repository import AIRepository
from app.ai.schemas.ai_schema import AIRequest
from app.common.services.rule_engine import (
    has_field_in_tree,
    normalize_priority,
    validate_logic,
)
from app.common.settings import get_settings
from app.common.utils.constants import FORM_TYPES

logger = logging.getLogger("ruleflow.ai")


class AIService:
    """Service for AI status checks, connectivity tests, and rule drafting."""

    def __init__(self, db: Session) -> None:
        self.repo = AIRepository(db)
        self.settings = get_settings()

    def get_status(self) -> dict[str, Any]:
        """Configuration-only check; does not make a billable LLM request."""
        configured = bool(self.settings.configured_openai_key())
        model = self.settings.configured_openai_model()
        return {
            "provider": "openai",
            "configured": configured,
            "model": model,
            "connectivity_tested": False,
            "message": (
                "API key is configured. Use POST /api/ai/test to verify an actual model call."
                if configured
                else "OPENAI_API_KEY is missing from the backend environment."
            ),
        }

    def test_connectivity(self) -> dict[str, Any]:
        """Make a tiny real model request to verify credentials, network, and model access."""
        api_key = self.settings.configured_openai_key()
        model = self.settings.configured_openai_model()
        if not api_key:
            logger.warning("LLM connectivity test skipped: OPENAI_API_KEY is not configured")
            raise HTTPException(503, "OPENAI_API_KEY is not configured in the backend.")

        started = time.perf_counter()
        try:
            client = OpenAI(api_key=api_key)
            response = client.chat.completions.create(
                model=model,
                messages=[
                    {
                        "role": "user",
                        "content": 'Return exactly this JSON: {"llm_status":"ok"}',
                    }
                ],
                response_format={"type": "json_object"},
                max_tokens=30,
            )
            elapsed_ms = round((time.perf_counter() - started) * 1000)
            content = response.choices[0].message.content or ""
            response_id = getattr(response, "id", None)
            logger.info(
                "LLM connectivity test succeeded | model=%s | latency_ms=%s | response_id=%s",
                model,
                elapsed_ms,
                response_id or "n/a",
            )
            return {
                "ok": True,
                "provider": "openai",
                "model": model,
                "latency_ms": elapsed_ms,
                "response": content,
                "response_id": response_id,
            }
        except Exception as exc:
            elapsed_ms = round((time.perf_counter() - started) * 1000)
            logger.exception(
                "LLM connectivity test failed | model=%s | latency_ms=%s | error_type=%s",
                model,
                elapsed_ms,
                type(exc).__name__,
            )
            raise HTTPException(
                502,
                f"LLM connectivity test failed ({type(exc).__name__}). "
                "Check backend logs for details.",
            ) from exc

    def draft_rule(self, req: AIRequest) -> dict[str, Any]:
        """Draft a structured rule using OpenAI when configured or the offline demo drafter."""
        fields = self.repo.get_active_fields_map()
        if req.target_field not in fields:
            raise HTTPException(400, "Select an active field before drafting a rule.")

        api_key = self.settings.configured_openai_key()
        model = self.settings.configured_openai_model()
        request_id = uuid.uuid4().hex[:10]
        logger.info(
            "AI rule draft requested | request_id=%s | target_field=%s | "
            "model=%s | api_key_configured=%s",
            request_id,
            req.target_field,
            model,
            bool(api_key),
        )
        if api_key:
            return self._draft_with_openai(
                req=req,
                fields=fields,
                api_key=api_key,
                model=model,
                request_id=request_id,
            )
        return self._draft_offline_demo(req=req, fields=fields, request_id=request_id)

    def _draft_with_openai(
        self,
        *,
        req: AIRequest,
        fields: dict[str, dict[str, Any]],
        api_key: str,
        model: str,
        request_id: str,
    ) -> dict[str, Any]:
        started = time.perf_counter()
        try:
            client = OpenAI(api_key=api_key)
            field_label = fields[req.target_field].get("label", req.target_field)
            prompt = (
                "You are a senior business-rules analyst. Convert the requirement into a "
                "positive, deterministic validation rule.\n"
                "Return one JSON object with keys: target_field, name, description, "
                "form_types, severity, logic, message, action, priority.\n"
                "The logic object MUST have exactly this structure:\n"
                '{"applicability": null OR CONDITION_TREE, "expectation": CONDITION_TREE}\n'
                'A condition tree is a leaf such as {"field":"sales_organization",'
                '"op":"regex","value":"^2[0-9]{3}$"} or nested all/any/not groups.\n'
                "SEMANTICS ARE CRITICAL:\n"
                "- applicability says WHICH submissions the rule applies to. If it is null, "
                "the rule applies to every submission of the selected form_types.\n"
                "- expectation says WHAT those applicable submissions MUST SATISFY. "
                "A true expectation means PASS. A false expectation means FAIL.\n"
                "- Do not write violation predicates. Encode the positive requirement directly: "
                '"must start with 2 and contain exactly four digits" => regex ^2[0-9]{3}$; '
                '"must equal 1100" => eq 1100; "must be one of these values" => in with value '
                "as a JSON array of every permitted option (never a single string); "
                '"must not be any of these values" => not_in with a JSON array; '
                '"must not exceed 20 characters" => length_lte 20. For example: '
                '{"field":"business_model","op":"in","value":["5252 3PL","5252 MDP"]}.\n'
                '- "required" => not_empty. A positive expectation is evaluated as true=pass.\n'
                '- Phrases such as "when Customer Type is Z002" or "only for Z001" normally '
                "belong in applicability, not expectation. The selected form_types already "
                "scope the rule to Customer Master Data; do not add a form_type condition "
                "because it is not an editable form field.\n"
                "- Conditions that describe the desired field value or data quality belong in "
                "expectation. Keep Customer Type / Business Model scope conditions in "
                "applicability when appropriate.\n"
                "- If a rule has several mandatory expectations, combine them with all. "
                "If any one of several acceptable alternatives is sufficient, use any. "
                "Preserve the user's AND/OR meaning.\n"
                f"- Include the selected target field {req.target_field} in the expectation "
                "tree. Other fields can be used in either section as appropriate.\n"
                "- Use only available field IDs and their allowed operators. Values must "
                "respect field data types and allowed values.\n"
                "- form_types must be selected from the available form types. Use REJECT for "
                "blocking failures and REVIEW for manual review. Lower numeric priority "
                "executes first.\n"
                f"AVAILABLE FIELD METADATA: {json.dumps(fields, ensure_ascii=False)}\n"
                "BUSINESS CONTEXT: Treat configured field metadata as the source of truth "
                "for field values and types. Do not assume dependent dropdown behavior, derive "
                "one field from another, or invent cross-field restrictions. Encode only the "
                "business relationships explicitly stated in the user requirement as rule "
                "applicability and expectation conditions. The exact Region / Province mapping "
                "for shipping conditions has not been supplied, so do not invent a "
                "region-specific choice.\n"
                f"AVAILABLE FORM TYPES: {json.dumps(FORM_TYPES)}\n"
                f"SELECTED TARGET FIELD: {req.target_field} ({field_label})\n"
                f"USER-SELECTED FORM TYPES: {json.dumps(req.form_types or FORM_TYPES)}\n"
                f"EXISTING RULE CONTEXT (if any): "
                f"{json.dumps(req.existing_rule or {}, ensure_ascii=False)}\n"
                f"BUSINESS REQUIREMENT: {req.prompt}"
            )
            response = client.chat.completions.create(
                model=model,
                messages=[
                    {
                        "role": "system",
                        "content": (
                            "Return only valid JSON. You must follow the positive expectation "
                            "semantics and separate applicability from expectation. "
                            "Never invent fields or operators."
                        ),
                    },
                    {"role": "user", "content": prompt},
                ],
                response_format={"type": "json_object"},
            )
            elapsed_ms = round((time.perf_counter() - started) * 1000)
            raw_content = response.choices[0].message.content or "{}"
            data: dict[str, Any] = json.loads(raw_content)
            if data.get("target_field") != req.target_field or not isinstance(
                data.get("logic"),
                dict,
            ):
                raise ValueError(
                    "AI returned an invalid rule structure or changed the selected target field."
                )
            logic = data["logic"]
            if "expectation" not in logic:
                raise ValueError("AI response did not separate applicability and expectation.")
            validate_logic(logic, fields)
            if not has_field_in_tree(logic["expectation"], req.target_field):
                raise ValueError(
                    "Generated expectation does not contain the selected target field."
                )
            if not set(data.get("form_types", [])).issubset(set(FORM_TYPES)):
                raise ValueError("AI returned an unknown form type.")

            data["priority"] = normalize_priority(data.get("priority", 100))
            data["enabled"] = bool(data.get("enabled", True))
            data["ai_mode"] = "openai"
            data["assumptions"] = (
                "Generated by the configured LLM. Applicability determines whether the rule "
                "runs; expectations determine pass/fail. Review and test before publishing."
            )
            logger.info(
                "AI rule draft completed | request_id=%s | model=%s | latency_ms=%s",
                request_id,
                model,
                elapsed_ms,
            )
            return data
        except Exception as exc:
            elapsed_ms = round((time.perf_counter() - started) * 1000)
            logger.exception(
                "LLM rule generation failed | request_id=%s | model=%s | "
                "latency_ms=%s | error_type=%s",
                request_id,
                model,
                elapsed_ms,
                type(exc).__name__,
            )
            raise HTTPException(
                502,
                f"LLM call failed ({type(exc).__name__}). "
                "Check backend logs; no demo fallback was used.",
            ) from exc

    def _draft_offline_demo(
        self,
        *,
        req: AIRequest,
        fields: dict[str, dict[str, Any]],
        request_id: str,
    ) -> dict[str, Any]:
        logger.warning(
            "Using deterministic demo rule drafter | request_id=%s | "
            "reason=OPENAI_API_KEY_missing",
            request_id,
        )
        text = req.prompt.lower()
        form_types = req.form_types or [x for x in FORM_TYPES if x.lower() in text] or list(
            FORM_TYPES
        )
        applicability: list[dict[str, Any]] = []
        if "existing customer" in text or "customer type is existing" in text:
            applicability.append({"field": "customer_type", "op": "eq", "value": "Existing"})
        elif "new customer" in text or "customer type is new" in text:
            applicability.append({"field": "customer_type", "op": "eq", "value": "New"})

        field = req.target_field
        expectation: dict[str, Any]
        message = "The submitted value does not satisfy the configured business expectation."
        if field == "requested_amount":
            match = re.search(r"\$?([0-9][0-9,]*(?:\.[0-9]+)?)", req.prompt)
            if not match:
                raise HTTPException(
                    422,
                    "Demo mode needs a numeric threshold. "
                    "Configure OPENAI_API_KEY for broader rule generation.",
                )
            value = float(match.group(1).replace(",", ""))
            if any(
                x in text
                for x in (
                    "not exceed",
                    "no more than",
                    "at most",
                    "maximum",
                    "less than or equal",
                    "up to",
                )
            ):
                op = "lte"
            elif (
                "at least" in text
                or "minimum" in text
                or "greater than or equal" in text
            ):
                op = "gte"
            elif "less than" in text or "below" in text:
                op = "lt"
            elif (
                "greater than" in text
                or "above" in text
                or "more than" in text
                or "exceed" in text
            ):
                op = "gt"
            else:
                raise HTTPException(
                    422,
                    "Demo mode cannot determine whether the amount threshold is inclusive. "
                    "Configure OPENAI_API_KEY or specify less than/at most/greater than/at least.",
                )
            expectation = {"field": field, "op": op, "value": value}
            message = f"Requested Amount must satisfy {op} {value:,.2f}."
        elif field == "applicant_name":
            match = re.search(
                r"(?:not exceed|cannot exceed|must not exceed|maximum of|max(?:imum)?\s*)"
                r"\s*(\d+)\s*(?:characters?|chars?)",
                text,
            )
            if match:
                limit = int(match.group(1))
                expectation = {"field": field, "op": "length_lte", "value": limit}
                message = f"Applicant Name must not exceed {limit} characters."
            elif any(x in text for x in ("special character", "special characters", "symbols")):
                expectation = {"not": {"field": field, "op": "regex", "value": "[^A-Za-z0-9 ]"}}
                message = "Applicant Name must not contain special characters."
            elif any(
                x in text for x in ("lowercase only", "lower case only", "small letters only")
            ):
                expectation = {"not": {"field": field, "op": "regex", "value": "[A-Z]"}}
                message = "Applicant Name must contain lowercase letters only."
            elif "required" in text or "mandatory" in text:
                expectation = {"field": field, "op": "not_empty"}
                message = "Applicant Name is required."
            else:
                raise HTTPException(
                    422,
                    "Demo mode cannot safely interpret this Applicant Name requirement. "
                    "Configure OPENAI_API_KEY for broader rule generation.",
                )
        elif field in fields and fields[field].get("allowed_values"):
            configured: list[Any] = fields[field]["allowed_values"]
            mentioned = [v for v in configured if str(v).lower() in text]
            if (
                any(token in text for token in ("one of", "any of", "among", "either"))
                and len(mentioned) > 1
            ):
                expectation = {"field": field, "op": "in", "value": mentioned}
                listed_values = ", ".join(map(str, mentioned))
                message = (
                    f"{fields[field]['label']} must be one of the configured values: "
                    f"{listed_values}."
                )
            elif mentioned:
                chosen = mentioned[0]
                expectation = {"field": field, "op": "eq", "value": chosen}
                message = f"{fields[field]['label']} must be {chosen}."
            else:
                raise HTTPException(
                    422,
                    "Demo mode could not identify an allowed value for the selected field.",
                )
        else:
            raise HTTPException(
                422,
                "This requirement needs the configured LLM. "
                "Set OPENAI_API_KEY to generate complex rules.",
            )

        logic: dict[str, Any] = {
            "applicability": (
                {"all": applicability}
                if len(applicability) > 1
                else (applicability[0] if applicability else None)
            ),
            "expectation": expectation,
        }
        validate_logic(logic, fields)
        return {
            "name": "AI Draft – " + (req.prompt[:38].strip() or "Business Rule"),
            "description": (
                "Generated by the local deterministic demo drafter. "
                "Review the applicability and expectation before publishing."
            ),
            "target_field": field,
            "form_types": form_types,
            "severity": "error",
            "enabled": True,
            "logic": logic,
            "message": message,
            "action": "REJECT",
            "priority": 100,
            "ai_mode": "demo",
            "assumptions": (
                "No OPENAI_API_KEY was configured. "
                "This is a limited deterministic draft, not an LLM response."
            ),
        }
