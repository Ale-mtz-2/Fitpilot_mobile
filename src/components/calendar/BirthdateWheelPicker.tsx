import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { formatLocalDate } from '../../utils/date';
import type { AppTheme } from '../../theme';
import { auroraFont, useAurora } from '../../theme/aurora';
import { buildBirthYearOptions } from './BirthdateYearPicker';
import {
  WHEEL_ITEM_HEIGHT,
  WHEEL_VISIBLE_ROWS,
  WheelPickerColumn,
  type WheelPickerItem,
} from './WheelPickerColumn';

const WHEEL_PADDING_ROWS = Math.floor(WHEEL_VISIBLE_ROWS / 2);

const MONTH_ITEMS: WheelPickerItem<number>[] = Array.from({ length: 12 }, (_, monthIndex) => ({
  value: monthIndex,
  label: formatLocalDate(new Date(2020, monthIndex, 1, 12, 0, 0, 0), {
    month: 'long',
  }),
}));

const getDaysInMonth = (year: number, month: number) =>
  new Date(year, month + 1, 0).getDate();

const clampDay = (year: number, month: number, day: number) =>
  Math.min(day, getDaysInMonth(year, month));

interface BirthdateWheelPickerProps {
  year: number;
  month: number;
  day: number;
  minDateKey: string | null;
  maxDateKey: string | null;
  onChange: (next: { year: number; month: number; day: number }) => void;
  theme: AppTheme;
}

export const BirthdateWheelPicker: React.FC<BirthdateWheelPickerProps> = ({
  year,
  month,
  day,
  minDateKey,
  maxDateKey,
  onChange,
  theme,
}) => {
  const aurora = useAurora();
  const violet = aurora.tones.violet;
  const yearItems = useMemo(() => {
    const years = buildBirthYearOptions(minDateKey, maxDateKey).reverse();

    return years.map((value) => ({
      value,
      label: `${value}`,
    }));
  }, [maxDateKey, minDateKey]);

  const dayItems = useMemo(() => {
    const totalDays = getDaysInMonth(year, month);

    return Array.from({ length: totalDays }, (_, index) => {
      const value = index + 1;

      return {
        value,
        label: `${value}`,
      };
    });
  }, [month, year]);

  const safeDay = clampDay(year, month, day);

  const handleYearChange = (nextYear: number) => {
    const nextDay = clampDay(nextYear, month, safeDay);
    onChange({ year: nextYear, month, day: nextDay });
  };

  const handleMonthChange = (nextMonth: number) => {
    const nextDay = clampDay(year, nextMonth, safeDay);
    onChange({ year, month: nextMonth, day: nextDay });
  };

  const handleDayChange = (nextDay: number) => {
    onChange({ year, month, day: nextDay });
  };

  const previewLabel = formatLocalDate(new Date(year, month, safeDay, 12, 0, 0, 0), {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const fadeTopColors: [string, string] = [`${aurora.surface2}00`, aurora.surface2];
  const fadeBottomColors: [string, string] = [aurora.surface2, `${aurora.surface2}00`];

  return (
    <View style={styles.container}>
      <Text style={[styles.hint, { color: aurora.faint }]}>
        Gira día, mes y año para elegir tu fecha de nacimiento
      </Text>

      <View
        style={[
          styles.wheelFrame,
          {
            borderColor: aurora.border,
            backgroundColor: aurora.surface2,
          },
        ]}
      >
        <View
          pointerEvents="none"
          style={[
            styles.selectionBand,
            {
              backgroundColor: aurora.surface,
              borderColor: violet.line,
              boxShadow: `0px 10px 20px -14px ${violet.tone}`,
            },
          ]}
        />

        <View style={styles.columns}>
          <WheelPickerColumn
            items={dayItems}
            selectedValue={safeDay}
            onValueChange={handleDayChange}
            theme={theme}
            style={styles.dayColumn}
          />
          <WheelPickerColumn
            items={MONTH_ITEMS}
            selectedValue={month}
            onValueChange={handleMonthChange}
            theme={theme}
            style={styles.monthColumn}
          />
          <WheelPickerColumn
            items={yearItems}
            selectedValue={year}
            onValueChange={handleYearChange}
            theme={theme}
            style={styles.yearColumn}
          />
        </View>

        <LinearGradient
          pointerEvents="none"
          colors={fadeTopColors}
          style={styles.fadeTop}
        />
        <LinearGradient
          pointerEvents="none"
          colors={fadeBottomColors}
          style={styles.fadeBottom}
        />
      </View>

      <View
        style={[
          styles.preview,
          {
            borderColor: aurora.border,
            backgroundColor: aurora.surface2,
          },
        ]}
      >
        <Text style={[styles.previewLabel, { color: aurora.faint }]}>
          Fecha seleccionada
        </Text>
        <Text style={[styles.previewValue, { color: aurora.text }]}>
          {previewLabel}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: 10,
  },
  hint: {
    ...auroraFont('medium'),
    fontSize: 12.5,
    lineHeight: 19,
    textAlign: 'center',
  },
  wheelFrame: {
    position: 'relative',
    borderRadius: 22,
    borderWidth: 1,
    overflow: 'hidden',
    minHeight: WHEEL_ITEM_HEIGHT * WHEEL_VISIBLE_ROWS,
  },
  selectionBand: {
    position: 'absolute',
    left: 6,
    right: 6,
    top: WHEEL_PADDING_ROWS * WHEEL_ITEM_HEIGHT,
    height: WHEEL_ITEM_HEIGHT,
    borderRadius: 15,
    borderWidth: 1.5,
    zIndex: 2,
  },
  columns: {
    flexDirection: 'row',
    zIndex: 1,
  },
  monthColumn: {
    flex: 1.6,
  },
  dayColumn: {
    flex: 1,
  },
  yearColumn: {
    flex: 1.2,
  },
  fadeTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: WHEEL_ITEM_HEIGHT * 1.6,
    zIndex: 3,
  },
  fadeBottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: WHEEL_ITEM_HEIGHT * 1.6,
    zIndex: 3,
  },
  preview: {
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 3,
  },
  previewLabel: {
    ...auroraFont('extrabold'),
    fontSize: 10.5,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  previewValue: {
    ...auroraFont('extrabold'),
    fontSize: 15,
    textTransform: 'capitalize',
  },
});
