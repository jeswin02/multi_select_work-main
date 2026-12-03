import { useState } from 'react';
import AddIcon from '@mui/icons-material/Add';
import SettingsIcon from '@mui/icons-material/Settings';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { EmptyState } from '../../components/EmptyState';
import { StatusChip } from '../../components/StatusChip';
import { FIELD_IDS } from '../../constants/ruleflow';
import type { FieldMetadata } from '../../types/ruleflow';

interface ConfiguredFieldsPanelProps {
  fields: Record<string, FieldMetadata>;
  selectedFieldId: string;
  activeCount: number;
  isLoading: boolean;
  isError: boolean;
  onAddNew: () => void;
  onEdit: (fieldId: string) => void;
  onRequestDeactivate: (fieldId: string) => void;
}

export function ConfiguredFieldsPanel({
  fields,
  selectedFieldId,
  activeCount,
  isLoading,
  isError,
  onAddNew,
  onEdit,
  onRequestDeactivate,
}: ConfiguredFieldsPanelProps) {
  const [templateFilter, setTemplateFilter] = useState<'ALL' | 'FM' | 'MDM'>('ALL');
  const entries = Object.entries(fields).filter(([, field]) => {
    if (templateFilter === 'ALL') return true;
    return (field.template_codes ?? []).includes(templateFilter);
  });

  return (
    <Paper sx={{ p: 2.25, borderRadius: '13px' }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
        <Box>
          <Typography variant="h3" sx={{ fontSize: 15 }}>
            Configured fields
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {entries.length} of {activeCount} active {activeCount === 1 ? 'field' : 'fields'}
          </Typography>
        </Box>
        <Button size="small" variant="outlined" startIcon={<AddIcon />} onClick={onAddNew}>
          Add new field
        </Button>
      </Box>

      <Stack direction="row" spacing={0.75} sx={{ mb: 1.75 }} flexWrap="wrap" useFlexGap>
        {(['ALL', 'FM', 'MDM'] as const).map((code) => (
          <Chip
            key={code}
            size="small"
            label={code === 'ALL' ? 'All templates' : `${code} mapped`}
            color={templateFilter === code ? 'primary' : 'default'}
            variant={templateFilter === code ? 'filled' : 'outlined'}
            onClick={() => setTemplateFilter(code)}
            sx={{ fontWeight: 700, fontSize: 11 }}
          />
        ))}
      </Stack>

      {isError && (
        <Alert severity="error" sx={{ mb: 1.5 }}>
          Could not load fields from the backend.
        </Alert>
      )}

      {isLoading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
          <CircularProgress size={26} />
        </Box>
      ) : entries.length === 0 ? (
        <EmptyState
          icon={<SettingsIcon sx={{ fontSize: 34 }} />}
          title="No matching fields"
          description="Add a field on the right or map fields to FM/MDM in Excel templates."
        />
      ) : (
        <Stack spacing={1.25}>
          {entries.map(([id, field]) => {
            const isSelected = selectedFieldId === id;
            const isBaseField = FIELD_IDS.includes(id);
            const tplCodes = field.template_codes ?? [];

            return (
              <Paper
                key={id}
                variant="outlined"
                sx={{
                  p: 1.5,
                  borderColor: isSelected ? 'primary.main' : 'divider',
                  bgcolor: isSelected ? '#f6f8ff' : 'background.paper',
                }}
              >
                <Box
                  sx={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 1,
                  }}
                >
                  <Typography fontWeight={700} variant="subtitle2">
                    {field.label}
                  </Typography>
                  <Stack direction="row" spacing={0.5} alignItems="center">
                    {tplCodes.map((code) => (
                      <Chip
                        key={code}
                        size="small"
                        label={code}
                        sx={{
                          height: 20,
                          fontSize: 10,
                          fontWeight: 700,
                          bgcolor: code === 'FM' ? '#e6f4f8' : '#eef2ff',
                          color: code === 'FM' ? '#136f8a' : '#3b5bdb',
                        }}
                      />
                    ))}
                    <StatusChip value="Active" />
                  </Stack>
                </Box>

                <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.25 }}>
                  {id} · {field.type} · {field.is_required ? 'Required' : 'Optional'}
                </Typography>

                {field.description && (
                  <Typography variant="body2" color="text.secondary" sx={{ fontSize: 12, my: 0.75 }}>
                    {field.description}
                  </Typography>
                )}

                <Typography variant="caption" color="text.secondary" display="block">
                  Default:{' '}
                  {field.default_value !== null &&
                  field.default_value !== undefined &&
                  field.default_value !== ''
                    ? String(field.default_value)
                    : '—'}
                </Typography>
                <Typography variant="caption" color="text.secondary" display="block">
                  Allowed: {field.allowed_values.length > 0 ? field.allowed_values.join(', ') : 'Any'}
                </Typography>

                <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                  <Button size="small" variant="outlined" onClick={() => onEdit(id)}>
                    Edit metadata
                  </Button>
                  {!isBaseField && (
                    <Button
                      size="small"
                      color="error"
                      onClick={() => onRequestDeactivate(id)}
                    >
                      Deactivate
                    </Button>
                  )}
                </Stack>
              </Paper>
            );
          })}
        </Stack>
      )}
    </Paper>
  );
}
