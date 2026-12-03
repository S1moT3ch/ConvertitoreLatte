import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  AppBar,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Container,
  CssBaseline,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Drawer,
  FormControl,
  IconButton,
  InputAdornment,
  InputLabel,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  MenuItem,
  Select,
  Snackbar,
  Stack,
  TextField,
  ThemeProvider,
  Toolbar,
  Tooltip,
  Typography,
  createTheme,
} from '@mui/material';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import LightModeIcon from '@mui/icons-material/LightMode';
import InstallMobileIcon from '@mui/icons-material/InstallMobile';
import SwapVertIcon from '@mui/icons-material/SwapVert';
import ClearIcon from '@mui/icons-material/Clear';
import BookmarkAddIcon from '@mui/icons-material/BookmarkAdd';
import MenuIcon from '@mui/icons-material/Menu';
import CalculateIcon from '@mui/icons-material/Calculate';
import HistoryIcon from '@mui/icons-material/History';
import {
  MILK_PRESETS,
  formatDecimal,
  litersToQuintals,
  parseDecimalInput,
  quintalsToLiters,
} from './milkData';
import {
  filterEntriesByMonth,
  getAvailableMilkTypes,
  toMonthKey,
} from './historyUtils';
import {
  type HistoryEntry,
  buildCsvContent,
  exportHistoryToPdf,
  getMonthlyExportFilename,
  loadPersistedData,
  parseBackupJson,
  replaceHistoryInIDB,
  requestPersistentStorage,
  saveSettingsToIDB,
  triggerFileDownload,
} from './storage';
import { InstallDialog } from './components/InstallDialog';
import { HistoryPage } from './components/HistoryPage';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    nav.standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches
  );
}

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(
    () => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
  );
  const [presetId, setPresetId] = useState<string>('vaccino-intero');
  const [customDensityInput, setCustomDensityInput] = useState<string>('1,030');

  const [quintalsInput, setQuintalsInput] = useState<string>('1');
  const [litersInput, setLitersInput] = useState<string>(() =>
    formatDecimal(quintalsToLiters(1, 1.03), 2)
  );
  const [lastEdited, setLastEdited] = useState<'quintals' | 'liters'>(
    'quintals'
  );

  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [storageReady, setStorageReady] = useState(false);
  const [isPersisted, setIsPersisted] = useState<boolean | null>(null);
  const [dairyName, setDairyName] = useState<string>('');
  const [dairyDraft, setDairyDraft] = useState<string>('');
  const [dairyDialogOpen, setDairyDialogOpen] = useState(false);
  const [pendingExport, setPendingExport] = useState<
    'pdf' | 'csv' | 'pdf-all' | 'csv-all' | null
  >(null);
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    toMonthKey(new Date())
  );
  const [selectedMilkType, setSelectedMilkType] = useState<string>('all');
  const [activePage, setActivePage] = useState<'converter' | 'history'>(
    'converter'
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const [snackbar, setSnackbar] = useState<{
    open: boolean;
    message: string;
    severity: 'success' | 'error';
  }>({ open: false, message: '', severity: 'success' });

  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installDialogOpen, setInstallDialogOpen] = useState(false);
  const [standalone, setStandalone] = useState<boolean>(() =>
    isStandaloneMode()
  );

  const theme = useMemo(
    () =>
      createTheme({
        palette: {
          mode: darkMode ? 'dark' : 'light',
          primary: {
            main: darkMode ? '#64b5f6' : '#1565c0',
          },
          background: {
            default: darkMode ? '#0f1419' : '#f4f7fb',
            paper: darkMode ? '#182028' : '#ffffff',
          },
        },
        shape: {
          borderRadius: 14,
        },
      }),
    [darkMode]
  );

  const activePreset = useMemo(
    () => MILK_PRESETS.find((p) => p.id === presetId) ?? MILK_PRESETS[0],
    [presetId]
  );

  const activeDensity = useMemo(() => {
    if (presetId !== 'custom') {
      return activePreset.density;
    }
    const parsed = parseDecimalInput(customDensityInput);
    if (parsed === null || parsed < 0.8 || parsed > 1.3) {
      return 1.03;
    }
    return parsed;
  }, [presetId, activePreset.density, customDensityInput]);

  const customDensityError = useMemo(() => {
    if (presetId !== 'custom') return '';
    const parsed = parseDecimalInput(customDensityInput);
    if (parsed === null || parsed < 0.8 || parsed > 1.3) {
      return 'Inserisci una densità valida tra 0,800 e 1,300 kg/L';
    }
    return '';
  }, [presetId, customDensityInput]);

  useEffect(() => {
    let active = true;
    async function initStorage() {
      const [{ settings, history: savedHistory }, persisted] =
        await Promise.all([loadPersistedData(), requestPersistentStorage()]);
      if (!active) return;

      if (settings.theme) setDarkMode(settings.theme === 'dark');
      if (settings.preset) setPresetId(settings.preset);
      if (settings.customDensity) {
        setCustomDensityInput(settings.customDensity);
      }
      if (settings.dairyName) {
        setDairyName(settings.dairyName);
      }
      if (savedHistory.length > 0) {
        setHistory(savedHistory);
      }
      setIsPersisted(persisted);
      setStorageReady(true);
    }
    void initStorage();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!storageReady) return;
    void saveSettingsToIDB({
      theme: darkMode ? 'dark' : 'light',
      preset: presetId,
      customDensity: customDensityInput,
      dairyName,
    });
  }, [storageReady, darkMode, presetId, customDensityInput, dairyName]);

  useEffect(() => {
    if (!storageReady) return;
    void replaceHistoryInIDB(history);
  }, [storageReady, history]);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const installedHandler = () => {
      setInstallPrompt(null);
      setInstallDialogOpen(false);
      setStandalone(true);
    };
    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const displayModeHandler = () => {
      setStandalone(isStandaloneMode());
    };

    window.addEventListener('beforeinstallprompt', handler);
    window.addEventListener('appinstalled', installedHandler);
    mediaQuery.addEventListener('change', displayModeHandler);
    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
      window.removeEventListener('appinstalled', installedHandler);
      mediaQuery.removeEventListener('change', displayModeHandler);
    };
  }, []);

  // Recalculate when density changes
  useEffect(() => {
    if (lastEdited === 'quintals') {
      const q = parseDecimalInput(quintalsInput);
      setLitersInput(
        q === null ? '' : formatDecimal(quintalsToLiters(q, activeDensity), 2)
      );
    } else {
      const l = parseDecimalInput(litersInput);
      setQuintalsInput(
        l === null ? '' : formatDecimal(litersToQuintals(l, activeDensity), 3)
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDensity]);

  const handleQuintalsChange = (val: string) => {
    setLastEdited('quintals');
    setQuintalsInput(val);
    const parsed = parseDecimalInput(val);
    if (parsed === null) {
      setLitersInput('');
      return;
    }
    setLitersInput(formatDecimal(quintalsToLiters(parsed, activeDensity), 2));
  };

  const handleLitersChange = (val: string) => {
    setLastEdited('liters');
    setLitersInput(val);
    const parsed = parseDecimalInput(val);
    if (parsed === null) {
      setQuintalsInput('');
      return;
    }
    setQuintalsInput(
      formatDecimal(litersToQuintals(parsed, activeDensity), 3)
    );
  };

  const handleClear = () => {
    setQuintalsInput('');
    setLitersInput('');
  };

  const numericQuintals = parseDecimalInput(quintalsInput);
  const numericLiters = parseDecimalInput(litersInput);
  const numericKg = numericQuintals !== null ? numericQuintals * 100 : null;

  const handleSaveHistory = () => {
    if (
      numericQuintals === null ||
      numericLiters === null ||
      numericQuintals <= 0
    ) {
      return;
    }
    const now = new Date();
    const entry: HistoryEntry = {
      id: `${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
      quintals: numericQuintals,
      liters: numericLiters,
      density: activeDensity,
      milkLabel: activePreset.label,
      createdAt: now.toLocaleTimeString('it-IT', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      createdAtIso: now.toISOString(),
    };
    setHistory((prev) => [entry, ...prev].slice(0, 100));
    setSnackbar({
      open: true,
      message: 'Conversione salvata nello storico.',
      severity: 'success',
    });
  };

  const getFilteredMonthlyEntries = () => {
    const byMonth = filterEntriesByMonth(history, selectedMonth);
    if (selectedMilkType === 'all') return byMonth;
    return byMonth.filter((item) => item.milkLabel === selectedMilkType);
  };

  const runMonthlyExport = (
    type: 'pdf' | 'csv' | 'pdf-all' | 'csv-all',
    nameToUse: string
  ) => {
    if (type === 'pdf' || type === 'csv') {
      const monthlyEntries = getFilteredMonthlyEntries();
      if (monthlyEntries.length === 0) return;

      const options = {
        dairyName: nameToUse,
        monthKey: selectedMonth,
        milkType: selectedMilkType,
      };
      if (type === 'pdf') {
        exportHistoryToPdf(monthlyEntries, options);
      } else {
        const csv = buildCsvContent(monthlyEntries);
        triggerFileDownload(
          csv,
          getMonthlyExportFilename(options, 'csv'),
          'text/csv;charset=utf-8;'
        );
      }
      return;
    }

    const allMonthEntries = filterEntriesByMonth(history, selectedMonth);
    if (allMonthEntries.length === 0) return;

    const milkTypes = getAvailableMilkTypes(allMonthEntries);
    const isPdf = type === 'pdf-all';

    const tasks: Array<() => void> = [
      () => {
        const overallOptions = {
          dairyName: nameToUse,
          monthKey: selectedMonth,
          milkType: 'all',
        };
        if (isPdf) {
          exportHistoryToPdf(allMonthEntries, overallOptions);
        } else {
          triggerFileDownload(
            buildCsvContent(allMonthEntries),
            getMonthlyExportFilename(overallOptions, 'csv'),
            'text/csv;charset=utf-8;'
          );
        }
      },
      ...milkTypes.map((milkLabel) => () => {
        const entriesForType = allMonthEntries.filter(
          (item) => item.milkLabel === milkLabel
        );
        const typeOptions = {
          dairyName: nameToUse,
          monthKey: selectedMonth,
          milkType: milkLabel,
        };
        if (isPdf) {
          exportHistoryToPdf(entriesForType, typeOptions);
        } else {
          triggerFileDownload(
            buildCsvContent(entriesForType),
            getMonthlyExportFilename(typeOptions, 'csv'),
            'text/csv;charset=utf-8;'
          );
        }
      }),
    ];

    tasks.forEach((run, index) => {
      window.setTimeout(run, index * 250);
    });

    setSnackbar({
      open: true,
      message: `Esportazione avviata: ${tasks.length} file ${isPdf ? 'PDF' : 'CSV'} (complessivo + per tipo).`,
      severity: 'success',
    });
  };

  const requestExport = (type: 'pdf' | 'csv' | 'pdf-all' | 'csv-all') => {
    const hasData =
      type === 'pdf' || type === 'csv'
        ? getFilteredMonthlyEntries().length > 0
        : filterEntriesByMonth(history, selectedMonth).length > 0;
    if (!hasData) return;

    if (!dairyName.trim()) {
      setDairyDraft('');
      setPendingExport(type);
      setDairyDialogOpen(true);
      return;
    }
    runMonthlyExport(type, dairyName);
  };

  const handleExportPdf = () => requestExport('pdf');
  const handleExportCsv = () => requestExport('csv');
  const handleExportAllPdfByType = () => requestExport('pdf-all');
  const handleExportAllCsvByType = () => requestExport('csv-all');

  const handleConfirmDairyName = () => {
    const cleaned = dairyDraft.trim();
    if (!cleaned) return;
    setDairyName(cleaned);
    setDairyDialogOpen(false);
    if (pendingExport) {
      const exportType = pendingExport;
      setPendingExport(null);
      runMonthlyExport(exportType, cleaned);
    }
  };

  const handleExportJson = () => {
    if (history.length === 0) return;
    const payload = JSON.stringify(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        history,
      },
      null,
      2
    );
    const dateSlug = new Date().toISOString().slice(0, 10);
    triggerFileDownload(
      payload,
      `backup-latte-${dateSlug}.json`,
      'application/json'
    );
  };

  const handleImportJson = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const imported = parseBackupJson(text);
      if (imported.length === 0) {
        setSnackbar({
          open: true,
          message: 'Nessuna voce valida trovata nel file.',
          severity: 'error',
        });
        return;
      }
      setHistory((prev) => {
        const merged = new Map<string, HistoryEntry>();
        for (const item of [...imported, ...prev]) {
          merged.set(item.id, item);
        }
        return Array.from(merged.values()).slice(0, 100);
      });
      setSnackbar({
        open: true,
        message: `Importate ${imported.length} conversioni nello storico.`,
        severity: 'success',
      });
    } catch {
      setSnackbar({
        open: true,
        message: 'File di backup JSON non valido.',
        severity: 'error',
      });
    }
  };

  const handleInstallAndroid = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === 'accepted') {
      setInstallPrompt(null);
      setInstallDialogOpen(false);
    }
  };

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Box
        sx={{
          minHeight: '100dvh',
          display: 'flex',
          flexDirection: 'column',
          pb: 'env(safe-area-inset-bottom)',
        }}
      >
        <AppBar
          position="sticky"
          elevation={0}
          sx={{
            pt: 'env(safe-area-inset-top)',
            borderBottom: 1,
            borderColor: 'divider',
          }}
        >
          <Toolbar>
            <Tooltip title="Menu">
              <IconButton
                color="inherit"
                edge="start"
                sx={{ mr: 1 }}
                onClick={() => setMenuOpen(true)}
                aria-label="Apri menu"
              >
                <MenuIcon />
              </IconButton>
            </Tooltip>

            <Box sx={{ flexGrow: 1 }}>
              <Typography variant="h6" fontWeight={700} lineHeight={1.15}>
                Convertitore Litri
              </Typography>
              {activePage === 'history' && (
                <Typography variant="caption" sx={{ opacity: 0.85 }}>
                  Storico &amp; Export
                </Typography>
              )}
            </Box>

            {!standalone && (
              <Tooltip title="Installa app su iPhone o Android">
                <IconButton
                  color="inherit"
                  onClick={() => setInstallDialogOpen(true)}
                  aria-label="Installa app"
                >
                  <InstallMobileIcon />
                </IconButton>
              </Tooltip>
            )}

            <Tooltip title={darkMode ? 'Tema chiaro' : 'Tema scuro'}>
              <IconButton
                color="inherit"
                onClick={() => setDarkMode((prev) => !prev)}
                aria-label="Cambia tema"
              >
                {darkMode ? <LightModeIcon /> : <DarkModeIcon />}
              </IconButton>
            </Tooltip>
          </Toolbar>
        </AppBar>

        <Drawer
          anchor="left"
          open={menuOpen}
          onClose={() => setMenuOpen(false)}
        >
          <Box sx={{ width: 270, pt: 'env(safe-area-inset-top)' }}>
            <Box sx={{ px: 2, py: 2 }}>
              <Typography variant="subtitle1" fontWeight={700}>
                Convertitore Litri
              </Typography>
            </Box>
            <Divider />
            <List>
              <ListItemButton
                selected={activePage === 'converter'}
                onClick={() => {
                  setActivePage('converter');
                  setMenuOpen(false);
                }}
              >
                <ListItemIcon>
                  <CalculateIcon
                    color={activePage === 'converter' ? 'primary' : 'inherit'}
                  />
                </ListItemIcon>
                <ListItemText primary="Convertitore" />
              </ListItemButton>
              <ListItemButton
                selected={activePage === 'history'}
                onClick={() => {
                  setActivePage('history');
                  setMenuOpen(false);
                }}
              >
                <ListItemIcon>
                  <HistoryIcon
                    color={activePage === 'history' ? 'primary' : 'inherit'}
                  />
                </ListItemIcon>
                <ListItemText primary="Storico ed Esportazione" />
              </ListItemButton>
            </List>
          </Box>
        </Drawer>

        <Container maxWidth="sm" sx={{ py: 2.5, flexGrow: 1 }}>
          {activePage === 'converter' ? (
            <Card elevation={2}>
              <CardContent sx={{ p: { xs: 2.5, sm: 3 } }}>
                <Stack spacing={2.2}>
                  {/* Quintali (unità base) */}
                  <Box>
                    <TextField
                      label="Peso in Quintali (unità base)"
                      value={quintalsInput}
                      onChange={(e) => handleQuintalsChange(e.target.value)}
                      fullWidth
                      autoFocus
                      slotProps={{
                        htmlInput: {
                          inputMode: 'decimal',
                          'aria-label': 'Quintali',
                        },
                        input: {
                          endAdornment: (
                            <InputAdornment position="end">
                              <Stack
                                direction="row"
                                alignItems="center"
                                spacing={0.5}
                              >
                                {quintalsInput && (
                                  <IconButton
                                    size="small"
                                    onClick={handleClear}
                                    aria-label="Svuota"
                                  >
                                    <ClearIcon fontSize="small" />
                                  </IconButton>
                                )}
                                <Typography
                                  variant="body1"
                                  fontWeight={700}
                                  color="primary"
                                >
                                  q
                                </Typography>
                              </Stack>
                            </InputAdornment>
                          ),
                        },
                      }}
                    />

                    <Stack
                      direction="row"
                      justifyContent="space-between"
                      alignItems="center"
                      sx={{ mt: 0.75, px: 0.5 }}
                    >
                      <Typography
                        variant="caption"
                        fontWeight={600}
                        color="primary"
                      >
                        {numericKg !== null
                          ? `= ${formatDecimal(numericKg, 1)} kg`
                          : '— kg'}
                      </Typography>
                    </Stack>
                  </Box>

                  <Divider>
                    <Chip
                      icon={<SwapVertIcon />}
                      label={`Densità ${formatDecimal(activeDensity, 3)} kg/L`}
                      size="small"
                      color="primary"
                      variant="outlined"
                    />
                  </Divider>

                  {/* Litri */}
                  <TextField
                    label="Volume in Litri"
                    value={litersInput}
                    onChange={(e) => handleLitersChange(e.target.value)}
                    fullWidth
                    slotProps={{
                      htmlInput: {
                        inputMode: 'decimal',
                        'aria-label': 'Litri',
                      },
                      input: {
                        endAdornment: (
                          <InputAdornment position="end">
                            <Typography
                              variant="body1"
                              fontWeight={700}
                              color="primary"
                            >
                              L
                            </Typography>
                          </InputAdornment>
                        ),
                      },
                    }}
                  />

                  {/* Selezione tipo di latte */}
                  <FormControl fullWidth size="small">
                    <InputLabel id="milk-preset-label">Tipo di latte</InputLabel>
                    <Select
                      labelId="milk-preset-label"
                      value={presetId}
                      label="Tipo di latte"
                      onChange={(e) => setPresetId(e.target.value)}
                    >
                      {MILK_PRESETS.map((preset) => (
                        <MenuItem key={preset.id} value={preset.id}>
                          <Stack
                            direction="row"
                            justifyContent="space-between"
                            width="100%"
                            spacing={2}
                          >
                            <span>{preset.label}</span>
                            {preset.id !== 'custom' && (
                              <Typography
                                variant="caption"
                                color="text.secondary"
                                sx={{ alignSelf: 'center' }}
                              >
                                {formatDecimal(preset.density, 3)} kg/L
                              </Typography>
                            )}
                          </Stack>
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>

                  {presetId === 'custom' && (
                    <TextField
                      label="Densità personalizzata (kg/L)"
                      size="small"
                      value={customDensityInput}
                      onChange={(e) => setCustomDensityInput(e.target.value)}
                      error={Boolean(customDensityError)}
                      helperText={
                        customDensityError ||
                        'Valore tipico per il latte: 1,028 – 1,037 kg/L'
                      }
                      slotProps={{
                        htmlInput: { inputMode: 'decimal' },
                      }}
                    />
                  )}

                  <Button
                    variant="contained"
                    startIcon={<BookmarkAddIcon />}
                    onClick={handleSaveHistory}
                    disabled={numericQuintals === null || numericQuintals <= 0}
                    fullWidth
                    size="large"
                  >
                    Salva
                  </Button>
                </Stack>
              </CardContent>
            </Card>
          ) : (
            <HistoryPage
              history={history}
              isPersisted={isPersisted}
              dairyName={dairyName}
              selectedMonth={selectedMonth}
              selectedMilkType={selectedMilkType}
              onSelectedMonthChange={setSelectedMonth}
              onSelectedMilkTypeChange={setSelectedMilkType}
              onEditDairyName={() => {
                setDairyDraft(dairyName);
                setPendingExport(null);
                setDairyDialogOpen(true);
              }}
              onBackToConverter={() => setActivePage('converter')}
              onSelectEntry={(quintals) => {
                handleQuintalsChange(formatDecimal(quintals, 3));
                setActivePage('converter');
              }}
              onDeleteEntry={(id) =>
                setHistory((prev) => prev.filter((h) => h.id !== id))
              }
              onClearHistory={() => setHistory([])}
              onExportPdf={handleExportPdf}
              onExportCsv={handleExportCsv}
              onExportAllPdfByType={handleExportAllPdfByType}
              onExportAllCsvByType={handleExportAllCsvByType}
              onExportJson={handleExportJson}
              onImportJson={handleImportJson}
            />
          )}
        </Container>
      </Box>

      <InstallDialog
        open={installDialogOpen}
        onClose={() => setInstallDialogOpen(false)}
        canPromptAndroid={Boolean(installPrompt)}
        onInstallAndroid={handleInstallAndroid}
      />

      <Dialog
        open={dairyDialogOpen}
        onClose={() => {
          setDairyDialogOpen(false);
          setPendingExport(null);
        }}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle>Nome del caseificio</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Verrà inserito nell&apos;intestazione del PDF e nel nome dei file
            PDF e CSV esportati.
          </Typography>
          <TextField
            autoFocus
            fullWidth
            label="Nome caseificio"
            placeholder="Es. Caseificio San Marco"
            value={dairyDraft}
            onChange={(e) => setDairyDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                handleConfirmDairyName();
              }
            }}
          />
        </DialogContent>
        <DialogActions>
          <Button
            onClick={() => {
              setDairyDialogOpen(false);
              setPendingExport(null);
            }}
          >
            Annulla
          </Button>
          <Button
            variant="contained"
            onClick={handleConfirmDairyName}
            disabled={!dairyDraft.trim()}
          >
            {pendingExport ? 'Salva ed esporta' : 'Salva'}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => setSnackbar((prev) => ({ ...prev, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          severity={snackbar.severity}
          variant="filled"
          onClose={() => setSnackbar((prev) => ({ ...prev, open: false }))}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </ThemeProvider>
  );
}
