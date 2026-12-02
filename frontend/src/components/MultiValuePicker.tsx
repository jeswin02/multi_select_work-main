import Box from '@mui/material/Box';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import TextField from '@mui/material/TextField';

interface MultiValuePickerProps {
  values: string | number | Array<string | number> | undefined;
  options: Array<string | number>;
  onChange: (next: Array<string | number>) => void;
}

export function MultiValuePicker({ values, options, onChange }: MultiValuePickerProps) {
  const selected: Array<string | number> = Array.isArray(values)
    ? values
    : values === undefined || values === null || values === ''
      ? []
      : [values];

  if (options && options.length > 0) {
    return (
      <Box
        role="group"
        aria-label="Select one or more comparison values"
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '4px 12px',
          width: '100%',
          minWidth: { xs: 0, md: 260 },
          minHeight: 44,
          px: 1.5,
          py: 0.75,
          border: '1px solid #dfe5ee',
          borderRadius: '9px',
          bgcolor: '#fff',
          maxHeight: 190,
          overflow: 'auto',
          boxSizing: 'border-box',
        }}
      >
        {options.map((option, index) => {
          const key = String(option);
          const checked = selected.some((x) => String(x).toLowerCase() === key.toLowerCase());
          return (
            <FormControlLabel
              key={`${key}-${index}`}
              sx={{
                m: 0,
                flex: '0 0 auto',
                whiteSpace: 'nowrap',
                '& .MuiFormControlLabel-label': {
                  fontSize: '0.82rem',
                  whiteSpace: 'nowrap',
                },
              }}
              control={
                <Checkbox
                  size="small"
                  checked={checked}
                  onChange={(e) => {
                    const filtered = selected.filter(
                      (x) => String(x).toLowerCase() !== key.toLowerCase(),
                    );
                    onChange(e.target.checked ? [...filtered, option] : filtered);
                  }}
                />
              }
              label={key}
            />
          );
        })}
      </Box>
    );
  }

  return (
    <TextField
      size="small"
      fullWidth
      value={selected.join(', ')}
      onChange={(e) =>
        onChange(
          e.target.value
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean),
        )
      }
      placeholder="Enter multiple values separated by commas"
    />
  );
}
