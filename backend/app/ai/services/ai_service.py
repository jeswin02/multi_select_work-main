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
    extract_first_field_in_tree,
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

    def _build_client(self, api_key: str, base_url: str | None) -> OpenAI:
        if base_url:
            return OpenAI(api_key=api_key, base_url=base_url)
        return OpenAI(api_key=api_key)

    def get_status(self) -> dict[str, Any]:
        """Configuration-only check; does not make a billable LLM request."""
        provider, api_key, _base_url, model = self.settings.configured_ai_target()
        configured = bool(api_key)
        return {
            "provider": provider,
            "configured": configured,
            "model": model,
            "connectivity_tested": False,
            "message": (
                f"{provider} API key is configured. Use POST /api/ai/test to verify a model call."
                if configured
                else "OPENAI_API_KEY / VERCEL_AI_GATEWAY is missing from the backend environment."
            ),
        }

    def test_connectivity(self) -> dict[str, Any]:
        """Make a tiny real model request to verify credentials, network, and model access."""
        provider, api_key, base_url, model = self.settings.configured_ai_target()
        if not api_key:
            logger.warning("LLM connectivity test skipped: no AI API key is configured")
            raise HTTPException(503, "No AI API key is configured in the backend.")

        started = time.perf_counter()
        try:
            client = self._build_client(api_key, base_url)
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
                "LLM connectivity test succeeded | provider=%s | model=%s | "
                "latency_ms=%s | response_id=%s",
                provider,
                model,
                elapsed_ms,
                response_id or "n/a",
            )
            return {
                "ok": True,
                "provider": provider,
                "model": model,
                "latency_ms": elapsed_ms,
                "response": content,
                "response_id": response_id,
            }
        except Exception as exc:
            elapsed_ms = round((time.perf_counter() - started) * 1000)
            logger.exception(
                "LLM connectivity test failed | provider=%s | model=%s | "
                "latency_ms=%s | error_type=%s",
                provider,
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
        """Draft a structured rule using the configured LLM or the offline demo drafter."""
        fields = self.repo.get_active_fields_map()
        template_mappings = self.repo.get_field_template_mappings()
        for fid, meta in fields.items():
            if not meta.get("template_codes") and fid in template_mappings:
                meta["template_codes"] = template_mappings[fid]

        explicit_target = (req.target_field or "").strip()
        if explicit_target and explicit_target not in fields:
            raise HTTPException(400, "Select an active field before drafting a rule.")

        provider, api_key, base_url, model = self.settings.configured_ai_target()
        request_id = uuid.uuid4().hex[:10]
        logger.info(
            "AI rule draft requested | request_id=%s | target_field=%s | "
            "provider=%s | model=%s | api_key_configured=%s",
            request_id,
            explicit_target or "(auto)",
            provider,
            model,
            bool(api_key),
        )
        if api_key:
            return self._draft_with_openai(
                req=req,
                fields=fields,
                api_key=api_key,
                base_url=base_url,
                model=model,
                request_id=request_id,
            )
        return self._draft_offline_demo(req=req, fields=fields, request_id=request_id)

    def _normalize_ai_fields(
        self,
        node: Any,
        fields: dict[str, dict[str, Any]],
        alias_map: dict[str, str],
    ) -> list[str]:
        """Map exact label/alias matches to configured field_ids and return unknown fields."""
        unknown: list[str] = []
        if not isinstance(node, dict):
            return unknown
        if "expectation" in node:
            unknown.extend(self._normalize_ai_fields(node.get("applicability"), fields, alias_map))
            unknown.extend(self._normalize_ai_fields(node.get("expectation"), fields, alias_map))
            return unknown
        for group_key in ("all", "any"):
            if isinstance(node.get(group_key), list):
                for child in node[group_key]:
                    unknown.extend(self._normalize_ai_fields(child, fields, alias_map))
                return unknown
        if "not" in node:
            return self._normalize_ai_fields(node["not"], fields, alias_map)
        raw_field = node.get("field")
        if isinstance(raw_field, str):
            cleaned = raw_field.strip()
            if cleaned not in fields:
                mapped = alias_map.get(cleaned.lower()) or alias_map.get(
                    cleaned.replace("_", " ").lower()
                )
                if mapped:
                    node["field"] = mapped
                else:
                    unknown.append(cleaned)
        return unknown

    def _draft_with_openai(
        self,
        *,
        req: AIRequest,
        fields: dict[str, dict[str, Any]],
        api_key: str,
        base_url: str | None,
        model: str,
        request_id: str,
    ) -> dict[str, Any]:
        started = time.perf_counter()
        try:
            client = self._build_client(api_key, base_url)
            explicit_target = (req.target_field or "").strip()
            field_label = (
                fields[explicit_target].get("label", explicit_target)
                if explicit_target
                else "Auto-detect from THEN expectations"
            )
            target_instruction = (
                f"- Include the selected target field {explicit_target} in the expectation "
                "tree. Other fields can also be used in applicability or expectation.\n"
                if explicit_target
                else "- Set target_field to the primary field from the expectation tree. "
                "Multiple WHEN (applicability) and THEN (expectation) fields are encouraged.\n"
            )
            prompt = (
                "You are a senior business-rules analyst. Convert the requirement into a "
                "positive, deterministic WHEN-THEN validation rule.\n"
                "Return one JSON object with keys: target_field, name, description, "
                "form_types, template_codes, severity, logic, message, action, priority.\n"
                "The logic object MUST have exactly this structure:\n"
                '{"applicability": null OR CONDITION_TREE, "expectation": CONDITION_TREE}\n'
                'A condition tree is a leaf such as {"field":"<field_id>",'
                '"op":"eq","value":"<value>"} or nested all/any/not groups.\n'
                "SEMANTICS ARE CRITICAL:\n"
                "- applicability (WHEN) says WHICH records the rule applies to. If it is null, "
                "the rule applies to every submission.\n"
                "- expectation (THEN) says WHAT those applicable records MUST SATISFY or "
                "default to. Multiple expectations should be combined with all.\n"
                "- Do not write violation predicates. Encode positive expectations directly: "
                '{"all":[{"field":"<field_a>","op":"eq","value":"<val_a>"},'
                '{"field":"<field_b>","op":"eq","value":"<val_b>"}]}.\n'
                '- "must be one of these values" => op "in" with a JSON array; '
                '"must not exceed 20 characters" => length_lte 20; "required" => not_empty.\n'
                "- Do not add a form_type condition because form_types scopes the rule.\n"
                f"{target_instruction}"
                "- NEVER invent field IDs. Use ONLY exact keys from ALLOWED FIELD IDS and "
                "only operators in each field's allowed_operators.\n"
                "- template_codes should be a list of template codes (e.g. [\"FM\"], [\"MDM\"], "
                "or [] for all) matching the selected templates or fields used.\n"
                "- form_types must be selected from AVAILABLE FORM TYPES. Use REJECT for "
                "blocking failures and REVIEW for manual review.\n"
                f"ALLOWED FIELD IDS: {json.dumps(list(fields.keys()))}\n"
                f"AVAILABLE FIELD METADATA (with template_codes): "
                f"{json.dumps(fields, ensure_ascii=False)}\n"
                f"AVAILABLE FORM TYPES: {json.dumps(FORM_TYPES)}\n"
                f"SELECTED TARGET FIELD: {explicit_target or 'auto'} ({field_label})\n"
                f"USER-SELECTED FORM TYPES: {json.dumps(req.form_types or FORM_TYPES)}\n"
                f"USER-SELECTED TEMPLATES: {json.dumps(req.template_codes)}\n"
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
                            "Return only valid JSON. Separate WHEN (applicability) from "
                            "THEN (expectation). Use only exact field IDs from ALLOWED FIELD IDS."
                        ),
                    },
                    {"role": "user", "content": prompt},
                ],
                response_format={"type": "json_object"},
            )
            elapsed_ms = round((time.perf_counter() - started) * 1000)
            raw_content = (response.choices[0].message.content or "{}").strip()
            if raw_content.startswith("```"):
                raw_content = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw_content).strip()
            data: dict[str, Any] = json.loads(raw_content)
            if not isinstance(data.get("logic"), dict):
                raise ValueError("AI returned an invalid rule logic structure.")
            logic = data["logic"]
            if "expectation" not in logic:
                raise ValueError("AI response did not separate applicability and expectation.")

            alias_map = {alias: fid for alias, fid in self._build_field_aliases(fields)}
            unknown_fields = sorted(set(self._normalize_ai_fields(logic, fields, alias_map)))
            if unknown_fields:
                raise HTTPException(
                    422,
                    "This rule references field(s) not configured in Field Management: "
                    f"{', '.join(unknown_fields)}. Add them in Field Management first, "
                    "or rephrase using configured fields.",
                )

            validate_logic(logic, fields)

            if explicit_target:
                if data.get("target_field") != explicit_target:
                    data["target_field"] = explicit_target
                if not has_field_in_tree(logic["expectation"], explicit_target):
                    raise ValueError(
                        "Generated expectation does not contain the selected target field."
                    )
            else:
                inferred = extract_first_field_in_tree(logic["expectation"])
                if not inferred or inferred not in fields:
                    raise ValueError("Generated expectation did not reference a valid field.")
                data["target_field"] = inferred

            if not data.get("form_types"):
                data["form_types"] = list(req.form_types or FORM_TYPES)
            if not set(data.get("form_types", [])).issubset(set(FORM_TYPES)):
                raise ValueError("AI returned an unknown form type.")

            raw_tpl_codes = data.get("template_codes") or req.template_codes or []
            data["template_codes"] = sorted(
                {str(c).strip().upper() for c in raw_tpl_codes if str(c).strip()}
            )
            data["priority"] = normalize_priority(data.get("priority", 100))
            data["enabled"] = bool(data.get("enabled", True))
            data["ai_mode"] = "openai"
            data["assumptions"] = (
                "Generated by the configured LLM using Field Management metadata. "
                "Review and edit WHEN/THEN conditions before saving."
            )
            logger.info(
                "AI rule draft completed | request_id=%s | model=%s | latency_ms=%s",
                request_id,
                model,
                elapsed_ms,
            )
            return data
        except HTTPException:
            raise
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

    def _build_field_aliases(
        self,
        fields: dict[str, dict[str, Any]],
    ) -> list[tuple[str, str]]:
        """Return (alias, field_id) pairs sorted longest-first for deterministic matching."""
        pairs: list[tuple[str, str]] = []
        for fid, meta in fields.items():
            candidates = {
                fid.lower(),
                fid.replace("_", " ").lower(),
            }
            raw_label = str(meta.get("label") or "").strip()
            if raw_label:
                clean_label = raw_label.rstrip(":").strip().lower()
                candidates.add(clean_label)
                for part in raw_label.split("/"):
                    part_clean = part.rstrip(":").strip().lower()
                    if len(part_clean) >= 2:
                        candidates.add(part_clean)
            for alias in candidates:
                if alias:
                    pairs.append((alias, fid))
        pairs.sort(key=lambda item: len(item[0]), reverse=True)
        return pairs

    def _parse_clause(
        self,
        clause: str,
        aliases: list[tuple[str, str]],
        fields: dict[str, dict[str, Any]],
    ) -> dict[str, Any] | None:
        text = clause.strip()
        if not text:
            return None
        lower = text.lower()
        matched_fid: str | None = None
        matched_end = -1
        for alias, fid in aliases:
            pattern = rf"(?<![a-z0-9_]){re.escape(alias)}(?![a-z0-9_])"
            match = re.search(pattern, lower)
            if match:
                matched_fid = fid
                matched_end = match.end()
                break
        if matched_fid is None:
            return None

        meta = fields[matched_fid]
        allowed_ops = set(meta.get("allowed_operators") or ["eq", "neq"])
        remainder = text[matched_end:].strip().lstrip(":").strip()
        rem_lower = remainder.lower()

        if any(tok in rem_lower for tok in ("not empty", "required", "mandatory", "must exist")):
            if "not_empty" in allowed_ops:
                return {"field": matched_fid, "op": "not_empty"}
        if any(tok in rem_lower for tok in ("is empty", "must be empty", "is blank")):
            if "empty" in allowed_ops:
                return {"field": matched_fid, "op": "empty"}

        # Detect operator prefix in remainder
        op = "eq"
        val_text = remainder
        op_patterns: list[tuple[str, str]] = [
            (r"^(?:(?:must|should)\s+be\s+|is\s+)?(?:not\s+one\s+of|not\s+in)\s+", "not_in"),
            (r"^(?:(?:must|should)\s+be\s+|is\s+)?(?:one\s+of|among|in)\s+", "in"),
            (r"^(?:is\s+not|not\s+equal(?:\s+to)?|!=|<>)\s*", "neq"),
            (r"^(?:>=|at\s+least|greater\s+than\s+or\s+equal(?:\s+to)?)\s*", "gte"),
            (r"^(?:<=|at\s+most|less\s+than\s+or\s+equal(?:\s+to)?)\s*", "lte"),
            (r"^(?:>|greater\s+than)\s*", "gt"),
            (r"^(?:<|less\s+than)\s*", "lt"),
            (r"^(?:contains)\s+", "contains"),
            (r"^(?:matches\s+regex|regex)\s+", "regex"),
            (
                r"^(?:=|==|(?:must|should)\s+(?:be|equal)|is\s+equal\s+to|equals|is|set\s+to|be)\s*",
                "eq",
            ),
        ]
        for pat, candidate_op in op_patterns:
            m = re.match(pat, remainder, flags=re.IGNORECASE)
            if m:
                op = candidate_op
                val_text = remainder[m.end() :].strip()
                break

        if op not in allowed_ops:
            if "eq" in allowed_ops:
                op = "eq"
            elif allowed_ops:
                op = next(iter(allowed_ops))

        if op in ("empty", "not_empty"):
            return {"field": matched_fid, "op": op}

        val_text = val_text.strip().strip('"').strip("'").rstrip(".").strip()
        if not val_text:
            return None

        if op in ("in", "not_in"):
            items = [
                v.strip().strip('"').strip("'")
                for v in re.split(r"\s*,\s*|\s+or\s+", val_text, flags=re.IGNORECASE)
                if v.strip()
            ]
            if not items:
                return None
            return {"field": matched_fid, "op": op, "value": items}

        # Match configured allowed_values case-insensitively when present
        configured = meta.get("allowed_values") or []
        for candidate in configured:
            if str(candidate).casefold() == val_text.casefold():
                return {"field": matched_fid, "op": op, "value": candidate}

        if meta.get("type") in ("number", "integer"):
            try:
                num_val: Any = int(val_text) if meta.get("type") == "integer" else float(val_text)
                return {"field": matched_fid, "op": op, "value": num_val}
            except ValueError:
                pass

        return {"field": matched_fid, "op": op, "value": val_text}

    def _parse_when_then_prompt(
        self,
        prompt: str,
        fields: dict[str, dict[str, Any]],
    ) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
        aliases = self._build_field_aliases(fields)
        when_part = ""
        then_part = prompt

        split_match = re.search(
            r"\b(?:then|expect(?:ations?)?)\b\s*[:,\-]?\s*|=>|->",
            prompt,
            flags=re.IGNORECASE,
        )
        if split_match:
            when_part = re.sub(
                r"^\s*(?:when|if|for)\b\s*[:,]?\s*",
                "",
                prompt[: split_match.start()],
                flags=re.IGNORECASE,
            ).strip()
            then_part = prompt[split_match.end() :].strip()

        def _extract_list(segment: str) -> list[dict[str, Any]]:
            if not segment:
                return []
            parts = re.split(r"\s*(?:,|;|\n|\band\b)\s*", segment, flags=re.IGNORECASE)
            leaves: list[dict[str, Any]] = []
            for part in parts:
                leaf = self._parse_clause(part, aliases, fields)
                if leaf is not None:
                    leaves.append(leaf)
            return leaves

        return _extract_list(when_part), _extract_list(then_part)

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
        form_types = (
            req.form_types or [x for x in FORM_TYPES if x.lower() in text] or list(FORM_TYPES)
        )

        template_codes = sorted(
            {c.strip().upper() for c in req.template_codes if c.strip()}
            or {code for code in ("FM", "MDM") if re.search(rf"\b{code.lower()}\b", text)}
        )

        # Try natural-language WHEN -> THEN parsing against Field Management fields first
        has_when_then_sep = bool(
            re.search(
                r"\b(?:then|expect(?:ations?)?)\b|=>|->",
                req.prompt,
                flags=re.IGNORECASE,
            )
        )
        explicit_target = (req.target_field or "").strip()
        parsed_when, parsed_then = (
            self._parse_when_then_prompt(req.prompt, fields)
            if (has_when_then_sep or not explicit_target)
            else ([], [])
        )

        if parsed_then and (
            not explicit_target or any(leaf["field"] == explicit_target for leaf in parsed_then)
        ):
            app_node: dict[str, Any] | None = (
                {"all": parsed_when}
                if len(parsed_when) > 1
                else (parsed_when[0] if parsed_when else None)
            )
            exp_node: dict[str, Any] = (
                {"all": parsed_then} if len(parsed_then) > 1 else parsed_then[0]
            )
            parsed_logic: dict[str, Any] = {"applicability": app_node, "expectation": exp_node}
            validate_logic(parsed_logic, fields)
            chosen_target = explicit_target or str(parsed_then[0]["field"])
            summary = ", ".join(
                f"{fields[leaf['field']]['label']} = {leaf.get('value', leaf['op'])}"
                for leaf in parsed_then
            )
            return {
                "name": "AI Draft – " + (req.prompt[:38].strip() or "Business Rule"),
                "description": (
                    "Generated by the local deterministic WHEN-THEN drafter using "
                    "configured Field Management fields."
                ),
                "target_field": chosen_target,
                "form_types": form_types,
                "template_codes": template_codes,
                "severity": "error",
                "enabled": True,
                "logic": parsed_logic,
                "message": f"Expected values: {summary}.",
                "action": "REJECT",
                "priority": 100,
                "ai_mode": "demo",
                "assumptions": (
                    "No OPENAI_API_KEY was configured. Parsed WHEN/THEN clauses using "
                    "fields from Field Management; review and edit before saving."
                ),
            }

        applicability: list[dict[str, Any]] = list(parsed_when)
        if not applicability:
            if "existing customer" in text or "customer type is existing" in text:
                applicability.append({"field": "customer_type", "op": "eq", "value": "Existing"})
            elif "new customer" in text or "customer type is new" in text:
                applicability.append({"field": "customer_type", "op": "eq", "value": "New"})

        field = explicit_target
        if not field:
            raise HTTPException(
                422,
                "Could not identify THEN expectation fields from your description. "
                "Use 'WHEN <field> = <value> THEN <field> = <value>' with configured "
                "Field Management field names, or configure OPENAI_API_KEY.",
            )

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
            elif "at least" in text or "minimum" in text or "greater than or equal" in text:
                op = "gte"
            elif "less than" in text or "below" in text:
                op = "lt"
            elif (
                "greater than" in text or "above" in text or "more than" in text or "exceed" in text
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
            "template_codes": template_codes,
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
