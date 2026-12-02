import Chip from '@mui/material/Chip';

interface StatusChipProps {
  value: string;
}

export function StatusChip({ value }: StatusChipProps) {
  const isGreen = value === 'Approved' || value === 'Active';
  const isAmber = value === 'Pending Approval';
  const isRed = value === 'Rejected';

  const bg = isGreen ? '#eaf8f0' : isAmber ? '#fff6e8' : isRed ? '#fff0f0' : '#f1f3f6';
  const fg = isGreen ? '#28875c' : isAmber ? '#b9832e' : isRed ? '#c75b61' : '#7d8999';

  return (
    <Chip
      size="small"
      label={value}
      sx={{
        bgcolor: bg,
        color: fg,
        fontWeight: 700,
        fontSize: '0.72rem',
        height: 24,
        borderRadius: '20px',
        '& .MuiChip-label': {
          px: 1.2,
          display: 'flex',
          alignItems: 'center',
          gap: 0.75,
        },
        '&::before': {
          content: '""',
          display: 'inline-block',
          width: 6,
          height: 6,
          borderRadius: '50%',
          bgcolor: fg,
          ml: 1,
        },
      }}
    />
  );
}
