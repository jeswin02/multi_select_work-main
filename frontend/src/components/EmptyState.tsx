import type { ReactNode } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
}

export function EmptyState({ icon, title, description }: EmptyStateProps) {
  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        py: 6,
        px: 2.5,
        color: '#a0aaba',
        gap: 1,
        textAlign: 'center',
      }}
    >
      {icon}
      <Typography variant="subtitle2" sx={{ color: '#56647a', fontWeight: 700 }}>
        {title}
      </Typography>
      <Typography variant="caption" sx={{ color: '#8b96a7' }}>
        {description}
      </Typography>
    </Box>
  );
}
