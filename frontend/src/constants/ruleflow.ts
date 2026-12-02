import type { RuleOperator, SubmissionPayload } from '../types/ruleflow';

export const FORM_TYPES: readonly string[] = ['Customer Master Data'];

export const FIELD_IDS: readonly string[] = [
  'customer_type',
  'business_model',
  'company_code',
  'sales_organization',
  'region_province',
  'shipping_condition',
  'linked_sold_to',
];

export const INITIAL_FORM: SubmissionPayload = {
  form_type: 'Customer Master Data',
  customer_type: 'Z001',
  business_model: '5252 3PL',
  company_code: '5252',
  sales_organization: '',
  region_province: '',
  shipping_condition: '',
  linked_sold_to: '',
};

export const USERS: readonly string[] = [
  'business.user',
  'sarah.lee',
  'michael.chen',
  'james.wilson',
  'priya.shah',
];

export const APPROVER_USERS: readonly string[] = USERS.filter((u) => u !== 'business.user');

export const OP_LABELS: Record<RuleOperator, string> = {
  eq: 'Equals',
  neq: 'Does not equal',
  gt: 'Greater than',
  gte: 'Greater than or equal',
  lt: 'Less than',
  lte: 'Less than or equal',
  in: 'Is one of',
  not_in: 'Is not one of',
  empty: 'Is empty',
  not_empty: 'Is not empty',
  contains: 'Contains',
  regex: 'Matches regular expression',
  length_gt: 'Character count greater than',
  length_gte: 'Character count at least',
  length_lt: 'Character count less than',
  length_lte: 'Character count at most',
};

export const BASE_FIELD_LABELS: Record<string, string> = {
  customer_type: 'Customer Type',
  business_model: 'Business Model',
  company_code: 'Company Code',
  sales_organization: 'Sales Organization',
  region_province: 'Region / Province',
  shipping_condition: 'Shipping Condition',
  linked_sold_to: 'Linked Sold-To Customer',
};

export const BASE_FIELD_OPTIONS: Array<[string, string]> = FIELD_IDS.map((id) => [
  id,
  BASE_FIELD_LABELS[id] ?? id,
]);
