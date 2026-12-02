import type { ConditionLeaf, FieldMetadata, LogicNode, RuleOperator } from '../types/ruleflow';

export type PathSegment = string | number;

export function updateAtPath<T>(
  root: T,
  path: PathSegment[],
  updater: (node: unknown) => unknown,
): T {
  if (path.length === 0) {
    return updater(root) as T;
  }
  const [head, ...tail] = path;
  if (head === undefined) {
    return root;
  }
  if (Array.isArray(root)) {
    const idx = Number(head);
    const copy = [...root];
    copy[idx] = updateAtPath(root[idx], tail, updater);
    return copy as unknown as T;
  }
  const obj = (root ?? {}) as Record<string, unknown>;
  return {
    ...obj,
    [String(head)]: updateAtPath(obj[String(head)], tail, updater),
  } as T;
}

export function makeLeaf(
  fields: Record<string, FieldMetadata> | undefined,
  preferredField = '',
): ConditionLeaf {
  const keys = Object.keys(fields ?? {});
  const first = (preferredField && fields?.[preferredField] ? preferredField : keys[0]) ?? '';
  const ops: RuleOperator[] = fields?.[first]?.allowed_operators ?? ['eq'];
  const op: RuleOperator = ops[0] ?? 'eq';
  if (op === 'empty' || op === 'not_empty') {
    return { field: first, op };
  }
  return { field: first, op, value: '' };
}

export function referencesField(node: unknown, id: string): boolean {
  if (!node || typeof node !== 'object') {
    return false;
  }
  const record = node as Record<string, unknown>;
  if (record.field === id) {
    return true;
  }
  return Object.values(record).some((val) =>
    Array.isArray(val)
      ? val.some((item) => referencesField(item, id))
      : Boolean(val && typeof val === 'object' && referencesField(val, id)),
  );
}

export function extractErrorMessage(err: unknown): string {
  if (err instanceof Error) {
    return err.message;
  }
  if (err && typeof err === 'object') {
    const rtkErr = err as {
      data?: { detail?: unknown; message?: string };
      error?: string;
      message?: string;
    };
    if (typeof rtkErr.data?.detail === 'string') {
      return rtkErr.data.detail;
    }
    if (Array.isArray(rtkErr.data?.detail)) {
      return rtkErr.data.detail
        .map((item) =>
          typeof item === 'object' && item && 'msg' in item
            ? String((item as { msg: unknown }).msg)
            : JSON.stringify(item),
        )
        .join('; ');
    }
    if (typeof rtkErr.data?.message === 'string') {
      return rtkErr.data.message;
    }
    if (typeof rtkErr.error === 'string') {
      return rtkErr.error;
    }
    if (typeof rtkErr.message === 'string') {
      return rtkErr.message;
    }
  }
  return 'Request failed';
}

export function ensureLogicGroup(value: LogicNode | null | undefined): LogicNode {
  if (value && typeof value === 'object') {
    if ('all' in value && Array.isArray(value.all)) {
      return value;
    }
    if ('any' in value && Array.isArray(value.any)) {
      return value;
    }
    if ('not' in value) {
      return value;
    }
    return { all: [value] };
  }
  return { all: [] };
}
