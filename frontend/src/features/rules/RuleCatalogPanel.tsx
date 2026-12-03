import AccountTreeIcon from '@mui/icons-material/AccountTree';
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
import type { FieldMetadata, Rule } from '../../types/ruleflow';

interface RuleCatalogPanelProps {
  rules: Rule[];
  fields: Record<string, FieldMetadata>;
  editingId: string | null;
  isLoading: boolean;
  isError: boolean;
  onEdit: (rule: Rule) => void;
  onRequestDisable: (ruleId: string) => void;
}

export function RuleCatalogPanel({
  rules,
  fields,
  editingId,
  isLoading,
  isError,
  onEdit,
  onRequestDisable,
}: RuleCatalogPanelProps) {
  return (
    <Paper sx={{ p: 2.25, borderRadius: '13px' }}>
      <Box sx={{ mb: 1.75 }}>
        <Typography variant="h3" sx={{ fontSize: 15 }}>
          Rule catalogue
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {rules.length} configured {rules.length === 1 ? 'rule' : 'rules'}
        </Typography>
      </Box>

      {isError && (
        <Alert severity="error" sx={{ mb: 1.5 }}>
          Could not load rules from the backend.
        </Alert>
      )}

      {isLoading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
          <CircularProgress size={26} />
        </Box>
      ) : rules.length === 0 ? (
        <EmptyState
          icon={<AccountTreeIcon sx={{ fontSize: 34 }} />}
          title="No rules configured yet"
          description="Use the AI Rule Assistant above or build a rule manually on the right."
        />
      ) : (
        <Stack spacing={1.25}>
          {rules.map((rule) => {
            const isSelected = editingId === rule.id;
            const fieldLabel = fields[rule.target_field]?.label || rule.target_field;
            return (
              <Paper
                key={rule.id}
                variant="outlined"
                onClick={() => onEdit(rule)}
                sx={{
                  p: 1.5,
                  cursor: 'pointer',
                  borderColor: isSelected ? 'primary.main' : 'divider',
                  bgcolor: isSelected ? '#f6f8ff' : 'background.paper',
                  transition: 'border-color 0.15s ease, background-color 0.15s ease',
                  '&:hover': { borderColor: 'primary.light' },
                }}
              >
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700, color: 'text.primary' }}>
                    {rule.name}
                  </Typography>
                  <StatusChip value={rule.enabled ? 'Active' : 'Disabled'} />
                </Box>

                {rule.description && (
                  <Typography variant="body2" color="text.secondary" sx={{ fontSize: 12, my: 0.75 }}>
                    {rule.description}
                  </Typography>
                )}

                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 0.5, gap: 1, flexWrap: 'wrap' }}>
                  <Typography variant="caption" color="text.secondary">
                    {rule.id} · v{rule.version}
                  </Typography>
                  <Stack direction="row" spacing={0.5} alignItems="center">
                    {(rule.template_codes ?? []).map((code) => (
                      <Chip
                        key={code}
                        size="small"
                        label={code}
                        sx={{
                          height: 18,
                          fontSize: 9.5,
                          fontWeight: 700,
                          bgcolor: code === 'FM' ? '#e6f4f8' : '#eef2ff',
                          color: code === 'FM' ? '#136f8a' : '#3b5bdb',
                        }}
                      />
                    ))}
                    <Typography variant="caption" sx={{ fontWeight: 600, color: '#4264cb' }}>
                      {fieldLabel}
                    </Typography>
                  </Stack>
                </Box>

                <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={(e) => {
                      e.stopPropagation();
                      onEdit(rule);
                    }}
                  >
                    Edit rule
                  </Button>
                  <Button
                    size="small"
                    color="error"
                    disabled={!rule.enabled}
                    onClick={(e) => {
                      e.stopPropagation();
                      onRequestDisable(rule.id);
                    }}
                  >
                    {rule.enabled ? 'Disable' : 'Disabled'}
                  </Button>
                </Stack>
              </Paper>
            );
          })}
        </Stack>
      )}
    </Paper>
  );
}
