# Customer Master Data — AI Rule Assistant prompts

For every prompt below:

1. Open **Rule builder**.
2. Select the stated **Field to validate**.
3. Paste the natural-language prompt into **Describe the rule**.
4. Click **Generate rule with AI**.
5. Review applicability and expectation, then save the rule.
6. Select **Customer Master Data** as the applicable form type if it is not already selected.

Use `REJECT` for rules that should block a submission. These prompts are designed for the fields and mappings supplied for this demo.

## Rule 1 — Business Model depends on Customer Type

**Field to validate:** `Business Model`

**Paste into AI Rule Assistant:**

> Validate the Business Model against Customer Type. If Customer Type is Z001, Business Model must be one of 5252 3PL, 5252 MDP, 7258 Buy Sell, or 7258 Consignment. If Customer Type is Z001 Pick Pack Ship, Business Model must be either 5252 3PL or 5252 MDP. If Customer Type is Z002, Business Model must be one of 7258 Buy Sell, 7258 Consignment, or 5252 3PL. If Customer Type is Z003, Business Model must be either 7258 Buy Sell or 5252 3PL. Reject any other Customer Type and Business Model combination.

The form dropdown also filters the options immediately. This rule provides server-side business-rule validation and an execution trace.

## Rule 2 — Business Model determines Company Code

**Field to validate:** `Company Code`

**Paste into AI Rule Assistant:**

> Company Code must be 5252 when Business Model is 5252 3PL or 5252 MDP. Company Code must be 7258 when Business Model is 7258 Buy Sell or 7258 Consignment. Company Code must not be maintained for Customer Type Z002. Reject any mismatch.

Company Code is derived by the backend and is read-only in the form. This rule acts as a consistency check on the derived value; it is not the derivation mechanism itself.

## Rule 3 — Sales Organization for Z001

**Field to validate:** `Sales Organization`

**Paste into AI Rule Assistant:**

> Apply this rule only when Customer Type is Z001. If Business Model is 7258 Buy Sell, Sales Organization must be exactly four digits and start with 1. If Business Model is 7258 Consignment, Sales Organization must equal 1100. If Business Model is 5252 3PL, Sales Organization must be exactly four digits and start with 2. If Business Model is 5252 MDP, Sales Organization must be exactly four digits and start with 4. Reject any other Sales Organization for these Z001 combinations.

This does not invent mappings for Z001 Pick Pack Ship, Z002 or Z003 because their Sales Organization mappings were not provided.

## Rule 4 — Region / Province required for regional shipping models

**Field to validate:** `Region / Province`

**Paste into AI Rule Assistant:**

> When Customer Type is Z001 and Business Model is either 5252 3PL or 5252 MDP, Region / Province must be provided and must not be blank. For all other Customer Type and Business Model combinations, this rule is not applicable.

## Rule 5 — Shipping Condition for Z001 scenarios

**Field to validate:** `Shipping Condition`

**Paste into AI Rule Assistant:**

> Apply this rule only when Customer Type is Z001. If Business Model is 7258 Buy Sell and Sales Organization starts with 1, Shipping Condition must be Y1. If Business Model is 7258 Consignment and Sales Organization is 1100, Shipping Condition must be Y1. If Business Model is 5252 3PL and Sales Organization starts with 2, Shipping Condition must be either Y1 or Z1. If Business Model is 5252 MDP and Sales Organization starts with 4, Shipping Condition must be either ZA or ZB. Reject any other value for these combinations.

The 3PL Y1/Z1 and MDP ZA/ZB alternatives are intentionally left as sets because the Region / Province-to-condition mapping was not supplied. Replace these alternatives with exact region-specific rules once the business provides the mapping.

## Rule 6 — Linked Sold-To is mandatory for Z002

**Field to validate:** `Linked Sold-To Customer`

**Paste into AI Rule Assistant:**

> When Customer Type is Z002, Linked Sold-To Customer must be provided and must not be blank because a Z002 Ship-To account must be linked to an existing Sold-To customer. This rule is not applicable to other Customer Types.

## Rule 7 — Z003 does not maintain Shipping Condition

**Field to validate:** `Shipping Condition`

**Paste into AI Rule Assistant:**

> When Customer Type is Z003, Shipping Condition must be empty because shipping information is not maintained for payer accounts. This rule is not applicable to other Customer Types.

The form already displays Shipping Condition as not maintained for Z003 and sends it as blank; the rule makes the expectation explicit in the rule catalogue.

## Optional rule — Company Code is not maintained for Z002

This can be a separate rule if you want a clear execution trace for the Z002 exception.

**Field to validate:** `Company Code`

**Paste into AI Rule Assistant:**

> When Customer Type is Z002, Company Code must be empty because Z002 Ship-To accounts cannot maintain Company Code data. This rule is not applicable to other Customer Types.

## Live demo — add one new business field and configure a rule

Add the following field from **Field management**. It becomes the eighth visible field without changing the backend schema.

| Setting | Value |
|---|---|
| Field ID | `customer_reference` |
| Display label | Customer Reference |
| Data type | String |
| Description | Business-provided customer reference identifier |
| Default value | Leave blank |
| Allowed values | Leave blank |
| Allowed operators | `eq,neq,contains,regex,empty,not_empty,length_gt,length_gte,length_lt,length_lte` |
| Required field | Leave unchecked; the rule will make it conditionally required |

Then use the AI Rule Assistant:

**Field to validate:** `Customer Reference`

**Paste:**

> For every Customer Master Data submission, Customer Reference must be provided and must not exceed 20 characters. Reject the submission if it is blank or longer than 20 characters.

This is a good live demonstration of metadata-driven extensibility: add a field in the UI, select it in the AI Rule Assistant, generate the rule, save it, and validate the newly added field without changing React or Python code.

## Coverage and limitations

- Customer Type's four values are already constrained by the dropdown metadata.
- The Z001 Pick Pack Ship restriction is covered by Rule 1.
- The Z002 Company Code exception is handled by backend derivation and can be made visible as a separate rule above.
- The Z002 bank-account restriction cannot be demonstrated because Bank Account is not one of the seven initial fields.
- Z001 Credit Data and Financial Data requirements cannot be validated until those fields are added.
- Z002 Shipping Condition derived from linked Ship-To location needs a Ship-To location field and a confirmed derivation mapping.
- RTV / Clinical Trial 3xxx / 5xxx Sales Organization scenarios need an explicit scenario field and their full business mapping.

---

# Conditional approval routing demo

Approval routing is configured separately from validation rules in the **Approver routing** tab. It uses the same form-field catalogue, but determines who receives a submission rather than whether its values are valid.

## Example 1 — Route by Customer Type

- Policy name: `Z001 Customer Type Route`
- Match mode: `ALL`
- Condition: `Customer Type` `Equals` `Z001`
- Approver: `sarah.lee`
- Priority: `10`

## Example 2 — Route by Business Model

- Policy name: `Consignment Business Model Route`
- Match mode: `ALL`
- Condition: `Business Model` `Equals` `7258 Consignment`
- Approver: `michael.chen`
- Priority: `20`

## Example 3 — Route by multiple fields

- Policy name: `Ontario 5252 Escalation`
- Match mode: `ALL`
- Conditions:
  - `Region / Province` `Equals` `ON`
  - `Company Code` `Equals` `5252`
- Approver: `james.wilson`
- Priority: `30`

## Example 4 — Route if either condition matches

- Policy name: `Special Account Review`
- Match mode: `ANY`
- Conditions:
  - `Customer Type` `Equals` `Z002`
  - `Business Model` `Equals` `7258 Consignment`
- Approvers: `priya.shah` and `michael.chen`
- Priority: `40`

## Evaluation behaviour

1. Enabled policies for the form type are sorted by ascending priority (lower number first).
2. Conditions within a policy are combined using ALL (AND) or ANY (OR).
3. The first matching policy wins and its assigned approvers are attached to the submission.
4. If no conditional policy matches, the form-type default approver list is used.
5. The chosen policy name, ID and condition snapshot are saved with the submission so later policy edits do not rewrite historical routing decisions.

The current demo has a fixed set of sample approver accounts. A production implementation should source approvers from enterprise identity / role management and should define whether one or all assigned approvers must approve.


## Multi-select comparison values

When the visual Rule Builder operator is **Is one of** (`in`) or **Is not one of** (`not_in`), select all applicable choices using the checkbox list. The generated rule stores these selections as a JSON array. For fields without a configured allowed-values list, enter comma-separated values.

Example: `Business Model` **Is one of** `[5252 3PL, 5252 MDP, 7258 Buy Sell, 7258 Consignment]`.
