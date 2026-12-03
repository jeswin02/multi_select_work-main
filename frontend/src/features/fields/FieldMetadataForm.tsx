import type { FormEvent } from 'react';
import SaveIcon from '@mui/icons-material/Save';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import FormControl from '@mui/material/FormControl';
import FormControlLabel from '@mui/material/FormControlLabel';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Select from '@mui/material/Select';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import type { FieldDataType } from '../../types/ruleflow';

export interface FieldDraft {
  field_id: string;
  label: string;
  data_type: FieldDataType;
  description: string;
  default_value: string;
  allowed_values: string;
  allowed_operators: string;
  is_required: boolean;
  is_active: boolean;
}

export const defaultOperatorsForType = (dataType: FieldDataType): string => {
  if (dataType === 'string') {
    return 'eq,neq,contains,regex,empty,not_empty,length_gt,length_gte,length_lt,length_lte';
  }
  if (dataType === 'number' || dataType === 'integer') {
    return 'eq,neq,gt,gte,lt,lte,empty,not_empty';
  }
  return 'eq,neq,empty,not_empty';
};

export const blankFieldDraft = (): FieldDraft => ({
  field_id: '',
  label: '',
  data_type: 'string',
  description: '',
  default_value: '',
  allowed_values: '',
  allowed_operators: 'eq,neq,empty,not_empty',
  is_required: false,
  is_active: true,
});

interface FieldMetadataFormProps {
  draft: FieldDraft;
  isExisting: boolean;
  isSaving: boolean;
  supportedOperators: readonly string[];
  onDraftChange: (updater: (current: FieldDraft) => FieldDraft) => void;
  onClear: () => void;
  onSubmit: (event: FormEvent) => void;
}

export function FieldMetadataForm({
  draft,
  isExisting,
  isSaving,
  supportedOperators,
  onDraftChange,
  onClear,
  onSubmit,
}: FieldMetadataFormProps) {
  return (
    <Paper component="form" onSubmit={onSubmit} sx={{ p: 2.5, borderRadius: '13px' }}>
      <Box sx={{ mb: 2.25 }}>
        <Typography variant="h3" sx={{ fontSize: 16 }}>
          {isExisting ? 'Edit field metadata' : 'Add a field'}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          Create a new field or update an existing field. Saved changes appear immediately on the submission form, rule builder, and routing conditions.
        </Typography>
      </Box>

      <Stack spacing={1.75}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
            gap: 1.5,
          }}
        >
          <TextField
            required
            size="small"
            label="Field ID"
            disabled={isExisting}
            value={draft.field_id}
            onChange={(e) =>
              onDraftChange((old) => ({
                ...old,
                field_id: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'),
              }))
            }
            placeholder="e.g. annual_revenue"
            helperText={
              isExisting
                ? 'Existing field IDs cannot be renamed.'
                : 'Lowercase letters, numbers, and underscores.'
            }
          />

          <TextField
            required
            size="small"
            label="Display label"
            placeholder="e.g. Annual Revenue"
            value={draft.label}
            onChange={(e) => onDraftChange((old) => ({ ...old, label: e.target.value }))}
          />

          <FormControl size="small" fullWidth>
            <InputLabel>Data type</InputLabel>
            <Select
              label="Data type"
              value={draft.data_type}
              onChange={(e) => {
                const nextType = e.target.value as FieldDataType;
                onDraftChange((old) => ({
                  ...old,
                  data_type: nextType,
                  allowed_operators: defaultOperatorsForType(nextType),
                }));
              }}
            >
              <MenuItem value="string">String</MenuItem>
              <MenuItem value="number">Number</MenuItem>
              <MenuItem value="integer">Integer</MenuItem>
              <MenuItem value="boolean">Boolean</MenuItem>
              <MenuItem value="date">Date</MenuItem>
            </Select>
          </FormControl>

          <TextField
            size="small"
            label="Default value"
            placeholder="Optional default"
            value={draft.default_value}
            onChange={(e) => onDraftChange((old) => ({ ...old, default_value: e.target.value }))}
          />
        </Box>

        <TextField
          size="small"
          label="Description / business meaning"
          placeholder="What does this field represent?"
          value={draft.description}
          onChange={(e) => onDraftChange((old) => ({ ...old, description: e.target.value }))}
        />

        <TextField
          size="small"
          label="Allowed values (comma-separated; leave blank for free entry)"
          placeholder="Low, Medium, High"
          value={draft.allowed_values}
          onChange={(e) => onDraftChange((old) => ({ ...old, allowed_values: e.target.value }))}
        />

        <TextField
          size="small"
          label="Allowed operators (comma-separated)"
          placeholder="eq,neq,gt,gte,lt,lte,in,not_in,empty,not_empty"
          value={draft.allowed_operators}
          onChange={(e) =>
            onDraftChange((old) => ({ ...old, allowed_operators: e.target.value }))
          }
          helperText={
            supportedOperators.length > 0
              ? `Supported: ${supportedOperators.join(', ')}`
              : undefined
          }
        />

        <FormControlLabel
          control={
            <Checkbox
              size="small"
              checked={draft.is_required}
              onChange={(e) =>
                onDraftChange((old) => ({ ...old, is_required: e.target.checked }))
              }
            />
          }
          label={<Typography variant="body2">Required field</Typography>}
        />

        <Stack direction="row" spacing={1.25} justifyContent="flex-end">
          <Button type="button" variant="outlined" color="inherit" onClick={onClear}>
            Clear
          </Button>
          <Button type="submit" variant="contained" disabled={isSaving} startIcon={<SaveIcon />}>
            {isSaving ? 'Saving…' : 'Save field metadata'}
          </Button>
        </Stack>
      </Stack>
    </Paper>
  );
}
