# RuleFlow — Customer Master Data AI Business Rules Demo

A client-demo variant of RuleFlow using the existing React + FastAPI + SQLite architecture.

## What is included

- Seven initial Customer Master fields, each independently editable/selectable from its configured master values.
- Cross-field restrictions are enforced by configurable business rules, not by dependent dropdown filtering or silent backend derivation.
- All seven fields remain visible, including Linked Sold-To Customer; rules determine when a field is required or valid.
- AI Rule Assistant (OpenAI when configured; limited deterministic demo drafting when no key is configured).
- Visual condition editor, rule catalogue, rule versioning and deterministic Python rule execution.
- Dynamic field management so a business user can add, edit, and deactivate custom fields. Newly added active fields appear on the submission form and in the visual Rule Builder, AI Rule Assistant, validation engine, and conditional approval routing.
- SQLite persistence and configurable conditional approval routing (ALL/ANY conditions, priority, multiple approvers, and a form-type fallback).
- Separate `customer_master_demo.db` database by default, so this use case does not overwrite the original `demo.db`.

The LLM drafts rule JSON only. The saved JSON is evaluated by the Python rule engine; the LLM is not called for each form submission.

## Initial form — seven fields

1. Customer Type
2. Business Model
3. Company Code
4. Sales Organization
5. Region / Province
6. Shipping Condition
7. Linked Sold-To Customer

Each field is populated from its own configured `allowed_values` master list where applicable. The UI does not filter Business Model based on Customer Type, derive Company Code, hide Linked Sold-To Customer, or clear Shipping Condition for Z003. The backend also preserves the submitted values. Configure explicit applicability and expectation rules in the Rule Builder to validate combinations such as Customer Type + Business Model, Company Code mappings, Sales Organization prefixes, and Shipping Condition rules.

Field-level `allowed_values` still validates that a selected value belongs to that field's own master list. Cross-field combinations belong in the rule engine.

## Run locally

### Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Edit backend/.env and add OPENAI_API_KEY if you want live LLM drafting.
uvicorn main:app --reload --port 8000
```

### Frontend — open a second terminal

```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. Backend health is http://localhost:8000/api/health and API docs are at http://localhost:8000/docs.


## Conditional approval routing

Approval routing is no longer limited to a fixed Customer Type mapping. In **Approver routing**, create policies with:

- Policy name and form type.
- One or more conditions using any active form field and its configured operators.
- `ALL` (AND) or `ANY` (OR) matching across the conditions.
- Priority (lower number is evaluated first).
- One or more assigned approvers.

The backend evaluates enabled policies in ascending priority order. The **first matching policy wins**. If no policy matches, the original form-type default approver list is used as a fallback. The selected policy name, conditions and assigned approvers are stored with the submission for auditability. Existing submissions retain their assigned approvers even if policies are later changed.

Example policies:

| Priority | Conditions | Approver |
|---:|---|---|
| 10 | Customer Type equals Z001 | sarah.lee |
| 20 | Business Model equals 7258 Consignment | michael.chen |
| 30 | Region / Province equals ON AND Company Code equals 5252 | james.wilson |

This is a configurable condition-based routing engine, not a hard-coded Customer Type switch. Newly created active fields can be used in routing conditions after they are saved in Field Management.

## Database

The default database is `backend/customer_master_demo.db`. Set `DB_PATH` in the environment to override it. The original RuleFlow `demo.db` is not reused by default. Stopping Uvicorn does not delete this database.

## Suggested client demo sequence

1. Open **New submission** and confirm that every configured Customer Master field is available independently.
2. Open **Rule builder** and create a cross-field rule, for example Customer Type = Z001 AND Business Model = 5252 3PL -> Sales Organization must match `^2[0-9]{3}$`.
3. Use `in` / `not_in` and confirm that comparison checkboxes flow horizontally across the wider value area.
4. Submit valid and invalid combinations to show PASS / FAIL / NOT_APPLICABLE execution traces.
5. Open **Field management**, select **Add new field**, and add a field such as `Customer Reference`. After saving, it appears on the form and in rule/routing field selectors.
6. Create a rule against the new field and submit values that pass and fail it.
7. Open **Approver routing** and create a conditional policy such as `Customer Type equals Z001` -> assign `sarah.lee`.
8. Add a second policy such as `Business Model equals 7258 Consignment` -> assign `michael.chen`; change priority to demonstrate first-match routing.
9. Submit matching and non-matching requests. The first enabled matching policy by ascending priority assigns the approver(s); if no policy matches, the form-type fallback approvers are used.
10. Switch to the assigned approver account to demonstrate approval.

## Important business assumptions / items requiring confirmation

The supplied requirement did not define the exact Region / Province to Shipping Condition mapping. The demo includes the master values, but the following relationships should be encoded as explicit business rules only after the business confirms them:

- Z001 + 7258 Buy Sell + 1xxx -> Y1
- Z001 + 7258 Consignment + 1100 -> Y1
- Z001 + 5252 3PL + 2xxx -> Y1 or Z1 (region-specific choice not encoded)
- Z001 + 5252 MDP + 4xxx -> ZA or ZB (province-specific choice not encoded)

Z002 Shipping Condition is said to derive from the linked Ship-To location, but the supplied seven-field form does not include a Ship-To location or an authoritative location-to-condition mapping. It is therefore not automatically derived in this demo. Z003 Shipping Condition is not automatically cleared; configure a rule if it must be blank.

RTV and Clinical Trial Sales Organization patterns (3xxx / 5xxx) are not modeled because no dedicated scenario field or detailed combination mapping was supplied. Credit data, financial data and bank-account data are also not individual form fields in this seven-field demo; the rule prompts cannot enforce their presence until those fields are added.

This is a demo configuration, not a production SAP master-data integration. Confirm the complete mapping tables, source-of-truth values, authorization model and SAP integration behaviour with the business before production use.


## Multi-value conditions (`in` / `not_in`)

The visual Rule Builder and Conditional Approver Routing editor support selecting multiple comparison values for `in` (Is one of) and `not_in` (Is not one of). When field metadata defines allowed values, the UI displays horizontally flowing, non-wrapping checkbox labels in a wider comparison area; for free-entry fields, enter comma-separated values. The API stores the comparison as a JSON array. Existing saved rules that use a single scalar value remain supported for backward compatibility.

Example:

```json
{
  "field": "business_model",
  "op": "in",
  "value": ["5252 3PL", "5252 MDP", "7258 Buy Sell", "7258 Consignment"]
}
```
