import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  formatLocalDate,
  parseLocalDate,
  toLocalDateKey,
} from '../../utils/date';
import { useAppTheme, useThemedStyles, type AppTheme } from '../../theme';
import { auroraFont, getAuroraTokens, useAurora } from '../../theme/aurora';
import { AuroraButton, AURORA_SCRIM } from '../aurora';
import { BirthdateWheelPicker } from './BirthdateWheelPicker';

type CalendarDateInput = Date | string | null | undefined;

export type CalendarPickerFlow = 'default' | 'birthdate';

export interface CalendarDatePickerPanelProps {
  selectedDate?: CalendarDateInput;
  initialVisibleDate?: CalendarDateInput;
  minDate?: CalendarDateInput;
  maxDate?: CalendarDateInput;
  disabledDateKeys?: string[];
  isActive?: boolean;
  requireConfirmation?: boolean;
  onPendingDateChange?: (date: Date | null) => void;
  onSelect: (date: Date) => void;
}

interface CalendarDatePickerModalProps extends Omit<CalendarDatePickerPanelProps, 'isActive' | 'onPendingDateChange'> {
  visible: boolean;
  title: string;
  subtitle?: string | null;
  pickerFlow?: CalendarPickerFlow;
  onClose: () => void;
}

type CalendarDay = {
  key: string;
  date: Date;
  label: string;
  inCurrentMonth: boolean;
  disabled: boolean;
};

type CalendarSelectorMode = 'month' | 'year' | null;

const WEEKDAY_LABELS = ['Dom', 'Lun', 'Mar', 'Mie', 'Jue', 'Vie', 'Sab'];
const YEAR_GRID_COLUMNS = 4;
const YEAR_ROW_HEIGHT = 40;
const DEFAULT_YEAR_RANGE = 120;
const DEFAULT_BIRTH_YEAR_OFFSET = 30;

const getDefaultBirthdate = (
  parsedSelectedDate: Date | null,
  parsedInitialVisibleDate: Date | null,
  parsedMaxDate: Date | null,
) => {
  if (parsedSelectedDate) {
    return parsedSelectedDate;
  }

  if (parsedInitialVisibleDate) {
    return parsedInitialVisibleDate;
  }

  const anchorYear = parsedMaxDate?.getFullYear() ?? new Date().getFullYear();
  return new Date(anchorYear - DEFAULT_BIRTH_YEAR_OFFSET, 0, 1, 12, 0, 0, 0);
};

const useParsedDate = (dateKey: string | null) =>
  useMemo(() => (dateKey ? parseLocalDate(dateKey) : null), [dateKey]);

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, monthIndex) => ({
  label: formatLocalDate(new Date(2020, monthIndex, 1, 12, 0, 0, 0), {
    month: 'short',
  }).replace('.', ''),
  value: monthIndex,
}));

const startOfMonth = (value: Date) => {
  const nextDate = new Date(value);
  nextDate.setDate(1);
  nextDate.setHours(12, 0, 0, 0);
  return nextDate;
};

const endOfMonth = (value: Date) => {
  const nextDate = new Date(value);
  nextDate.setMonth(nextDate.getMonth() + 1, 0);
  nextDate.setHours(12, 0, 0, 0);
  return nextDate;
};

const addMonths = (value: Date, months: number) => {
  const nextDate = new Date(value);
  nextDate.setMonth(nextDate.getMonth() + months, 1);
  nextDate.setHours(12, 0, 0, 0);
  return nextDate;
};

const compareDays = (left: Date, right: Date) => {
  const leftKey = toLocalDateKey(left);
  const rightKey = toLocalDateKey(right);

  if (!leftKey || !rightKey) {
    return 0;
  }

  return leftKey.localeCompare(rightKey);
};

const compareMonths = (left: Date, right: Date) => (
  left.getFullYear() - right.getFullYear() ||
  left.getMonth() - right.getMonth()
);

export const CalendarDatePickerPanel: React.FC<CalendarDatePickerPanelProps> = ({
  selectedDate,
  initialVisibleDate,
  minDate,
  maxDate,
  disabledDateKeys,
  isActive = true,
  requireConfirmation = false,
  onPendingDateChange,
  onSelect,
}) => {
  const styles = useThemedStyles(createStyles);
  const aurora = useAurora();
  const selectedDateKey = toLocalDateKey(selectedDate);
  const initialVisibleDateKey = toLocalDateKey(initialVisibleDate);
  const minDateKey = toLocalDateKey(minDate);
  const maxDateKey = toLocalDateKey(maxDate);
  const parsedSelectedDate = useParsedDate(selectedDateKey);
  const parsedInitialVisibleDate = useParsedDate(initialVisibleDateKey);
  const parsedMinDate = useParsedDate(minDateKey);
  const parsedMaxDate = useParsedDate(maxDateKey);
  const disabledDateKeySet = useMemo(
    () => new Set(disabledDateKeys ?? []),
    [disabledDateKeys],
  );
  const onPendingDateChangeRef = useRef(onPendingDateChange);
  onPendingDateChangeRef.current = onPendingDateChange;
  const yearScrollRef = React.useRef<ScrollView>(null);
  const [calendarMonth, setCalendarMonth] = useState(() =>
    startOfMonth(parsedSelectedDate ?? parsedInitialVisibleDate ?? new Date()),
  );
  const [selectorMode, setSelectorMode] = useState<CalendarSelectorMode>(null);
  const [pendingDateKey, setPendingDateKey] = useState<string | null>(selectedDateKey);

  const clampMonthToBounds = (value: Date) => {
    const nextMonth = startOfMonth(value);

    if (parsedMinDate && compareMonths(nextMonth, startOfMonth(parsedMinDate)) < 0) {
      return startOfMonth(parsedMinDate);
    }

    if (parsedMaxDate && compareMonths(nextMonth, startOfMonth(parsedMaxDate)) > 0) {
      return startOfMonth(parsedMaxDate);
    }

    return nextMonth;
  };

  useEffect(() => {
    if (!isActive) {
      setSelectorMode(null);
      return;
    }

    const nextSelectedDate = selectedDateKey
      ? parseLocalDate(selectedDateKey)
      : null;
    const nextInitialVisibleDate = parseLocalDate(initialVisibleDateKey) ?? null;
    const nextMonth = startOfMonth(nextSelectedDate ?? nextInitialVisibleDate ?? new Date());

    setCalendarMonth((currentMonth) => (
      compareMonths(currentMonth, nextMonth) === 0
        ? currentMonth
        : nextMonth
    ));
    setPendingDateKey(selectedDateKey);
  }, [initialVisibleDateKey, isActive, selectedDateKey]);

  useEffect(() => {
    if (!isActive || !requireConfirmation) {
      return;
    }

    const nextPendingDate = pendingDateKey ? parseLocalDate(pendingDateKey) : null;
    onPendingDateChangeRef.current?.(nextPendingDate);
  }, [isActive, pendingDateKey, requireConfirmation]);

  const yearOptions = useMemo(() => {
    const currentYear = calendarMonth.getFullYear();
    const minYear = parsedMinDate?.getFullYear();
    const maxYear = parsedMaxDate?.getFullYear();
    const startYear = minYear ?? (
      maxYear !== undefined ? maxYear - DEFAULT_YEAR_RANGE : currentYear - 10
    );
    const endYear = maxYear ?? (
      minYear !== undefined ? minYear + DEFAULT_YEAR_RANGE : currentYear + 10
    );

    return Array.from(
      { length: Math.max(0, endYear - startYear + 1) },
      (_, index) => endYear - index,
    );
  }, [calendarMonth, parsedMaxDate, parsedMinDate]);

  useEffect(() => {
    if (selectorMode !== 'year') {
      return undefined;
    }

    const selectedYearIndex = yearOptions.indexOf(calendarMonth.getFullYear());
    if (selectedYearIndex < 0) {
      return undefined;
    }

    const timer = setTimeout(() => {
      const rowIndex = Math.floor(selectedYearIndex / YEAR_GRID_COLUMNS);
      yearScrollRef.current?.scrollTo({
        y: Math.max(0, (rowIndex - 2) * YEAR_ROW_HEIGHT),
        animated: false,
      });
    }, 80);

    return () => clearTimeout(timer);
  }, [calendarMonth, selectorMode, yearOptions]);

  const calendarDays = useMemo<CalendarDay[]>(() => {
    const monthStart = startOfMonth(calendarMonth);
    const monthEnd = endOfMonth(calendarMonth);
    const gridStart = new Date(monthStart);
    gridStart.setDate(monthStart.getDate() - monthStart.getDay());
    const gridEnd = new Date(monthEnd);
    gridEnd.setDate(monthEnd.getDate() + (6 - monthEnd.getDay()));
    const totalDays = Math.round(
      (gridEnd.getTime() - gridStart.getTime()) / (24 * 60 * 60 * 1000),
    ) + 1;

    return Array.from({ length: totalDays }, (_, index) => {
      const date = new Date(gridStart);
      date.setDate(gridStart.getDate() + index);
      date.setHours(12, 0, 0, 0);
      const dateKey = toLocalDateKey(date) ?? `${date.getTime()}`;

      const disabled = Boolean(
        (parsedMinDate && compareDays(date, parsedMinDate) < 0) ||
        (parsedMaxDate && compareDays(date, parsedMaxDate) > 0) ||
        disabledDateKeySet.has(dateKey),
      );

      return {
        key: dateKey,
        date,
        label: `${date.getDate()}`,
        inCurrentMonth: date.getMonth() === monthStart.getMonth(),
        disabled,
      };
    });
  }, [calendarMonth, disabledDateKeySet, parsedMaxDate, parsedMinDate]);

  const canGoToPreviousMonth = !parsedMinDate ||
    compareMonths(calendarMonth, startOfMonth(parsedMinDate)) > 0;
  const canGoToNextMonth = !parsedMaxDate ||
    compareMonths(calendarMonth, startOfMonth(parsedMaxDate)) < 0;
  const currentMonthLabel = formatLocalDate(calendarMonth, { month: 'long' });
  const currentYearLabel = `${calendarMonth.getFullYear()}`;

  const toggleSelectorMode = (nextMode: Exclude<CalendarSelectorMode, null>) => {
    setSelectorMode((currentMode) => currentMode === nextMode ? null : nextMode);
  };

  const isMonthDisabled = (monthIndex: number) => {
    const candidateMonth = startOfMonth(
      new Date(calendarMonth.getFullYear(), monthIndex, 1, 12, 0, 0, 0),
    );

    return Boolean(
      (parsedMinDate && compareMonths(candidateMonth, startOfMonth(parsedMinDate)) < 0) ||
      (parsedMaxDate && compareMonths(candidateMonth, startOfMonth(parsedMaxDate)) > 0),
    );
  };

  const handleMonthSelect = (monthIndex: number) => {
    setCalendarMonth(clampMonthToBounds(
      new Date(calendarMonth.getFullYear(), monthIndex, 1, 12, 0, 0, 0),
    ));
    setSelectorMode(null);
  };

  const handleYearSelect = (year: number) => {
    setCalendarMonth(clampMonthToBounds(
      new Date(year, calendarMonth.getMonth(), 1, 12, 0, 0, 0),
    ));
    setSelectorMode('month');
  };

  const handleDayPress = (date: Date) => {
    const dateKey = toLocalDateKey(date);
    if (!dateKey) {
      return;
    }

    if (requireConfirmation) {
      setPendingDateKey(dateKey);
      return;
    }

    onSelect(date);
  };

  const activeDateKey = requireConfirmation ? pendingDateKey : selectedDateKey;

  return (
    <>
      <View style={styles.monthHeader}>
        <Pressable
          onPress={() => {
            setSelectorMode(null);
            setCalendarMonth((currentDate) => addMonths(currentDate, -1));
          }}
          disabled={!canGoToPreviousMonth}
          style={[
            styles.monthNav,
            !canGoToPreviousMonth ? styles.monthNavDisabled : null,
          ]}
        >
          <Ionicons name="chevron-back-outline" size={20} color={aurora.muted} />
        </Pressable>

        <View style={styles.monthSelectorGroup}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Seleccionar mes"
            onPress={() => toggleSelectorMode('month')}
            style={[
              styles.monthSelectorButton,
              selectorMode === 'month' ? styles.monthSelectorButtonActive : null,
            ]}
          >
            <Text
              style={[
                styles.monthSelectorText,
                selectorMode === 'month' ? styles.monthSelectorTextActive : null,
              ]}
            >
              {currentMonthLabel}
            </Text>
            <Ionicons
              name={selectorMode === 'month' ? 'chevron-up-outline' : 'chevron-down-outline'}
              size={16}
              color={selectorMode === 'month' ? aurora.onTone : aurora.muted}
            />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Seleccionar año"
            onPress={() => toggleSelectorMode('year')}
            style={[
              styles.yearSelectorButton,
              selectorMode === 'year' ? styles.monthSelectorButtonActive : null,
            ]}
          >
            <Text
              style={[
                styles.yearSelectorText,
                selectorMode === 'year' ? styles.monthSelectorTextActive : null,
              ]}
            >
              {currentYearLabel}
            </Text>
            <Ionicons
              name={selectorMode === 'year' ? 'chevron-up-outline' : 'chevron-down-outline'}
              size={16}
              color={selectorMode === 'year' ? aurora.onTone : aurora.muted}
            />
          </Pressable>
        </View>

        <Pressable
          onPress={() => {
            setSelectorMode(null);
            setCalendarMonth((currentDate) => addMonths(currentDate, 1));
          }}
          disabled={!canGoToNextMonth}
          style={[
            styles.monthNav,
            !canGoToNextMonth ? styles.monthNavDisabled : null,
          ]}
        >
          <Ionicons name="chevron-forward-outline" size={20} color={aurora.muted} />
        </Pressable>
      </View>

      {selectorMode ? (
        <View style={styles.selectorPanel}>
          {selectorMode === 'month' ? (
            <View style={styles.monthGrid}>
              {MONTH_OPTIONS.map((month) => {
                const isSelected = month.value === calendarMonth.getMonth();
                const disabled = isMonthDisabled(month.value);

                return (
                  <Pressable
                    key={month.value}
                    disabled={disabled}
                    onPress={() => handleMonthSelect(month.value)}
                    style={[
                      styles.monthOption,
                      isSelected ? styles.selectorOptionActive : null,
                      disabled ? styles.selectorOptionDisabled : null,
                    ]}
                  >
                    <Text
                      style={[
                        styles.monthOptionText,
                        isSelected ? styles.selectorOptionTextActive : null,
                        disabled ? styles.selectorOptionTextDisabled : null,
                      ]}
                    >
                      {month.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <ScrollView
              ref={yearScrollRef}
              style={styles.yearScroll}
              contentContainerStyle={styles.yearGrid}
              showsVerticalScrollIndicator
            >
              {yearOptions.map((year) => {
                const isSelected = year === calendarMonth.getFullYear();

                return (
                  <Pressable
                    key={year}
                    onPress={() => handleYearSelect(year)}
                    style={[
                      styles.yearOption,
                      isSelected ? styles.selectorOptionActive : null,
                    ]}
                  >
                    <Text
                      style={[
                        styles.yearOptionText,
                        isSelected ? styles.selectorOptionTextActive : null,
                      ]}
                    >
                      {year}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
        </View>
      ) : (
        <>
          <View style={styles.weekdaysRow}>
            {WEEKDAY_LABELS.map((weekday) => (
              <Text key={weekday} style={styles.weekday}>
                {weekday}
              </Text>
            ))}
          </View>

          <View style={styles.grid}>
            {calendarDays.map((day) => {
              const isSelected = activeDateKey === toLocalDateKey(day.date);

              return (
                <Pressable
                  key={day.key}
                  disabled={day.disabled}
                  onPress={() => handleDayPress(day.date)}
                  style={[
                    styles.day,
                    day.disabled ? styles.dayDisabled : null,
                  ]}
                >
                  <View
                    style={[
                      styles.dayInner,
                      !day.inCurrentMonth ? styles.dayOutsideMonth : null,
                      isSelected ? styles.daySelected : null,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayText,
                        !day.inCurrentMonth ? styles.dayTextOutsideMonth : null,
                        day.disabled ? styles.dayTextDisabled : null,
                        isSelected ? styles.dayTextSelected : null,
                      ]}
                    >
                      {day.label}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </>
      )}
    </>
  );
};

interface BirthdateWizardPanelProps {
  selectedDate?: CalendarDateInput;
  initialVisibleDate?: CalendarDateInput;
  minDate?: CalendarDateInput;
  maxDate?: CalendarDateInput;
  isActive?: boolean;
  onPendingDateChange: (date: Date | null) => void;
}

const BirthdateWizardPanel: React.FC<BirthdateWizardPanelProps> = ({
  selectedDate,
  initialVisibleDate,
  minDate,
  maxDate,
  isActive = true,
  onPendingDateChange,
}) => {
  const { theme } = useAppTheme();
  const selectedDateKey = toLocalDateKey(selectedDate);
  const initialVisibleDateKey = toLocalDateKey(initialVisibleDate);
  const minDateKey = toLocalDateKey(minDate);
  const maxDateKey = toLocalDateKey(maxDate);
  const parsedSelectedDate = useParsedDate(selectedDateKey);
  const parsedInitialVisibleDate = useParsedDate(initialVisibleDateKey);
  const parsedMinDate = useParsedDate(minDateKey);
  const parsedMaxDate = useParsedDate(maxDateKey);
  const onPendingDateChangeRef = useRef(onPendingDateChange);
  onPendingDateChangeRef.current = onPendingDateChange;

  const defaultBirthdate = useMemo(
    () => getDefaultBirthdate(parsedSelectedDate, parsedInitialVisibleDate, parsedMaxDate),
    [parsedInitialVisibleDate, parsedMaxDate, parsedSelectedDate],
  );

  const [draftYear, setDraftYear] = useState(defaultBirthdate.getFullYear());
  const [draftMonth, setDraftMonth] = useState(defaultBirthdate.getMonth());
  const [draftDay, setDraftDay] = useState(defaultBirthdate.getDate());

  const resetDraft = useCallback(() => {
    const nextDate = getDefaultBirthdate(
      selectedDateKey ? parseLocalDate(selectedDateKey) : null,
      parsedInitialVisibleDate,
      parsedMaxDate,
    );

    setDraftYear(nextDate.getFullYear());
    setDraftMonth(nextDate.getMonth());
    setDraftDay(nextDate.getDate());
  }, [parsedInitialVisibleDate, parsedMaxDate, selectedDateKey]);

  useEffect(() => {
    if (!isActive) {
      return;
    }

    resetDraft();
  }, [isActive, initialVisibleDateKey, resetDraft, selectedDateKey]);

  const lastPendingDateKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isActive) {
      if (lastPendingDateKeyRef.current !== null) {
        lastPendingDateKeyRef.current = null;
        onPendingDateChangeRef.current(null);
      }
      return;
    }

    const pendingDate = new Date(draftYear, draftMonth, draftDay, 12, 0, 0, 0);
    const pendingDateKey = toLocalDateKey(pendingDate);
    const isDisabled = Boolean(
      !pendingDateKey ||
      (parsedMinDate && compareDays(pendingDate, parsedMinDate) < 0) ||
      (parsedMaxDate && compareDays(pendingDate, parsedMaxDate) > 0),
    );
    const nextPendingDateKey = isDisabled ? null : pendingDateKey;

    if (lastPendingDateKeyRef.current === nextPendingDateKey) {
      return;
    }

    lastPendingDateKeyRef.current = nextPendingDateKey;
    onPendingDateChangeRef.current(
      nextPendingDateKey ? parseLocalDate(nextPendingDateKey) : null,
    );
  }, [
    draftDay,
    draftMonth,
    draftYear,
    isActive,
    maxDateKey,
    minDateKey,
    parsedMaxDate,
    parsedMinDate,
  ]);

  return (
    <BirthdateWheelPicker
      year={draftYear}
      month={draftMonth}
      day={draftDay}
      minDateKey={minDateKey}
      maxDateKey={maxDateKey}
      onChange={({ year, month, day }) => {
        setDraftYear(year);
        setDraftMonth(month);
        setDraftDay(day);
      }}
      theme={theme}
    />
  );
};

export const CalendarDatePickerModal: React.FC<CalendarDatePickerModalProps> = ({
  visible,
  title,
  subtitle,
  pickerFlow = 'default',
  requireConfirmation = false,
  onClose,
  onSelect,
  ...panelProps
}) => {
  const styles = useThemedStyles(createStyles);
  const aurora = useAurora();
  const insets = useSafeAreaInsets();
  const [pendingDate, setPendingDate] = useState<Date | null>(null);
  const usesBirthdateFlow = pickerFlow === 'birthdate';
  const needsConfirmation = usesBirthdateFlow || requireConfirmation;
  const selectedDateInput = panelProps.selectedDate;
  const parsedChosenDate =
    typeof selectedDateInput === 'string' || selectedDateInput instanceof Date
      ? parseLocalDate(toLocalDateKey(selectedDateInput) ?? '')
      : null;
  const chosenLabel = parsedChosenDate
    ? formatLocalDate(parsedChosenDate, { day: 'numeric', month: 'short' })
    : null;

  const handlePendingDateChange = useCallback((date: Date | null) => {
    setPendingDate((current) => {
      const nextKey = date ? toLocalDateKey(date) : null;
      const currentKey = current ? toLocalDateKey(current) : null;

      if (nextKey === currentKey) {
        return current;
      }

      return date;
    });
  }, []);

  useEffect(() => {
    if (!visible) {
      setPendingDate(null);
    }
  }, [visible]);

  const handleConfirm = () => {
    if (!pendingDate) {
      return;
    }

    onSelect(pendingDate);
  };

  const resolvedSubtitle = subtitle ?? (
    usesBirthdateFlow
      ? 'Desliza día, mes y año para elegir tu fecha de nacimiento.'
      : requireConfirmation
        ? 'Selecciona un día y confirma para guardar la fecha.'
        : null
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay} pointerEvents="box-none">
        <Pressable style={styles.backdrop} onPress={onClose} />

        <View style={[styles.card, { paddingBottom: Math.max(insets.bottom, 10) + 16 }]}>
          <View style={styles.grabber} />
          <View style={styles.header}>
            <View style={styles.headerCopy}>
              <Text accessibilityRole="header" style={styles.title}>{title}</Text>
              {resolvedSubtitle ? <Text style={styles.subtitle}>{resolvedSubtitle}</Text> : null}
            </View>

            {chosenLabel ? (
              <View style={[styles.chosenPill, { backgroundColor: aurora.tones.violet.soft }]}>
                <Text style={[styles.chosenPillText, { color: aurora.tones.violet.ink }]}>{chosenLabel}</Text>
              </View>
            ) : (
              <Pressable onPress={onClose} style={styles.closeButton}>
                <Ionicons name="close-outline" size={22} color={aurora.muted} />
              </Pressable>
            )}
          </View>

          {usesBirthdateFlow ? (
            <BirthdateWizardPanel
              {...panelProps}
              isActive={visible}
              onPendingDateChange={handlePendingDateChange}
            />
          ) : (
            <CalendarDatePickerPanel
              {...panelProps}
              isActive={visible}
              requireConfirmation={requireConfirmation}
              onPendingDateChange={handlePendingDateChange}
              onSelect={onSelect}
            />
          )}

          <View style={styles.footer}>
            {needsConfirmation ? (
              <>
                <AuroraButton
                  label="Cancelar"
                  variant="outline"
                  tone="neutral"
                  height={50}
                  onPress={onClose}
                  style={styles.footerButton}
                />
                <AuroraButton
                  label="Confirmar fecha"
                  icon="checkmark"
                  tone="violet"
                  height={50}
                  onPress={handleConfirm}
                  disabled={!pendingDate}
                  style={styles.footerButtonPrimary}
                />
              </>
            ) : (
              <AuroraButton
                label="Cerrar"
                tone="violet"
                height={50}
                onPress={onClose}
                style={styles.footerButtonPrimary}
              />
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const createStyles = (theme: AppTheme) => {
  const t = getAuroraTokens(theme.isDark);
  const violet = t.tones.violet;

  return StyleSheet.create({
    overlay: {
      ...StyleSheet.absoluteFillObject,
      justifyContent: 'flex-end',
      backgroundColor: AURORA_SCRIM,
      zIndex: 30,
    },
    backdrop: {
      ...StyleSheet.absoluteFillObject,
    },
    card: {
      width: '100%',
      alignSelf: 'center',
      paddingTop: 10,
      paddingHorizontal: 18,
      borderTopLeftRadius: 32,
      borderTopRightRadius: 32,
      borderBottomLeftRadius: 0,
      borderBottomRightRadius: 0,
      borderWidth: 1,
      borderColor: t.border,
      backgroundColor: t.surface,
      boxShadow: '0px -30px 60px -30px rgba(8, 7, 26, 0.6)',
    },
    grabber: {
      alignSelf: 'center',
      width: 40,
      height: 5,
      marginBottom: 14,
      borderRadius: 3,
      backgroundColor: t.borderStrong,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 12,
    },
    headerCopy: {
      flex: 1,
      minWidth: 0,
    },
    title: {
      ...auroraFont('extrabold'),
      fontSize: 21,
      lineHeight: 26,
      letterSpacing: -0.2,
      color: t.text,
    },
    subtitle: {
      ...auroraFont('medium'),
      marginTop: 4,
      fontSize: 13,
      lineHeight: 19,
      color: t.muted,
    },
    closeButton: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.surface2,
    },
    chosenPill: {
      alignSelf: 'flex-start',
      height: 32,
      paddingHorizontal: 12,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chosenPillText: {
      ...auroraFont('extrabold'),
      fontSize: 13,
    },
    monthHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      marginTop: 18,
      marginBottom: 14,
    },
    monthNav: {
      width: 44,
      height: 44,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: t.border,
      backgroundColor: t.surface2,
    },
    monthNavDisabled: {
      opacity: 0.35,
    },
    monthSelectorGroup: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    monthSelectorButton: {
      flex: 1,
      minHeight: 38,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: 12,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: t.border,
      backgroundColor: t.surface2,
    },
    yearSelectorButton: {
      minWidth: 76,
      minHeight: 38,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: 12,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: t.border,
      backgroundColor: t.surface2,
    },
    monthSelectorButtonActive: {
      borderColor: violet.line,
      backgroundColor: violet.soft,
    },
    monthSelectorText: {
      ...auroraFont('extrabold'),
      fontSize: 17,
      lineHeight: 21,
      color: t.text,
      textTransform: 'capitalize',
    },
    yearSelectorText: {
      ...auroraFont('extrabold'),
      fontSize: 13,
      lineHeight: 18,
      color: t.text,
    },
    monthSelectorTextActive: {
      color: violet.ink,
    },
    selectorPanel: {
      minHeight: 294,
      justifyContent: 'center',
      borderRadius: 22,
      borderWidth: 1,
      borderColor: t.border,
      backgroundColor: t.surface2,
      padding: 10,
    },
    monthGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    monthOption: {
      width: '30.9%',
      minHeight: 46,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 14,
      borderWidth: 1,
      borderColor: t.border,
      backgroundColor: t.surface,
    },
    monthOptionText: {
      ...auroraFont('bold'),
      fontSize: 13,
      color: t.text,
      textTransform: 'capitalize',
    },
    yearScroll: {
      maxHeight: 240,
    },
    yearGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      width: '100%',
    },
    yearOption: {
      width: '22.5%',
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 999,
      borderWidth: 1,
      borderColor: t.border,
      backgroundColor: t.surface,
    },
    yearOptionText: {
      ...auroraFont('bold'),
      fontSize: 13,
      color: t.text,
    },
    selectorOptionActive: {
      borderColor: violet.tone,
      backgroundColor: violet.soft,
    },
    selectorOptionDisabled: {
      opacity: 0.35,
    },
    selectorOptionTextActive: {
      color: violet.ink,
    },
    selectorOptionTextDisabled: {
      color: t.faint,
    },
    weekdaysRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginTop: 14,
      marginBottom: 6,
    },
    weekday: {
      width: '14.2857%',
      textAlign: 'center',
      ...auroraFont('extrabold'),
      fontSize: 11.5,
      color: t.faint,
    },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      flexGrow: 1,
      alignContent: 'space-between',
      rowGap: 4,
    },
    day: {
      width: '14.2857%',
      minHeight: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dayDisabled: {
      opacity: 0.3,
    },
    dayInner: {
      width: 38,
      height: 38,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    dayOutsideMonth: {
      backgroundColor: t.surface2,
    },
    daySelected: {
      backgroundColor: violet.tone,
      borderRadius: 12,
    },
    dayText: {
      ...auroraFont('bold'),
      fontSize: 15,
      color: t.text,
    },
    dayTextOutsideMonth: {
      color: t.faint,
    },
    dayTextDisabled: {
      color: t.faint,
    },
    dayTextSelected: {
      color: t.onTone,
    },
    footer: {
      marginTop: 20,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    footerButton: {
      flex: 1,
    },
    footerButtonPrimary: {
      flex: 1.5,
    },
  });
};

export default CalendarDatePickerModal;
