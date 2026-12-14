import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AuroraButton,
  AuroraCallout,
  AuroraChip,
  AuroraDateField,
  AuroraSectionCard,
  AuroraSectionLabel,
  AuroraSheet,
  AuroraSheetFooter,
  AuroraSheetHeader,
  AuroraTextField,
  IconBadge,
} from '../aurora';
import { CalendarDatePickerModal } from '../calendar';
import {
  BASE_MEASUREMENT_FIELDS,
  BIOIMPEDANCE_SECTIONS,
  MEASUREMENT_FIELD_LABELS,
  MEASUREMENT_NUMERIC_FORM_KEYS,
  PERIMETER_SECTIONS,
  type MeasurementNumericFormKey,
} from '../../constants/measurements';
import type {
  CreateOwnMeasurementPayload,
  MeasurementHistoryItem,
} from '../../types';
import {
  formatMeasurementNumber,
  getMeasurementDisplayDate,
  getTodayDateInput,
  isValidMeasurementDateInput,
  parseMeasurementNumber,
} from '../../utils/measurements';
import {
  formatLocalDate,
  toLocalDateKey,
} from '../../utils/date';
import {
  convertMeasurementInputToMetricValue,
  convertMeasurementUnitValue,
  getMeasurementDisplayUnit,
} from '../../utils/measurementUnits';
import { auroraFont, useAurora } from '../../theme/aurora';
import { useMeasurementPreferenceStore } from '../../store/measurementPreferenceStore';

type MeasurementFormState = Record<MeasurementNumericFormKey, string> & {
  date: string;
  notes: string;
};

type MeasurementFormErrors = Partial<Record<keyof MeasurementFormState | 'form', string>>;

interface MeasurementFormModalProps {
  visible: boolean;
  isSubmitting: boolean;
  initialMeasurement?: MeasurementHistoryItem | null;
  /** The last saved record, whose values each field shows as a hint while adding a new one. */
  referenceMeasurement?: MeasurementHistoryItem | null;
  defaultHeightCm?: string | null;
  submissionError?: string | null;
  onClearSubmissionError?: () => void;
  onClose: () => void;
  onSubmit: (payload: CreateOwnMeasurementPayload) => Promise<void>;
}

const createBlankFormState = (): MeasurementFormState => {
  const numericFields = Object.fromEntries(
    MEASUREMENT_NUMERIC_FORM_KEYS.map((fieldKey) => [fieldKey, '']),
  ) as Record<MeasurementNumericFormKey, string>;

  return {
    ...numericFields,
    date: getTodayDateInput(),
    notes: '',
  };
};

const formatFieldValueForForm = (
  value: unknown,
  fieldKey: MeasurementNumericFormKey,
  measurementPreference: ReturnType<
    typeof useMeasurementPreferenceStore.getState
  >['preference'],
) => {
  const parsedValue = parseMeasurementNumber(value);

  if (parsedValue === null) {
    return '';
  }

  const convertedValue = convertMeasurementUnitValue(
    parsedValue,
    FIELD_CONFIG_BY_KEY[fieldKey]?.unit,
    measurementPreference,
  );

  return formatMeasurementNumber(
    convertedValue.value,
    convertedValue.unit === '%' ? 1 : 2,
  );
};

const hasAdvancedPerimeterValues = (measurement?: MeasurementHistoryItem | null) =>
  PERIMETER_SECTIONS.some((section) =>
    section.fields.some(
      (field) =>
        field.advanced &&
        parseMeasurementNumber(measurement?.[field.key]) !== null,
    ),
  );

const createInitialFormState = ({
  measurement,
  defaultHeightCm,
  measurementPreference,
}: {
  measurement?: MeasurementHistoryItem | null;
  defaultHeightCm?: string | null;
  measurementPreference: ReturnType<
    typeof useMeasurementPreferenceStore.getState
  >['preference'];
}): MeasurementFormState => {
  const initialState = createBlankFormState();

  if (!measurement) {
    if (parseMeasurementNumber(defaultHeightCm) !== null) {
      initialState.height_cm = formatFieldValueForForm(
        defaultHeightCm,
        'height_cm',
        measurementPreference,
      );
    }

    return initialState;
  }

  const measurementDate = getMeasurementDisplayDate(measurement);
  initialState.date = measurementDate?.slice(0, 10) ?? getTodayDateInput();
  initialState.notes = measurement.notes?.trim() ?? '';

  MEASUREMENT_NUMERIC_FORM_KEYS.forEach((fieldKey) => {
    initialState[fieldKey] = formatFieldValueForForm(
      measurement[fieldKey],
      fieldKey,
      measurementPreference,
    );
  });

  return initialState;
};

const isIntegerField = (fieldKey: MeasurementNumericFormKey) =>
  fieldKey === 'metabolic_age';

const FIELD_CONFIG_BY_KEY = Object.fromEntries(
  [
    ...BASE_MEASUREMENT_FIELDS,
    ...BIOIMPEDANCE_SECTIONS.flatMap((section) => section.fields),
    ...PERIMETER_SECTIONS.flatMap((section) => section.fields),
  ].map((field) => [field.key, field]),
) as Record<
  MeasurementNumericFormKey,
  {
    key: MeasurementNumericFormKey;
    label: string;
    placeholder?: string;
    unit?: string;
  }
>;

type FormSectionKey = 'base' | 'composition' | 'perimeters' | 'notes';

const FORM_SECTIONS: { key: FormSectionKey; label: string }[] = [
  { key: 'base', label: 'Datos base' },
  { key: 'composition', label: 'Composición' },
  { key: 'perimeters', label: 'Perímetros' },
  { key: 'notes', label: 'Notas' },
];

type FormField = { key: MeasurementNumericFormKey; label: string; placeholder?: string; unit?: string };

export const MeasurementFormModal: React.FC<MeasurementFormModalProps> = ({
  visible,
  isSubmitting,
  initialMeasurement,
  referenceMeasurement = null,
  defaultHeightCm,
  submissionError = null,
  onClearSubmissionError,
  onClose,
  onSubmit,
}) => {
  const aurora = useAurora();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView>(null);
  const sectionOffsets = useRef<Partial<Record<FormSectionKey, number>>>({});
  const [activeSection, setActiveSection] = useState<FormSectionKey>('base');
  const measurementPreference = useMeasurementPreferenceStore((state) => state.preference);
  const initializeMeasurementPreference = useMeasurementPreferenceStore((state) => state.initialize);
  const [formState, setFormState] = useState<MeasurementFormState>(
    createBlankFormState(),
  );
  const [errors, setErrors] = useState<MeasurementFormErrors>({});
  const [isDatePickerVisible, setIsDatePickerVisible] = useState(false);
  const [showBilateralPerimeters, setShowBilateralPerimeters] = useState(false);
  const isEditing = Boolean(initialMeasurement);

  useEffect(() => {
    void initializeMeasurementPreference();
  }, [initializeMeasurementPreference]);

  useEffect(() => {
    if (!visible) {
      setFormState(createBlankFormState());
      setErrors({});
      setIsDatePickerVisible(false);
      setShowBilateralPerimeters(false);
      setActiveSection('base');
      sectionOffsets.current = {};
      return;
    }

    setFormState(
      createInitialFormState({
        measurement: initialMeasurement,
        defaultHeightCm,
        measurementPreference,
      }),
    );
    setErrors({});
    setShowBilateralPerimeters(hasAdvancedPerimeterValues(initialMeasurement));
  }, [
    defaultHeightCm,
    initialMeasurement,
    measurementPreference,
    visible,
  ]);

  const handleChangeField = (fieldKey: keyof MeasurementFormState, value: string) => {
    onClearSubmissionError?.();
    setFormState((currentState) => ({
      ...currentState,
      [fieldKey]: value,
    }));
    setErrors((currentErrors) => {
      if (!currentErrors[fieldKey] && !currentErrors.form) {
        return currentErrors;
      }

      const nextErrors = { ...currentErrors };
      delete nextErrors[fieldKey];
      delete nextErrors.form;
      return nextErrors;
    });
  };

  const payload = useMemo(() => {
    const nextPayload: CreateOwnMeasurementPayload = {
      date: formState.date.trim(),
    };

    if (formState.notes.trim()) {
      nextPayload.notes = formState.notes.trim();
    }

    MEASUREMENT_NUMERIC_FORM_KEYS.forEach((fieldKey) => {
      const parsedValue = parseMeasurementNumber(formState[fieldKey]);
      const fieldUnit = FIELD_CONFIG_BY_KEY[fieldKey]?.unit;

      if (parsedValue !== null) {
        const normalizedValue = convertMeasurementInputToMetricValue(
          parsedValue,
          fieldUnit,
          measurementPreference,
        );

        nextPayload[fieldKey] = isIntegerField(fieldKey)
          ? Math.round(normalizedValue)
          : normalizedValue;
      }
    });

    return nextPayload;
  }, [formState, measurementPreference]);

  const handleSubmit = async () => {
    onClearSubmissionError?.();

    const nextErrors: MeasurementFormErrors = {};

    if (!isValidMeasurementDateInput(formState.date.trim())) {
      nextErrors.date = 'Elige una fecha válida.';
    }

    const invalidField = MEASUREMENT_NUMERIC_FORM_KEYS.find((fieldKey) => {
      const rawValue = formState[fieldKey].trim();
      return rawValue.length > 0 && parseMeasurementNumber(rawValue) === null;
    });

    if (invalidField) {
      nextErrors[invalidField] =
        `Verifica el valor de ${MEASUREMENT_FIELD_LABELS[invalidField]}.`;
    }

    const hasAnyMeasurementValue = MEASUREMENT_NUMERIC_FORM_KEYS.some(
      (fieldKey) => payload[fieldKey] !== undefined,
    );

    if (!hasAnyMeasurementValue) {
      nextErrors.form =
        'Captura al menos una medida además de la fecha para guardar el registro.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    await onSubmit(payload);
  };

  const handleDateSelect = (date: Date) => {
    const nextDateKey = toLocalDateKey(date);
    if (nextDateKey) {
      handleChangeField('date', nextDateKey);
    }
    setIsDatePickerVisible(false);
  };

  const getFieldPlaceholder = (field: { placeholder?: string; unit?: string }) => {
    if (!field.placeholder) {
      return undefined;
    }

    const numericPlaceholder = parseMeasurementNumber(field.placeholder);

    if (numericPlaceholder === null) {
      return field.placeholder;
    }

    const convertedValue = convertMeasurementUnitValue(
      numericPlaceholder,
      field.unit,
      measurementPreference,
    );

    return formatMeasurementNumber(
      convertedValue.value,
      convertedValue.unit === '%' ? 1 : 1,
      field.placeholder,
    );
  };

  const visiblePerimeterSections = useMemo(
    () =>
      PERIMETER_SECTIONS.map((section) => ({
        ...section,
        fields: section.fields.filter(
          (field) => showBilateralPerimeters || !field.advanced,
        ),
      })),
    [showBilateralPerimeters],
  );

  const selectedDateLabel =
    formatLocalDate(formState.date, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }) || formState.date;

  const getFieldHint = (field: FormField) => {
    if (isEditing || !referenceMeasurement) {
      return null;
    }
    const value = formatFieldValueForForm(referenceMeasurement[field.key], field.key, measurementPreference);
    if (!value) {
      return null;
    }
    const unit = getMeasurementDisplayUnit(field.unit, measurementPreference);
    return `Última: ${value}${unit ? ` ${unit}` : ''}`;
  };

  const filledCount = MEASUREMENT_NUMERIC_FORM_KEYS.filter(
    (fieldKey) => formState[fieldKey].trim().length > 0,
  ).length;

  const renderField = (field: FormField) => (
    <AuroraTextField
      key={field.key}
      label={field.label}
      unit={getMeasurementDisplayUnit(field.unit, measurementPreference)}
      value={formState[field.key]}
      onChangeText={(value) => handleChangeField(field.key, value)}
      placeholder={getFieldPlaceholder(field)}
      keyboardType="decimal-pad"
      hint={getFieldHint(field)}
      error={errors[field.key]}
      style={styles.gridItem}
    />
  );

  const rememberSection = (key: FormSectionKey) => (event: { nativeEvent: { layout: { y: number } } }) => {
    sectionOffsets.current[key] = event.nativeEvent.layout.y;
  };

  const jumpToSection = (key: FormSectionKey) => {
    const offset = sectionOffsets.current[key];
    if (offset === undefined) {
      return;
    }
    setActiveSection(key);
    scrollRef.current?.scrollTo({ y: Math.max(offset - 12, 0), animated: true });
  };

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = event.nativeEvent.contentOffset.y + 40;
    let current: FormSectionKey = 'base';
    FORM_SECTIONS.forEach(({ key }) => {
      const offset = sectionOffsets.current[key];
      if (offset !== undefined && y >= offset) {
        current = key;
      }
    });
    if (current !== activeSection) {
      setActiveSection(current);
    }
  };

  const violet = aurora.tones.violet;

  return (
    <>
      <AuroraSheet
        visible={visible}
        onClose={onClose}
        topInset={insets.top + 12}
        backgroundColor={aurora.ground}
        accessibilityLabel={isEditing ? 'Editar medición' : 'Registrar medidas'}
      >
        <View style={[styles.top, { borderBottomColor: aurora.border }]}>
          <AuroraSheetHeader
            title={isEditing ? 'Editar medición' : 'Registrar medidas'}
            subtitle={
              isEditing
                ? 'Actualiza bioimpedancia y perímetros corporales.'
                : 'Bioimpedancia y perímetros corporales.'
            }
            onClose={onClose}
            leading={<IconBadge icon="body-outline" tone="violet" variant="solid" size={44} />}
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
            accessibilityLabel="Secciones del formulario"
          >
            {FORM_SECTIONS.map((section) => {
              const active = section.key === activeSection;
              return (
                <Pressable
                  key={section.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => jumpToSection(section.key)}
                  style={[
                    styles.chip,
                    active
                      ? { backgroundColor: violet.soft, borderColor: violet.line }
                      : { backgroundColor: aurora.surface2, borderColor: aurora.border },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      auroraFont(active ? 'extrabold' : 'bold'),
                      { color: active ? violet.ink : aurora.muted },
                    ]}
                  >
                    {section.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <ScrollView
          ref={scrollRef}
          style={styles.content}
          contentContainerStyle={styles.contentContainer}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          onScroll={handleScroll}
          scrollEventThrottle={48}
        >
          <AuroraSectionCard
            onLayout={rememberSection('base')}
            title="Datos base"
            description="La fecha es obligatoria. Los demás campos son opcionales."
            accessory={
              <AuroraChip
                label={[
                  getMeasurementDisplayUnit('kg', measurementPreference),
                  getMeasurementDisplayUnit('cm', measurementPreference),
                ].join(' · ')}
              />
            }
          >
            <AuroraDateField
              label="Fecha"
              value={selectedDateLabel}
              caption="Toca para cambiar la fecha"
              onPress={() => setIsDatePickerVisible(true)}
              error={errors.date}
              accessibilityLabel={`Seleccionar fecha de medición: ${selectedDateLabel}`}
              style={styles.dateField}
            />
            <View style={styles.grid}>{BASE_MEASUREMENT_FIELDS.map(renderField)}</View>
          </AuroraSectionCard>

          <View onLayout={rememberSection('composition')} style={styles.sectionGroup}>
            {BIOIMPEDANCE_SECTIONS.map((section) => (
              <AuroraSectionCard key={section.title} title={section.title} description={section.description}>
                <View style={styles.grid}>{section.fields.map(renderField)}</View>
              </AuroraSectionCard>
            ))}
          </View>

          <AuroraSectionCard
            onLayout={rememberSection('perimeters')}
            title="Perímetros"
            description="Mide con cinta flexible, sin apretar, por la mañana."
          >
            <AuroraCallout
              tone="violet"
              icon="swap-horizontal-outline"
              title="Perímetros ISAK laterales"
              text={
                showBilateralPerimeters
                  ? 'Capturas el lado derecho y el izquierdo.'
                  : 'Por defecto se mide el lado derecho.'
              }
              accessory={
                <Switch
                  accessibilityLabel="Medición bilateral"
                  value={showBilateralPerimeters}
                  onValueChange={setShowBilateralPerimeters}
                  trackColor={{ false: aurora.surface3, true: violet.tone }}
                  ios_backgroundColor={aurora.surface3}
                  thumbColor="#ffffff"
                />
              }
              style={styles.callout}
            />
            {visiblePerimeterSections.map((section) => (
              <View key={section.title} style={styles.perimeterGroup}>
                <AuroraSectionLabel>{section.title}</AuroraSectionLabel>
                <View style={styles.grid}>{section.fields.map(renderField)}</View>
              </View>
            ))}
          </AuroraSectionCard>

          <AuroraSectionCard
            onLayout={rememberSection('notes')}
            title="Notas"
            description="Contexto que ayude a leer el registro."
          >
            <AuroraTextField
              multiline
              accessibilityLabel="Notas"
              value={formState.notes}
              onChangeText={(value) => handleChangeField('notes', value)}
              placeholder="Ej. medición en ayuno, misma báscula, después del entrenamiento…"
              style={styles.notes}
            />
          </AuroraSectionCard>
        </ScrollView>

        <AuroraSheetFooter variant="glass" error={submissionError ?? errors.form}>
          <AuroraButton label="Cancelar" variant="outline" tone="neutral" height={54} onPress={onClose} style={styles.cancel} />
          <AuroraButton
            label={isEditing ? 'Guardar cambios' : 'Guardar medición'}
            icon="checkmark"
            tone="violet"
            height={54}
            count={filledCount}
            loading={isSubmitting}
            onPress={() => void handleSubmit()}
            style={styles.save}
          />
        </AuroraSheetFooter>
      </AuroraSheet>
      <CalendarDatePickerModal
        visible={visible && isDatePickerVisible}
        title="Seleccionar fecha"
        selectedDate={formState.date}
        maxDate={getTodayDateInput()}
        onSelect={handleDateSelect}
        onClose={() => setIsDatePickerVisible(false)}
      />
    </>
  );
};

const styles = StyleSheet.create({
  top: {
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  chips: {
    gap: 6,
    paddingTop: 14,
    paddingHorizontal: 18,
  },
  chip: {
    height: 34,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12.5,
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    gap: 14,
    padding: 16,
    paddingBottom: 28,
  },
  sectionGroup: {
    gap: 14,
  },
  dateField: {
    marginTop: 14,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 10,
    rowGap: 12,
    marginTop: 12,
  },
  gridItem: {
    flexBasis: '45%',
    flexGrow: 1,
  },
  callout: {
    marginTop: 14,
  },
  perimeterGroup: {
    marginTop: 16,
  },
  notes: {
    marginTop: 10,
  },
  cancel: {
    flex: 1,
  },
  save: {
    flex: 1.5,
  },
});
