import { useMemo, useState } from 'react';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
  FormControl,
  IconButton,
  InputLabel,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  MenuItem,
  Paper,
  Select,
  Stack,
  Tab,
  Tabs,
  Tooltip,
  Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import SaveAltIcon from '@mui/icons-material/SaveAlt';
import VerifiedUserIcon from '@mui/icons-material/VerifiedUser';
import { formatDecimal } from '../milkData';
import type { HistoryEntry } from '../storage';
import {
  computeTotals,
  computeTotalsByMilkType,
  formatEntryTime,
  getAvailableMilkTypes,
  getEntryDate,
  getMondayOfWeek,
  groupHistoryByWeekAndDay,
  toDayKey,
  toMonthKey,
} from '../historyUtils';

interface HistoryPageProps {
  history: HistoryEntry[];
  isPersisted: boolean | null;
  selectedMilkType: string;
  onSelectedMilkTypeChange: (milkType: string) => void;
  onOpenSaveData: () => void;
  onBackToConverter: () => void;
  onSelectEntry: (quintals: number) => void;
  onDeleteEntry: (id: string) => void;
  onClearHistory: () => void;
}

export function HistoryPage({
  history,
  isPersisted,
  selectedMilkType,
  onSelectedMilkTypeChange,
  onOpenSaveData,
  onBackToConverter,
  onSelectEntry,
  onDeleteEntry,
  onClearHistory,
}: HistoryPageProps) {
  const [summaryTab, setSummaryTab] = useState<'today' | 'week' | 'month'>(
    'today'
  );

  const availableMilkTypes = useMemo(
    () => getAvailableMilkTypes(history),
    [history]
  );

  const filteredHistory = useMemo(() => {
    if (selectedMilkType === 'all') return history;
    return history.filter((item) => item.milkLabel === selectedMilkType);
  }, [history, selectedMilkType]);

  const weeklyGroups = useMemo(
    () => groupHistoryByWeekAndDay(filteredHistory),
    [filteredHistory]
  );

  const summaries = useMemo(() => {
    const now = new Date();
    const todayKey = toDayKey(now);
    const currentWeekKey = toDayKey(getMondayOfWeek(now));
    const currentMonthKey = toMonthKey(now);

    const todayList: HistoryEntry[] = [];
    const weekList: HistoryEntry[] = [];
    const monthList: HistoryEntry[] = [];

    for (const entry of filteredHistory) {
      const d = getEntryDate(entry);
      if (toDayKey(d) === todayKey) todayList.push(entry);
      if (toDayKey(getMondayOfWeek(d)) === currentWeekKey) weekList.push(entry);
      if (toMonthKey(d) === currentMonthKey) monthList.push(entry);
    }

    return {
      today: {
        totals: computeTotals(todayList),
        byType: computeTotalsByMilkType(todayList),
      },
      week: {
        totals: computeTotals(weekList),
        byType: computeTotalsByMilkType(weekList),
      },
      month: {
        totals: computeTotals(monthList),
        byType: computeTotalsByMilkType(monthList),
      },
    };
  }, [filteredHistory]);

  const activeSummary = summaries[summaryTab];

  return (
    <Stack spacing={2}>
      {/* Barra superiore con Convertitore, stato protezione e pulsante Salva dati */}
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        spacing={1}
      >
        <Button
          startIcon={<ArrowBackIcon />}
          onClick={onBackToConverter}
          size="small"
          sx={{ whiteSpace: 'nowrap' }}
        >
          Convertitore
        </Button>

        <Stack direction="row" alignItems="center" spacing={1}>
          {isPersisted && (
            <Tooltip title="Dati protetti con IndexedDB + Storage Persistente">
              <Chip
                size="small"
                icon={<VerifiedUserIcon fontSize="small" />}
                label="Protetto"
                color="success"
                variant="outlined"
              />
            </Tooltip>
          )}
          <Button
            variant="contained"
            size="small"
            startIcon={<SaveAltIcon />}
            onClick={onOpenSaveData}
            sx={{ whiteSpace: 'nowrap' }}
          >
            Salva dati
          </Button>
        </Stack>
      </Stack>

      {/* Filtro rapido tipo di latte */}
      <FormControl size="small" fullWidth>
        <InputLabel id="milk-filter-label">Tipo di latte</InputLabel>
        <Select
          labelId="milk-filter-label"
          value={
            selectedMilkType === 'all' ||
            availableMilkTypes.includes(selectedMilkType)
              ? selectedMilkType
              : 'all'
          }
          label="Tipo di latte"
          onChange={(e) => onSelectedMilkTypeChange(e.target.value)}
        >
          <MenuItem value="all">
            Tutti i tipi ({history.length})
          </MenuItem>
          {availableMilkTypes.map((label) => {
            const count = history.filter((h) => h.milkLabel === label).length;
            return (
              <MenuItem key={label} value={label}>
                {label} ({count})
              </MenuItem>
            );
          })}
        </Select>
      </FormControl>

      {/* Riepilogo unico compatto a schede (Oggi / Settimana / Mese) */}
      <Card elevation={2}>
        <Tabs
          value={summaryTab}
          onChange={(_, val) => setSummaryTab(val)}
          variant="fullWidth"
          sx={{ borderBottom: 1, borderColor: 'divider', minHeight: 42 }}
        >
          <Tab value="today" label="Oggi" sx={{ minHeight: 42, py: 0.5 }} />
          <Tab value="week" label="Settimana" sx={{ minHeight: 42, py: 0.5 }} />
          <Tab value="month" label="Mese" sx={{ minHeight: 42, py: 0.5 }} />
        </Tabs>

        <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="baseline"
            flexWrap="wrap"
            gap={1}
          >
            <Typography variant="h5" fontWeight={700} color="primary">
              {formatDecimal(activeSummary.totals.quintals, 2)} q
            </Typography>
            <Typography variant="body2" color="text.secondary" fontWeight={500}>
              {formatDecimal(activeSummary.totals.quintals * 100, 0)} kg •{' '}
              {formatDecimal(activeSummary.totals.liters, 1)} L
            </Typography>
          </Stack>

          {activeSummary.byType.length > 0 && (
            <Stack
              spacing={0.5}
              sx={{ mt: 1.25, pt: 1.25, borderTop: 1, borderColor: 'divider' }}
            >
              {activeSummary.byType.map((t) => (
                <Stack
                  key={t.milkLabel}
                  direction="row"
                  justifyContent="space-between"
                  alignItems="center"
                  spacing={1}
                >
                  <Typography variant="caption" color="text.secondary" noWrap>
                    {t.milkLabel}
                  </Typography>
                  <Typography
                    variant="caption"
                    fontWeight={600}
                    sx={{ whiteSpace: 'nowrap' }}
                  >
                    {formatDecimal(t.quintals, 2)} q •{' '}
                    {formatDecimal(t.liters, 1)} L
                  </Typography>
                </Stack>
              ))}
            </Stack>
          )}
        </CardContent>
      </Card>

      {/* Cronologia raggruppata per settimana (espandibile) */}
      <Box>
        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="center"
          sx={{ px: 0.5, mb: 1 }}
        >
          <Typography variant="subtitle1" fontWeight={700}>
            Cronologia ({filteredHistory.length})
          </Typography>
          {history.length > 0 && (
            <Button
              size="small"
              color="inherit"
              onClick={onClearHistory}
              sx={{ whiteSpace: 'nowrap' }}
            >
              Svuota
            </Button>
          )}
        </Stack>

        {filteredHistory.length === 0 ? (
          <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
            <Typography variant="body2" color="text.secondary">
              Nessuna conversione salvata. Vai nel Convertitore e tocca
              &quot;Salva&quot;.
            </Typography>
          </Paper>
        ) : (
          <Stack spacing={1.25}>
            {weeklyGroups.map((week, weekIndex) => {
              const weekAllEntries = week.days.flatMap((d) => d.entries);
              const weekByType = computeTotalsByMilkType(weekAllEntries);

              return (
                <Accordion
                  key={week.weekKey}
                  defaultExpanded={weekIndex === 0}
                  disableGutters
                  elevation={1}
                  sx={{
                    borderRadius: '14px !important',
                    overflow: 'hidden',
                    '&::before': { display: 'none' },
                  }}
                >
                  <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                    <Box sx={{ width: '100%', pr: 1 }}>
                      <Stack
                        direction="row"
                        justifyContent="space-between"
                        alignItems="center"
                        spacing={1}
                      >
                        <Typography variant="subtitle2" fontWeight={700}>
                          {week.weekLabel}
                        </Typography>
                        <Typography
                          variant="caption"
                          fontWeight={700}
                          color="primary"
                          sx={{ whiteSpace: 'nowrap' }}
                        >
                          {formatDecimal(week.totals.quintals, 2)} q •{' '}
                          {formatDecimal(week.totals.liters, 1)} L
                        </Typography>
                      </Stack>
                      {weekByType.length > 1 && (
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          display="block"
                          sx={{ fontSize: '0.7rem', mt: 0.25 }}
                        >
                          {weekByType
                            .map(
                              (t) =>
                                `${t.milkLabel}: ${formatDecimal(t.quintals, 2)} q`
                            )
                            .join(' • ')}
                        </Typography>
                      )}
                    </Box>
                  </AccordionSummary>

                  <AccordionDetails sx={{ p: 0 }}>
                    <Divider />
                    <Stack divider={<Divider />}>
                      {week.days.map((day) => {
                        const dayByType = computeTotalsByMilkType(day.entries);

                        return (
                          <Box key={day.dayKey}>
                            <Box
                              sx={{
                                px: 2,
                                py: 0.75,
                                bgcolor: 'action.hover',
                              }}
                            >
                              <Stack
                                direction="row"
                                justifyContent="space-between"
                                alignItems="center"
                                spacing={1}
                              >
                                <Typography
                                  variant="caption"
                                  fontWeight={700}
                                  color="text.secondary"
                                >
                                  {day.dayLabel}
                                </Typography>
                                <Typography
                                  variant="caption"
                                  fontWeight={600}
                                  color="primary"
                                  sx={{ whiteSpace: 'nowrap' }}
                                >
                                  {formatDecimal(day.totals.quintals, 2)} q •{' '}
                                  {formatDecimal(day.totals.liters, 1)} L
                                </Typography>
                              </Stack>

                              {dayByType.length > 1 && (
                                <Typography
                                  variant="caption"
                                  color="text.secondary"
                                  display="block"
                                  sx={{ fontSize: '0.7rem', mt: 0.2 }}
                                >
                                  {dayByType
                                    .map(
                                      (t) =>
                                        `${t.milkLabel}: ${formatDecimal(t.quintals, 2)} q (${formatDecimal(t.liters, 1)} L)`
                                    )
                                    .join(' • ')}
                                </Typography>
                              )}
                            </Box>

                            <List dense disablePadding>
                              {day.entries.map((item, idx) => (
                                <Box key={item.id}>
                                  {idx > 0 && <Divider />}
                                  <ListItem
                                    disablePadding
                                    secondaryAction={
                                      <IconButton
                                        edge="end"
                                        size="small"
                                        aria-label="Elimina voce"
                                        onClick={() => onDeleteEntry(item.id)}
                                      >
                                        <DeleteOutlineIcon fontSize="small" />
                                      </IconButton>
                                    }
                                  >
                                    <ListItemButton
                                      onClick={() =>
                                        onSelectEntry(item.quintals)
                                      }
                                    >
                                      <ListItemText
                                        primary={`${formatDecimal(item.quintals, 2)} q → ${formatDecimal(item.liters, 2)} L`}
                                        secondary={`${formatEntryTime(item)} • ${item.milkLabel} • ${formatDecimal(item.quintals * 100, 0)} kg`}
                                      />
                                    </ListItemButton>
                                  </ListItem>
                                </Box>
                              ))}
                            </List>
                          </Box>
                        );
                      })}
                    </Stack>
                  </AccordionDetails>
                </Accordion>
              );
            })}
          </Stack>
        )}
      </Box>
    </Stack>
  );
}
