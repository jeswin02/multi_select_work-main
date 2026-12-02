from typing import Any

FORM_TYPES: list[str] = ["Customer Master Data"]

FIELD_OPERATORS: list[str] = [
    "eq",
    "neq",
    "gt",
    "gte",
    "lt",
    "lte",
    "in",
    "not_in",
    "contains",
    "regex",
    "empty",
    "not_empty",
    "length_gt",
    "length_gte",
    "length_lt",
    "length_lte",
]

ALLOWED_OPS: set[str] = set(FIELD_OPERATORS)

RESERVED_FIELD_IDS: set[str] = {"id", "all", "any", "not", "op", "value"}

REQUIRED_BASE_FIELD_IDS: set[str] = {
    "customer_type",
    "business_model",
    "sales_organization",
}

BASE_FIELDS: dict[str, dict[str, Any]] = {
    "customer_type": {
        "label": "Customer Type",
        "type": "string",
        "description": "Customer master-data account type",
        "default_value": "Z001",
        "allowed_values": ["Z001", "Z001 Pick Pack Ship", "Z002", "Z003"],
        "allowed_operators": ["eq", "neq", "in", "not_in", "empty", "not_empty"],
    },
    "business_model": {
        "label": "Business Model",
        "type": "string",
        "description": (
            "Business model selected from configured master values; "
            "cross-field rules validate combinations"
        ),
        "default_value": "5252 3PL",
        "allowed_values": [
            "5252 3PL",
            "5252 MDP",
            "7258 Buy Sell",
            "7258 Consignment",
        ],
        "allowed_operators": ["eq", "neq", "in", "not_in", "empty", "not_empty"],
    },
    "company_code": {
        "label": "Company Code",
        "type": "string",
        "description": (
            "Company code selected from configured master values; "
            "cross-field rules validate combinations"
        ),
        "default_value": "5252",
        "allowed_values": ["5252", "7258"],
        "allowed_operators": ["eq", "neq", "in", "not_in", "empty", "not_empty"],
    },
    "sales_organization": {
        "label": "Sales Organization",
        "type": "string",
        "description": (
            "Four-character SAP sales organization; "
            "validated against Customer Type and Business Model"
        ),
        "default_value": "",
        "allowed_values": [],
        "allowed_operators": ["eq", "neq", "in", "not_in", "regex", "empty", "not_empty"],
    },
    "region_province": {
        "label": "Region / Province",
        "type": "string",
        "description": (
            "Customer region or province; "
            "detailed shipping-condition mapping requires business confirmation"
        ),
        "default_value": "",
        "allowed_values": [],
        "allowed_operators": ["eq", "neq", "in", "not_in", "contains", "empty", "not_empty"],
    },
    "shipping_condition": {
        "label": "Shipping Condition",
        "type": "string",
        "description": (
            "Shipping condition selected from configured master values; "
            "cross-field rules validate combinations"
        ),
        "default_value": "",
        "allowed_values": ["Y1", "Z1", "ZA", "ZB", "N/A"],
        "allowed_operators": ["eq", "neq", "in", "not_in", "empty", "not_empty"],
    },
    "linked_sold_to": {
        "label": "Linked Sold-To Customer",
        "type": "string",
        "description": "Existing Sold-To customer reference required for Z002 Ship-To accounts",
        "default_value": "",
        "allowed_values": [],
        "allowed_operators": [
            "eq",
            "neq",
            "contains",
            "regex",
            "empty",
            "not_empty",
            "length_gt",
            "length_gte",
            "length_lt",
            "length_lte",
        ],
    },
}

DEFAULT_APPROVERS: dict[str, list[str]] = {
    "Customer Master Data": ["sarah.lee", "michael.chen"],
}

VALID_APPROVERS: set[str] = {"sarah.lee", "michael.chen", "james.wilson", "priya.shah"}

DEMO_USERS: list[dict[str, str]] = [
    {"username": "business.user", "role": "business"},
    {"username": "sarah.lee", "role": "approver"},
    {"username": "michael.chen", "role": "approver"},
    {"username": "james.wilson", "role": "approver"},
    {"username": "priya.shah", "role": "approver"},
]
