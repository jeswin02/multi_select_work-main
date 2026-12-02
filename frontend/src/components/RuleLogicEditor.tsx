import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import FormControl from '@mui/material/FormControl';
import IconButton from '@mui/material/IconButton';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Select from '@mui/material/Select';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { OP_LABELS } from '../constants/ruleflow';
import type {
  AllGroup,
  AnyGroup,
  ConditionLeaf,
  FieldMetadata,
  LogicNode,
  NotGroup,
  RuleOperator,
} from '../types/ruleflow';
import { ensureLogicGroup, makeLeaf, type PathSegment, updateAtPath } from '../utils/logicUtils';
import { MultiValuePicker } from './MultiValuePicker';

interface LogicNodeEditorProps {
  node: LogicNode;
  path: PathSegment[];
  setRoot: (updater: (current: LogicNode) => LogicNode) => void;
  fields: Record<string, FieldMetadata>;
  preferredField?: string;
  depth?: number;
}

function isAllGroup(node: LogicNode): node is AllGroup {
  return 'all' in node && Array.isArray(node.all);
}

function isAnyGroup(node: LogicNode): node is AnyGroup {
  return 'any' in node && Array.isArray(node.any);
}

function isNotGroup(node: LogicNode): node is NotGroup {
  return 'not' in node && Boolean(node.not);
}

function LogicNodeEditor({
  node,
  path,
  setRoot,
  fields,
  preferredField = '',
  depth = 0,
}: LogicNodeEditorProps) {
  const fieldEntries = Object.entries(fields);
  const update = (fn: (current: LogicNode) => LogicNode) =>
    setRoot((current) => updateAtPath(current, path, (n) => fn(n as LogicNode)));

  const remove = () => {
    if (path.length < 2) return;
    const parentPath = path.slice(0, -2);
    const group = String(path[path.length - 2]);
    const index = Number(path[path.length - 1]);
    setRoot((current) =>
      updateAtPath(current, parentPath, (parent) => {
        const record = parent as Record<string, LogicNode[]>;
        const items = record[group] ?? [];
        return {
          ...record,
          [group]: items.filter((_, i) => i !== index),
        };
      }),
    );
  };

  if (isAllGroup(node) || isAnyGroup(node)) {
    const groupKey: 'all' | 'any' = isAllGroup(node) ? 'all' : 'any';
    const children = isAllGroup(node) ? node.all : node.any;
    const appendChild = (child: LogicNode) =>
      update((current) => {
        const record = current as unknown as Record<string, LogicNode[]>;
        return {
          [groupKey]: [...(record[groupKey] ?? []), child],
        } as unknown as LogicNode;
      });

    return (
      <Paper
        sx={{
          p: 1.5,
          borderRadius: '11px',
          display: 'flex',
          flexDirection: 'column',
          gap: 1.25,
          bgcolor: '#fff',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap' }}>
          <Typography variant="caption" sx={{ fontWeight: 700, color: '#172033', mr: 'auto' }}>
            {depth === 0 ? 'Rule conditions' : 'Nested condition group'}
          </Typography>
          <FormControl size="small" sx={{ minWidth: 200 }}>
            <Select
              aria-label="Condition matching mode"
              value={groupKey}
              onChange={(e) => {
                const nextKey = e.target.value as 'all' | 'any';
                update((current) => {
                  const record = current as unknown as Record<string, LogicNode[]>;
                  return { [nextKey]: record[groupKey] ?? [] } as unknown as LogicNode;
                });
              }}
            >
              <MenuItem value="all">ALL conditions (AND)</MenuItem>
              <MenuItem value="any">ANY condition (OR)</MenuItem>
            </Select>
          </FormControl>
          {depth > 0 && typeof path[path.length - 1] === 'number' && (
            <Tooltip title="Remove group">
              <IconButton size="small" color="error" onClick={remove}>
                <DeleteOutlineIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </Box>

        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            gap: 1.1,
            pl: 1.5,
            borderLeft: '2px solid #d9e3f0',
            ml: 0.5,
          }}
        >
          {children.map((child, index) => (
            <LogicNodeEditor
              key={`${path.join('-')}-${index}`}
              node={child}
              path={[...path, groupKey, index]}
              setRoot={setRoot}
              fields={fields}
              preferredField={preferredField}
              depth={depth + 1}
            />
          ))}
        </Box>

        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          <Button
            size="small"
            variant="outlined"
            startIcon={<AddIcon />}
            onClick={() => appendChild(makeLeaf(fields, preferredField))}
          >
            Add condition
          </Button>
          <Button
            size="small"
            variant="outlined"
            startIcon={<AddIcon />}
            onClick={() => appendChild({ all: [makeLeaf(fields, preferredField)] })}
          >
            Add AND group
          </Button>
          <Button
            size="small"
            variant="outlined"
            startIcon={<AddIcon />}
            onClick={() => appendChild({ any: [makeLeaf(fields, preferredField)] })}
          >
            Add OR group
          </Button>
        </Box>
      </Paper>
    );
  }

  if (isNotGroup(node)) {
    return (
      <Paper
        sx={{
          p: 1.5,
          borderRadius: '11px',
          display: 'flex',
          flexDirection: 'column',
          gap: 1.25,
          bgcolor: '#fff',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
          <Typography variant="caption" sx={{ fontWeight: 700, color: '#172033', mr: 'auto' }}>
            NOT — invert nested condition
          </Typography>
          <Tooltip title="Remove NOT group">
            <IconButton size="small" color="error" onClick={remove}>
              <DeleteOutlineIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
        <LogicNodeEditor
          node={node.not}
          path={[...path, 'not']}
          setRoot={setRoot}
          fields={fields}
          preferredField={preferredField}
          depth={depth + 1}
        />
      </Paper>
    );
  }

  const leaf = node as ConditionLeaf;
  const fieldId = leaf.field || '';
  const fieldMeta = fields[fieldId];
  const ops: RuleOperator[] = fieldMeta?.allowed_operators ?? ['eq', 'neq'];
  const noValue = leaf.op === 'empty' || leaf.op === 'not_empty';
  const multiValue = leaf.op === 'in' || leaf.op === 'not_in';
  const allowed = fieldMeta?.allowed_values ?? [];

  const updateLeaf = (patch: Partial<ConditionLeaf>) =>
    update((current) => ({ ...(current as ConditionLeaf), ...patch }));

  const changeField = (next: string) => {
    const nextMeta = fields[next];
    const nextOp: RuleOperator = nextMeta?.allowed_operators?.[0] ?? 'eq';
    if (nextOp === 'empty' || nextOp === 'not_empty') {
      updateLeaf({ field: next, op: nextOp, value: undefined });
    } else {
      updateLeaf({ field: next, op: nextOp, value: '' });
    }
  };

  const changeOp = (next: RuleOperator) => {
    if (next === 'empty' || next === 'not_empty') {
      updateLeaf({ op: next, value: undefined });
      return;
    }
    if (next === 'in' || next === 'not_in') {
      const nextValues = Array.isArray(leaf.value)
        ? leaf.value
        : leaf.value !== undefined && leaf.value !== ''
          ? [leaf.value]
          : [];
      updateLeaf({ op: next, value: nextValues });
      return;
    }
    const single = Array.isArray(leaf.value) ? (leaf.value[0] ?? '') : (leaf.value ?? '');
    updateLeaf({ op: next, value: single });
  };

  return (
    <Paper sx={{ p: 1.5, borderRadius: '11px', bgcolor: '#fff' }}>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: '1fr',
            md: 'minmax(150px, 0.9fr) minmax(155px, 0.9fr) minmax(260px, 1.7fr) 36px',
          },
          gap: 1.25,
          alignItems: 'center',
        }}
      >
        <FormControl size="small" fullWidth>
          <InputLabel>Field</InputLabel>
          <Select label="Field" value={fieldId} onChange={(e) => changeField(e.target.value)}>
            {fieldEntries.map(([id, f]) => (
              <MenuItem key={id} value={id}>
                {f.label || id}
              </MenuItem>
            ))}
          </Select>
        </FormControl>

        <FormControl size="small" fullWidth>
          <InputLabel>Operator</InputLabel>
          <Select
            label="Operator"
            value={leaf.op || ''}
            onChange={(e) => changeOp(e.target.value as RuleOperator)}
          >
            {ops.map((op) => (
              <MenuItem key={op} value={op}>
                {OP_LABELS[op] || op}
              </MenuItem>
            ))}
          </Select>
        </FormControl>

        <Box sx={{ minWidth: 0 }}>
          {noValue ? (
            <TextField
              size="small"
              fullWidth
              disabled
              label="Comparison value"
              value="Not required for this operator"
            />
          ) : multiValue ? (
            <Box>
              <Typography variant="caption" sx={{ display: 'block', mb: 0.5, color: '#526076', fontWeight: 600 }}>
                Comparison values (select all that apply)
              </Typography>
              <MultiValuePicker
                values={leaf.value}
                options={allowed}
                onChange={(value) => updateLeaf({ value })}
              />
            </Box>
          ) : allowed.length > 0 ? (
            <FormControl size="small" fullWidth>
              <InputLabel>Comparison value</InputLabel>
              <Select
                label="Comparison value"
                value={leaf.value !== undefined && leaf.value !== null ? String(leaf.value) : ''}
                onChange={(e) => updateLeaf({ value: e.target.value })}
              >
                <MenuItem value="">Select a value</MenuItem>
                {allowed.map((v, i) => (
                  <MenuItem key={i} value={String(v)}>
                    {String(v)}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          ) : (
            <TextField
              size="small"
              fullWidth
              label="Comparison value"
              type={
                fieldMeta?.type === 'number' || fieldMeta?.type === 'integer'
                  ? 'number'
                  : fieldMeta?.type === 'date'
                    ? 'date'
                    : 'text'
              }
              InputLabelProps={fieldMeta?.type === 'date' ? { shrink: true } : undefined}
              value={leaf.value !== undefined && leaf.value !== null ? String(leaf.value) : ''}
              onChange={(e) => {
                const raw = e.target.value;
                const isNumeric = fieldMeta?.type === 'number' || fieldMeta?.type === 'integer';
                updateLeaf({ value: isNumeric && raw !== '' ? Number(raw) : raw });
              }}
              placeholder={leaf.op === 'regex' ? 'Enter regular expression' : 'Enter comparison value'}
            />
          )}
        </Box>

        {typeof path[path.length - 1] === 'number' && (
          <Tooltip title="Remove condition">
            <IconButton size="small" color="error" onClick={remove}>
              <DeleteOutlineIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
      </Box>
    </Paper>
  );
}

interface RuleLogicEditorProps {
  value: LogicNode | null | undefined;
  onChange: (next: LogicNode) => void;
  fields: Record<string, FieldMetadata>;
  preferredField?: string;
}

export function RuleLogicEditor({
  value,
  onChange,
  fields,
  preferredField = '',
}: RuleLogicEditorProps) {
  const logic = ensureLogicGroup(value);
  const commit = (updater: (current: LogicNode) => LogicNode) => onChange(updater(logic));

  return (
    <Box
      sx={{
        border: '1px solid #dce3ec',
        borderRadius: '14px',
        p: 2,
        bgcolor: '#f8fafc',
        display: 'flex',
        flexDirection: 'column',
        gap: 1.5,
        my: 1.25,
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5 }}>
        <Stack spacing={0.25}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
            Visual rule conditions
          </Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            Edit the conditions generated by AI just like a manual rule. Changes are reflected in the saved rule.
          </Typography>
        </Stack>
        <Chip
          size="small"
          label="Editable"
          sx={{ bgcolor: '#f2efff', color: '#6b58c8', fontWeight: 700 }}
        />
      </Box>

      <LogicNodeEditor
        node={logic}
        path={[]}
        setRoot={commit}
        fields={fields}
        preferredField={preferredField}
      />

      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
        <Button
          size="small"
          variant="outlined"
          startIcon={<AddIcon />}
          onClick={() =>
            commit((current) => {
              if (isAnyGroup(current)) {
                return { any: [...current.any, makeLeaf(fields, preferredField)] };
              }
              if (isAllGroup(current)) {
                return { all: [...current.all, makeLeaf(fields, preferredField)] };
              }
              return { all: [makeLeaf(fields, preferredField)] };
            })
          }
        >
          Add condition
        </Button>
        <Button
          size="small"
          variant="outlined"
          startIcon={<AddIcon />}
          onClick={() =>
            commit((current) => {
              const orNode: AnyGroup = { any: [makeLeaf(fields, preferredField)] };
              if (isAnyGroup(current)) {
                return { any: [...current.any, orNode] };
              }
              if (isAllGroup(current)) {
                return { all: [...current.all, orNode] };
              }
              return { all: [orNode] };
            })
          }
        >
          Add OR group
        </Button>
        <Button
          size="small"
          variant="outlined"
          startIcon={<AddIcon />}
          onClick={() =>
            commit((current) => ({
              not: isAllGroup(current) || isAnyGroup(current) ? current : { all: [] },
            }))
          }
        >
          Wrap in NOT
        </Button>
      </Box>
    </Box>
  );
}
