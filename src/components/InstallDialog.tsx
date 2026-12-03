import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Stack,
  Typography,
} from '@mui/material';
import AppleIcon from '@mui/icons-material/Apple';
import AndroidIcon from '@mui/icons-material/Android';
import IosShareIcon from '@mui/icons-material/IosShare';
import AddBoxOutlinedIcon from '@mui/icons-material/AddBoxOutlined';

interface InstallDialogProps {
  open: boolean;
  onClose: () => void;
  canPromptAndroid: boolean;
  onInstallAndroid: () => void;
}

export function InstallDialog({
  open,
  onClose,
  canPromptAndroid,
  onInstallAndroid,
}: InstallDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Installa l&apos;app sul telefono</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2.5}>
          <Stack spacing={1}>
            <Stack direction="row" spacing={1} alignItems="center">
              <AppleIcon color="primary" fontSize="small" />
              <Typography variant="subtitle1" fontWeight={600}>
                iPhone / iPad (Safari)
              </Typography>
            </Stack>
            <Typography variant="body2" color="text.secondary">
              1. Apri questa pagina con <strong>Safari</strong>.
            </Typography>
            <Typography variant="body2" color="text.secondary">
              2. Tocca il pulsante <strong>Condividi</strong>{' '}
              <IosShareIcon
                fontSize="inherit"
                sx={{ verticalAlign: 'middle' }}
              />{' '}
              in basso.
            </Typography>
            <Typography variant="body2" color="text.secondary">
              3. Scorri e scegli{' '}
              <strong>&quot;Aggiungi alla schermata Home&quot;</strong>{' '}
              <AddBoxOutlinedIcon
                fontSize="inherit"
                sx={{ verticalAlign: 'middle' }}
              />
              .
            </Typography>
          </Stack>

          <Divider />

          <Stack spacing={1}>
            <Stack direction="row" spacing={1} alignItems="center">
              <AndroidIcon color="success" fontSize="small" />
              <Typography variant="subtitle1" fontWeight={600}>
                Android (Chrome)
              </Typography>
            </Stack>
            {canPromptAndroid ? (
              <Button
                variant="contained"
                color="primary"
                onClick={onInstallAndroid}
              >
                Installa ora su Android
              </Button>
            ) : (
              <Typography variant="body2" color="text.secondary">
                Apri il menu di Chrome (<strong>⋮</strong>) in alto a destra e
                tocca <strong>&quot;Installa app&quot;</strong> oppure{' '}
                <strong>&quot;Aggiungi a schermata Home&quot;</strong>.
              </Typography>
            )}
          </Stack>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Chiudi</Button>
      </DialogActions>
    </Dialog>
  );
}
