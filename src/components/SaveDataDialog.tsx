import { useMemo, useRef, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  FormControlLabel,
  InputLabel,
  MenuItem,
  Paper,
  Radio,
  RadioGroup,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import DownloadIcon from '@mui/icons-material/Download';
import EditIcon from '@mui/icons-material/Edit';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import { formatDecimal } from '../milkData';
import type { HistoryEntry } from '../storage';
import { getPeriodLabel } from '../storage';
import {
  computeTotals,
  computeTotalsByMilkType,
  filterEntriesByMonth,
  formatMonthLabel,
  getAvailableMonths,
  toMonthKey,
} from '../historyUtils';

interface SaveDataDialogProps {
  open: boolean;
  onClose: () => void;
  history: HistoryEntry[];
  dairyName: string;
  onEditDairyName: () => void;
  onExportSingle: (
    format: 'pdf' | 'csv',
    periodKey: string,
    milkType: string
  ) => void;
  onExportAllByType: (format: 'pdf' | 'csv', periodKey: string) => void;
  onExportJson: () => void;
  onImportJson: (event: React.ChangeEvent<HTMLInputElement>) => void;
}

export function SaveDataDialog({
  open,
  onClose,
  history,
  dairyName,
  onEditDairyName,
  onExportSingle,
  onExportAllByType,
  onExportJson,
  onImportJson,
}: SaveDataDialogProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [step, setStep] = useState<'scope' | 'table'>('scope');
  const [scopeMode, setScopeMode] = useState<'month' | 'all'>('month');
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    toMonthKey(new Date())
  );

  const availableMonths = useMemo(() => getAvailableMonths(history), [history]);
  const periodKey = scopeMode === 'all' ? 'all' : selectedMonth;

  const periodEntries = useMemo(() => {
    if (periodKey === 'all') return history;
    return filterEntriesByMonth(history, periodKey);
  }, [history, periodKey]);

  const byType = useMemo(
    () => computeTotalsByMilkType(periodEntries),
    [periodEntries]
  );

  const overallTotals = useMemo(
    () => computeTotals(periodEntries),
    [periodEntries]
  );

  const handleClose = () => {
    setStep('scope');
    onClose();
  };

  return (
    <Dialog open={open} onClose={handleClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ pb: 1 }}>
        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="center"
          spacing={1}
        >
          <Typography variant="h6" fontWeight={700}>
            Salva dati
          </Typography>
          <Chip
            size="small"
            icon={<EditIcon fontSize="small" />}
            label={dairyName || 'Caseificio'}
            onClick={onEditDairyName}
            variant="outlined"
            color={dairyName ? 'primary' : 'default'}
          />
        </Stack>
      </DialogTitle>

      <DialogContent dividers>
        {step === 'scope' ? (
          <Stack spacing={2.5}>
            <Box>
              <Typography variant="subtitle2" fontWeight={700} mb={1}>
                Scegli il periodo da esportare
              </Typography>
              <RadioGroup
                value={scopeMode}
                onChange={(e) =>
                  setScopeMode(e.target.value as 'month' | 'all')
                }
              >
                <Paper
                  variant="outlined"
                  sx={{ p: 1.25, mb: 1, borderRadius: 2 }}
                >
                  <FormControlLabel
                    value="month"
                    control={<Radio size="small" />}
                    label={
                      <Typography variant="body2" fontWeight={600}>
                        Seleziona un mese ({formatMonthLabel(selectedMonth)})
                      </Typography>
                    }
                  />
                  {scopeMode === 'month' && (
                    <FormControl size="small" fullWidth sx={{ mt: 1 }}>
                      <InputLabel id="save-month-label">Mese</InputLabel>
                      <Select
                        labelId="save-month-label"
                        value={selectedMonth}
                        label="Mese"
                        onChange={(e) => setSelectedMonth(e.target.value)}
                      >
                        {availableMonths.map((m) => {
                          const count = filterEntriesByMonth(history, m).length;
                          return (
                            <MenuItem key={m} value={m}>
                              {formatMonthLabel(m)} ({count}{' '}
                              {count === 1 ? 'voce' : 'voci'})
                            </MenuItem>
                          );
                        })}
                      </Select>
                    </FormControl>
                  )}
                </Paper>

                <Paper variant="outlined" sx={{ p: 1.25, borderRadius: 2 }}>
                  <FormControlLabel
                    value="all"
                    control={<Radio size="small" />}
                    label={
                      <Typography variant="body2" fontWeight={600}>
                        Tutti i dati ({history.length}{' '}
                        {history.length === 1 ? 'voce' : 'voci'})
                      </Typography>
                    }
                  />
                </Paper>
              </RadioGroup>
            </Box>

            <Divider />

            <Box>
              <Typography
                variant="caption"
                color="text.secondary"
                fontWeight={700}
                display="block"
                mb={1}
              >
                BACKUP COMPLETO (JSON)
              </Typography>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 1,
                }}
              >
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<DownloadIcon />}
                  onClick={onExportJson}
                  disabled={history.length === 0}
                  fullWidth
                >
                  Esporta Backup
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<UploadFileIcon />}
                  onClick={() => fileInputRef.current?.click()}
                  fullWidth
                >
                  Importa Backup
                </Button>
              </Box>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                hidden
                onChange={onImportJson}
              />
            </Box>
          </Stack>
        ) : (
          <Stack spacing={2}>
            <Stack
              direction="row"
              justifyContent="space-between"
              alignItems="center"
              spacing={1}
            >
              <Button
                size="small"
                startIcon={<ArrowBackIcon />}
                onClick={() => setStep('scope')}
              >
                Cambia periodo
              </Button>
              <Chip
                size="small"
                color="primary"
                label={getPeriodLabel(periodKey)}
              />
            </Stack>

            {periodEntries.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                Nessuna conversione registrata nel periodo selezionato.
              </Typography>
            ) : (
              <>
                <TableContainer component={Paper} variant="outlined">
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>
                          <strong>Categoria latte</strong>
                        </TableCell>
                        <TableCell align="right">
                          <strong>PDF</strong>
                        </TableCell>
                        <TableCell align="right">
                          <strong>CSV</strong>
                        </TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {byType.length > 1 && (
                        <TableRow selected>
                          <TableCell>
                            <Typography variant="body2" fontWeight={700}>
                              Tutti i tipi (Complessivo)
                            </Typography>
                            <Typography
                              variant="caption"
                              color="text.secondary"
                            >
                              {formatDecimal(overallTotals.quintals, 2)} q •{' '}
                              {formatDecimal(overallTotals.liters, 1)} L (
                              {overallTotals.count})
                            </Typography>
                          </TableCell>
                          <TableCell align="right">
                            <Button
                              size="small"
                              variant="contained"
                              color="error"
                              onClick={() =>
                                onExportSingle('pdf', periodKey, 'all')
                              }
                            >
                              PDF
                            </Button>
                          </TableCell>
                          <TableCell align="right">
                            <Button
                              size="small"
                              variant="outlined"
                              onClick={() =>
                                onExportSingle('csv', periodKey, 'all')
                              }
                            >
                              CSV
                            </Button>
                          </TableCell>
                        </TableRow>
                      )}

                      {byType.map((row) => (
                        <TableRow key={row.milkLabel}>
                          <TableCell>
                            <Typography variant="body2" fontWeight={600}>
                              {row.milkLabel}
                            </Typography>
                            <Typography
                              variant="caption"
                              color="text.secondary"
                            >
                              {formatDecimal(row.quintals, 2)} q •{' '}
                              {formatDecimal(row.liters, 1)} L ({row.count})
                            </Typography>
                          </TableCell>
                          <TableCell align="right">
                            <Button
                              size="small"
                              variant="outlined"
                              color="error"
                              onClick={() =>
                                onExportSingle('pdf', periodKey, row.milkLabel)
                              }
                            >
                              PDF
                            </Button>
                          </TableCell>
                          <TableCell align="right">
                            <Button
                              size="small"
                              variant="outlined"
                              onClick={() =>
                                onExportSingle('csv', periodKey, row.milkLabel)
                              }
                            >
                              CSV
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>

                {byType.length > 1 && (
                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: 1,
                    }}
                  >
                    <Button
                      size="small"
                      variant="outlined"
                      color="error"
                      startIcon={<PictureAsPdfIcon />}
                      onClick={() => onExportAllByType('pdf', periodKey)}
                      fullWidth
                    >
                      Tutti i PDF
                    </Button>
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<DownloadIcon />}
                      onClick={() => onExportAllByType('csv', periodKey)}
                      fullWidth
                    >
                      Tutti i CSV
                    </Button>
                  </Box>
                )}
              </>
            )}
          </Stack>
        )}
      </DialogContent>

      <DialogActions>
        <Button onClick={handleClose}>Chiudi</Button>
        {step === 'scope' && (
          <Button
            variant="contained"
            endIcon={<ArrowForwardIcon />}
            onClick={() => setStep('table')}
            disabled={periodEntries.length === 0}
          >
            Avanti
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
