import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import NetworkCheckIcon from '@mui/icons-material/NetworkCheck';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Select from '@mui/material/Select';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import type { AIStatusResponse, ExcelTemplate } from '../../types/ruleflow';

interface AiRuleAssistantCardProps {
  templates: ExcelTemplate[];
  selectedTemplateCodes: string[];
  prompt: string;
  aiStatus: AIStatusResponse | undefined;
  aiModeLabel: string;
  assumptions: string;
  isDrafting: boolean;
  isTesting: boolean;
  onTemplateCodesChange: (codes: string[]) => void;
  onPromptChange: (value: string) => void;
  onGenerate: () => void;
  onTestConnectivity: () => void;
}

export function AiRuleAssistantCard({
  templates,
  selectedTemplateCodes,
  prompt,
  aiStatus,
  aiModeLabel,
  assumptions,
  isDrafting,
  isTesting,
  onTemplateCodesChange,
  onPromptChange,
  onGenerate,
  onTestConnectivity,
}: AiRuleAssistantCardProps) {
  const scopeValue = selectedTemplateCodes[0] ?? 'ALL';

  return (
    <Paper sx={{ p: 2.5, mb: 2.5, borderRadius: '13px' }}>
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: { xs: 'flex-start', sm: 'center' },
          flexDirection: { xs: 'column', sm: 'row' },
          gap: 1,
          mb: 1.75,
        }}
      >
        <Box>
          <Typography
            variant="h3"
            sx={{ fontSize: 15, display: 'flex', alignItems: 'center', gap: 0.75 }}
          >
            <AutoAwesomeIcon sx={{ fontSize: 18, color: 'primary.main' }} />
            AI Business Rule Assistant
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Describe a WHEN-THEN rule in plain language using your configured Field Management fields. AI populates editable WHEN conditions and THEN expectations below.
          </Typography>
        </Box>

        <Stack direction="row" spacing={1} alignItems="center">
          <Chip
            size="small"
            label={
              aiStatus?.configured
                ? `OpenAI (${aiStatus.model})`
                : 'Offline WHEN-THEN drafter'
            }
            sx={{
              bgcolor: aiStatus?.configured ? '#ecf8f2' : '#f2efff',
              color: aiStatus?.configured ? '#25875b' : '#6b58c8',
              fontWeight: 700,
              fontSize: 11,
            }}
          />
          {aiStatus?.configured && (
            <Button
              size="small"
              variant="outlined"
              startIcon={<NetworkCheckIcon />}
              disabled={isTesting}
              onClick={onTestConnectivity}
            >
              {isTesting ? 'Testing…' : 'Test AI'}
            </Button>
          )}
        </Stack>
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: 'minmax(180px, 0.7fr) minmax(0, 2.4fr) auto' },
          gap: 1.5,
          alignItems: 'start',
        }}
      >
        <FormControl size="small" fullWidth>
          <InputLabel>Template scope</InputLabel>
          <Select
            label="Template scope"
            value={scopeValue}
            onChange={(e) => {
              const val = e.target.value;
              onTemplateCodesChange(val === 'ALL' ? [] : [val]);
            }}
          >
            <MenuItem value="ALL">All templates (FM & MDM)</MenuItem>
            {templates.map((tpl) => (
              <MenuItem key={tpl.id} value={tpl.code}>
                {tpl.code} — {tpl.name}
              </MenuItem>
            ))}
          </Select>
        </FormControl>

        <TextField
          size="small"
          fullWidth
          multiline
          minRows={2}
          label="Describe the WHEN-THEN business rule *"
          placeholder="Example: WHEN Customer Type is Z001 and GRP is A, THEN Alliance Code = PCSAB, Chain No = 323, and Return Policy = NATPOL - NATIONAL POLICY"
          value={prompt}
          onChange={(e) => onPromptChange(e.target.value)}
        />

        <Button
          variant="contained"
          disabled={isDrafting || !prompt.trim()}
          onClick={onGenerate}
          startIcon={<AutoAwesomeIcon />}
          sx={{ height: 40, whiteSpace: 'nowrap' }}
        >
          {isDrafting ? 'Generating…' : 'Generate rule'}
        </Button>
      </Box>

      {aiModeLabel && (
        <Alert
          icon={<CheckCircleOutlineIcon fontSize="small" />}
          severity="info"
          sx={{ mt: 1.5, py: 0.5 }}
        >
          <Typography variant="caption" sx={{ fontWeight: 700, display: 'block' }}>
            {aiModeLabel}
          </Typography>
          {assumptions && (
            <Typography variant="caption" color="text.secondary">
              {assumptions}
            </Typography>
          )}
        </Alert>
      )}
    </Paper>
  );
}
