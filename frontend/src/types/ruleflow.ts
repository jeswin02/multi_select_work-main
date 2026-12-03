export type FieldDataType = 'string' | 'number' | 'integer' | 'boolean' | 'date';

export type RuleOperator =
  | 'eq'
  | 'neq'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'in'
  | 'not_in'
  | 'contains'
  | 'regex'
  | 'empty'
  | 'not_empty'
  | 'length_gt'
  | 'length_gte'
  | 'length_lt'
  | 'length_lte';

export type FieldValue = string | number | boolean | null;

export interface FieldMetadata {
  label: string;
  type: FieldDataType;
  description: string;
  default_value: FieldValue;
  allowed_values: Array<string | number>;
  allowed_operators: RuleOperator[];
  is_required: boolean;
  template_codes?: string[];
}

export interface FieldMetadataListItem extends FieldMetadata {
  field_id: string;
}

export interface FieldMetadataInput {
  field_id: string;
  label: string;
  data_type: FieldDataType;
  description: string;
  default_value: FieldValue;
  allowed_values: Array<string | number>;
  allowed_operators: string[];
  is_required: boolean;
  is_active: boolean;
}

export interface DemoUser {
  username: string;
  role: string;
}

export interface MetaResponse {
  fields: Record<string, FieldMetadata>;
  form_types: string[];
  field_operators: RuleOperator[];
  demo_users: DemoUser[];
}

export interface ConditionLeaf {
  field: string;
  op: RuleOperator;
  value?: string | number | Array<string | number>;
}

export interface AllGroup {
  all: LogicNode[];
}

export interface AnyGroup {
  any: LogicNode[];
}

export interface NotGroup {
  not: LogicNode;
}

export type LogicNode = AllGroup | AnyGroup | NotGroup | ConditionLeaf;

export interface RuleLogicEnvelope {
  applicability: LogicNode | null;
  expectation: LogicNode;
}

export type RuleAction = 'REJECT' | 'REVIEW';
export type RuleSeverity = 'error' | 'warning';

export interface Rule {
  id: string;
  target_field: string;
  name: string;
  description: string;
  form_types: string[];
  template_codes?: string[];
  severity: RuleSeverity | string;
  enabled: boolean;
  logic: RuleLogicEnvelope;
  message: string;
  action: RuleAction | string;
  priority: number;
  version: number;
  updated_at: string;
}

export interface RuleInput {
  id: string | null;
  target_field?: string | null;
  name: string;
  description: string;
  form_types: string[];
  template_codes?: string[];
  severity: string;
  enabled: boolean;
  logic: RuleLogicEnvelope;
  message: string;
  action: string;
  priority: number;
}

export interface ValidationIssue {
  rule_id: string;
  rule_name: string;
  message: string;
  severity: string;
  action: string;
  status: string;
}

export interface RuleExecutionTrace {
  rule_id: string;
  rule_name: string;
  version: number;
  status: 'PASS' | 'FAIL' | 'NOT_APPLICABLE' | string;
  applicable: boolean;
  passed: boolean;
  expectation_met: boolean | null;
  action: string;
}

export interface ValidationResult {
  valid: boolean;
  requires_review: boolean;
  errors: ValidationIssue[];
  reviews: ValidationIssue[];
  executed_rules: RuleExecutionTrace[];
}

export type SubmissionPayload = {
  form_type: string;
  customer_type: string;
  business_model: string;
  company_code: string;
  sales_organization: string;
  region_province: string;
  shipping_condition: string;
  linked_sold_to: string;
} & Record<string, string | number | boolean | null>;

export interface ApprovalRoutingInfo {
  policy_id: string | null;
  policy_name: string | null;
  match_mode?: string | null;
  conditions: ApprovalCondition[];
  fallback?: boolean | null;
}

export interface Submission {
  id: string;
  payload: SubmissionPayload;
  validation: ValidationResult;
  status: 'Pending Approval' | 'Approved' | 'Rejected' | string;
  assigned_approver: string[];
  submitted_by: string;
  created_at: string;
  decision_by: string | null;
  decision_at: string | null;
  comments: string | null;
  approval_routing: ApprovalRoutingInfo;
}

export interface SubmissionCreateResponse {
  accepted: boolean;
  submission_id?: string;
  status?: string;
  assigned_approvers?: string[];
  approval_routing?: ApprovalRoutingInfo;
  validation: ValidationResult;
}

export interface ApprovalCondition {
  field: string;
  op: RuleOperator;
  value?: string | number | Array<string | number>;
}

export type MatchMode = 'ALL' | 'ANY';

export interface ApprovalPolicy {
  id: string;
  name: string;
  form_type: string;
  enabled: boolean;
  priority: number;
  match_mode: MatchMode;
  conditions: ApprovalCondition[];
  approvers: string[];
  updated_at: string;
}

export interface ApprovalPolicyInput {
  id?: string | null;
  name: string;
  form_type: string;
  enabled: boolean;
  priority: number;
  match_mode: MatchMode;
  conditions: ApprovalCondition[];
  approvers: string[];
}

export interface ApproverConfigInput {
  form_type: string;
  approvers: string[];
}

export interface AIDraftRequest {
  prompt: string;
  target_field?: string | null;
  form_types: string[];
  template_codes?: string[];
  existing_rule: RuleInput | null;
}

export interface AIDraftResponse {
  target_field: string;
  name: string;
  description: string;
  form_types: string[];
  template_codes?: string[];
  severity: string;
  enabled: boolean;
  logic: RuleLogicEnvelope;
  message: string;
  action: string;
  priority: number;
  ai_mode: 'openai' | 'demo' | string;
  assumptions: string;
}

export interface AIStatusResponse {
  provider: string;
  configured: boolean;
  model: string;
  connectivity_tested: boolean;
  message: string;
}

export interface AITestResponse {
  ok: boolean;
  provider: string;
  model: string;
  latency_ms: number;
  response: string;
  response_id: string | null;
}

export interface HealthResponse {
  status: string;
  openai_configured: boolean;
}

export interface SectionTableColumn {
  id: string;
  field_id: string | null;
  column_key: string;
  header_label: string;
  data_type: string;
  default_value: FieldValue;
  allowed_values: Array<string | number>;
  is_required: boolean;
  is_readonly: boolean;
  sort_order: number;
  excel_config: Record<string, unknown>;
}

export interface SectionTable {
  id: string;
  code: string;
  title: string;
  row_label: string | null;
  table_layout: string;
  min_rows: number;
  max_rows: number | null;
  allow_add_rows: boolean;
  sort_order: number;
  layout_config: Record<string, unknown>;
  columns: SectionTableColumn[];
}

export interface SectionField {
  id: string;
  field_id: string;
  label: string;
  label_override: string | null;
  placeholder: string | null;
  data_type: string;
  default_value: FieldValue;
  default_value_override: FieldValue;
  allowed_values: Array<string | number>;
  is_required: boolean;
  is_required_override: boolean | null;
  is_readonly: boolean;
  is_repeatable: boolean;
  max_occurrences: number | null;
  sort_order: number;
  excel_config: Record<string, unknown>;
}

export interface SectionMaster {
  id: string;
  parent_section_id: string | null;
  code: string;
  title: string;
  description: string;
  sheet_name: string | null;
  section_type: string;
  layout_mode: string;
  sort_order: number;
  is_repeatable: boolean;
  style_config: Record<string, unknown>;
  fields: SectionField[];
  tables: SectionTable[];
  subsections: SectionMaster[];
}

export interface ExcelTemplate {
  id: string;
  code: string;
  name: string;
  description: string;
  form_type: string;
  workbook_config: Record<string, unknown>;
  is_active: boolean;
  version: number;
  updated_at: string;
  sections: SectionMaster[];
}

export interface ExcelTemplateInput {
  id?: string | null;
  code: string;
  name: string;
  description?: string;
  form_type?: string;
  workbook_config?: Record<string, unknown>;
}

export interface SectionMasterInput {
  id?: string | null;
  parent_section_id?: string | null;
  code: string;
  title: string;
  description?: string;
  sheet_name?: string | null;
  section_type: string;
  layout_mode: string;
  sort_order: number;
  is_repeatable?: boolean;
  style_config?: Record<string, unknown>;
}

export interface SectionFieldInput {
  id?: string | null;
  field_id: string;
  label_override?: string | null;
  placeholder?: string | null;
  default_value_override?: FieldValue;
  is_required_override?: boolean | null;
  is_readonly?: boolean;
  is_repeatable?: boolean;
  max_occurrences?: number | null;
  sort_order: number;
  excel_config?: Record<string, unknown>;
  create_field_if_missing?: boolean;
  data_type?: FieldDataType;
  allowed_values?: Array<string | number>;
}

export interface SectionTableInput {
  id?: string | null;
  code: string;
  title: string;
  row_label?: string | null;
  table_layout: string;
  min_rows: number;
  max_rows?: number | null;
  allow_add_rows: boolean;
  sort_order: number;
  layout_config?: Record<string, unknown>;
}

export interface SectionTableColumnInput {
  id?: string | null;
  field_id?: string | null;
  column_key: string;
  header_label: string;
  data_type?: string;
  default_value?: FieldValue;
  allowed_values?: Array<string | number>;
  is_required: boolean;
  is_readonly?: boolean;
  sort_order: number;
  excel_config?: Record<string, unknown>;
}

export interface GenerateTemplateInput {
  context?: Record<string, FieldValue>;
  rule_ids?: string[] | null;
  apply_rules?: boolean;
}

export interface MatchedRuleSummary {
  rule_id: string;
  rule_name: string;
  priority: number;
  applied_values: Record<string, FieldValue>;
}

export interface RuleResolutionPreview {
  template_code: string;
  matched_rules: MatchedRuleSummary[];
  resolved_values: Record<string, FieldValue>;
}
