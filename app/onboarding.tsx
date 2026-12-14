import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { LoadingSpinner } from '../src/components/common';
import { CalendarDatePickerModal } from '../src/components/calendar/CalendarDatePickerModal';
import { AuthBackdrop } from '../src/components/auth/AuthBackdrop';
import {
  AuroraButton,
  AuroraCallout,
  AuroraCard,
  AuroraGlass,
  AuroraTextField,
  IconBadge,
  type AuroraIconName,
} from '../src/components/aurora';
import { OnboardingStepTransition } from '../src/components/onboarding';
import { onboardingService } from '../src/services/onboarding';
import {
  readPersistentCache,
  removePersistentCache,
  writePersistentCache,
} from '../src/services/persistentCache';
import { useAuthStore } from '../src/store/authStore';
import {
  auroraFont,
  getAuroraTokens,
  useAurora,
  type AuroraTone,
} from '../src/theme/aurora';
import { getScaledFontSize, isSmallScreen } from '../src/utils/responsive';
import {
  formatLocalDate,
  getTodayDateKey,
  toLocalDateKey,
} from '../src/utils/date';
import type {
  Allergen,
  Goal,
  Injury,
  InjuryStatus,
  OnboardingGenre,
  OnboardingPayload,
} from '../src/types/onboarding';
import type { ApiError } from '../src/types';

type DatePickerTarget = 'birth' | 'diagnosis' | 'recovery' | null;

type NewInjuryState = {
  name: string;
  body_part: string;
  severity: number;
  status: InjuryStatus;
  limitations: string;
  diagnosis_date: string;
  recovery_date: string;
};

const stepTitles = [
  'Objetivos',
  'Alergias',
  'Datos personales',
  'Medidas',
  'Preferencias',
  'Detalles médicos',
] as const;

const stepHints = [
  'Esto nos ayuda a personalizar tu plan de entrenamiento y nutrición.',
  'Opcional: puedes saltar este paso si no tienes alergias.',
  'Usamos estos datos para calcular tus metas con precisión.',
  'Tu peso y altura actuales afinan las recomendaciones.',
  'Opcional: mejora las sugerencias de comidas.',
  'Opcional: comparte solo lo que consideres relevante.',
] as const;

const emptyInjury: NewInjuryState = {
  name: '',
  body_part: '',
  severity: 1,
  status: 'active',
  limitations: '',
  diagnosis_date: '',
  recovery_date: '',
};

const statusOptions: { value: InjuryStatus; label: string }[] = [
  { value: 'active', label: 'Activa' },
  { value: 'recovering', label: 'En recuperación' },
  { value: 'resolved', label: 'Resuelta' },
  { value: 'chronic', label: 'Crónica' },
];

const genreOptions: { value: OnboardingGenre; label: string }[] = [
  { value: 'man', label: 'Masculino' },
  { value: 'female', label: 'Femenino' },
];

// Iconos y tonos del tablero Aurora para las cinco tarjetas de objetivo.
const GOAL_LOOKS: { icon: AuroraIconName; tone: AuroraTone }[] = [
  { icon: 'flame-outline', tone: 'amber' },
  { icon: 'barbell-outline', tone: 'blue' },
  { icon: 'contrast-outline', tone: 'emerald' },
  { icon: 'trending-up-outline', tone: 'violet' },
  { icon: 'heart-outline', tone: 'rose' },
];

// El degradado principal se mantiene claro en ambos temas para que el texto blanco contraste.
const PRIMARY_GRADIENT = getAuroraTokens(false).tones.blue.gradient;

type OnboardingDraft = {
  activeStep: number;
  selectedGoalId: number | null;
  selectedAllergenIds: number[];
  dateOfBirth: string;
  genre: OnboardingGenre | null;
  weightKg: string;
  heightCm: string;
  likes: string[];
  dislikes: string[];
  medicalConditions: string;
  notes: string;
  injuries: Injury[];
};

const ONBOARDING_DRAFT_VERSION = 1;

// Prefijo distinto a 'fitpilot:cache:' a propósito: el draft debe sobrevivir
// al logout para que el usuario continúe donde lo dejó al volver a entrar.
const getOnboardingDraftKey = (userId: string | number) =>
  `fitpilot:onboarding-draft:${userId}`;

const formatDateLabel = (value: string, fallback: string) =>
  value ? formatLocalDate(value, { day: '2-digit', month: 'long', year: 'numeric' }) : fallback;

const parsePositiveNumber = (value: string) => {
  const parsedValue = Number(value);
  return Number.isFinite(parsedValue) && parsedValue > 0 ? parsedValue : null;
};

const getAgeFromDateKey = (value: string) => {
  if (!value) return null;
  const birthDate = new Date(`${value}T00:00:00`);
  if (Number.isNaN(birthDate.getTime())) return null;

  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDifference = today.getMonth() - birthDate.getMonth();
  if (monthDifference < 0 || (monthDifference === 0 && today.getDate() < birthDate.getDate())) {
    age -= 1;
  }
  return age >= 0 ? age : null;
};

// El teclado decimal de iOS muestra coma si el formato numérico del teléfono la usa.
// Antes se borraba: "79,90" llegaba al backend como 7990 kg.
const sanitizeDecimalInput = (value: string) => {
  const [integerPart, ...decimalParts] = value
    .replace(/,/g, '.')
    .replace(/[^0-9.]/g, '')
    .split('.');

  if (decimalParts.length === 0) return integerPart;
  return `${integerPart}.${decimalParts.join('').slice(0, 2)}`;
};

const getMeasurementsError = (weightKg: string, heightCm: string) => {
  const weight = parsePositiveNumber(weightKg);
  const height = parsePositiveNumber(heightCm);

  if (!weight || !height) return 'Ingresa peso y altura válidos.';
  if (weight < 20 || weight > 400) {
    return 'Revisa tu peso: escríbelo en kilogramos, entre 20 y 400 (por ejemplo 79.5).';
  }
  if (height < 3) return 'Escribe tu altura en centímetros: 175 en lugar de 1.75.';
  if (height < 100 || height > 250) {
    return 'Revisa tu altura: escríbela en centímetros, entre 100 y 250.';
  }
  return null;
};

export default function OnboardingScreen() {
  const aurora = useAurora();
  const insets = useSafeAreaInsets();
  const { width, height: screenHeight } = useWindowDimensions();
  const smallScreen = isSmallScreen(width);
  const { isAuthenticated, isInitialized, logout, refreshUser, user } = useAuthStore();

  const [activeStep, setActiveStep] = useState(0);
  const [stepDirection, setStepDirection] = useState<1 | -1>(1);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [allergens, setAllergens] = useState<Allergen[]>([]);
  const [selectedGoalId, setSelectedGoalId] = useState<number | null>(null);
  const [selectedAllergenIds, setSelectedAllergenIds] = useState<number[]>([]);
  const [allergenSearch, setAllergenSearch] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [genre, setGenre] = useState<OnboardingGenre | null>(null);
  const [weightKg, setWeightKg] = useState('');
  const [heightCm, setHeightCm] = useState('');
  const [likes, setLikes] = useState<string[]>([]);
  const [dislikes, setDislikes] = useState<string[]>([]);
  const [currentLike, setCurrentLike] = useState('');
  const [currentDislike, setCurrentDislike] = useState('');
  const [medicalConditions, setMedicalConditions] = useState('');
  const [notes, setNotes] = useState('');
  const [injuries, setInjuries] = useState<Injury[]>([]);
  const [newInjury, setNewInjury] = useState<NewInjuryState>(emptyInjury);
  const [datePickerTarget, setDatePickerTarget] = useState<DatePickerTarget>(null);
  const [isLoadingOptions, setIsLoadingOptions] = useState(true);
  const [isDraftHydrated, setIsDraftHydrated] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [stepError, setStepError] = useState<string | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const shakeX = useSharedValue(0);

  const todayKey = getTodayDateKey();
  const selectedGoal = goals.find((goal) => goal.id === selectedGoalId) ?? null;
  const contentPadding = smallScreen ? 16 : 20;
  const age = getAgeFromDateKey(dateOfBirth);

  const scaledText = useMemo(
    () => ({
      stepLabel: { fontSize: getScaledFontSize(12, width) },
      stepTitle: { fontSize: getScaledFontSize(27, width) },
      stepHint: { fontSize: getScaledFontSize(14, width) },
    }),
    [width],
  );

  const shakeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shakeX.value }],
  }));

  const triggerShake = () => {
    shakeX.value = withSequence(
      withTiming(-8, { duration: 50 }),
      withTiming(8, { duration: 50 }),
      withTiming(-6, { duration: 50 }),
      withTiming(6, { duration: 50 }),
      withTiming(0, { duration: 50 }),
    );
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  };

  const scrollToTop = () => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };
  const filteredAllergens = useMemo(() => {
    const normalizedSearch = allergenSearch.trim().toLowerCase();
    if (!normalizedSearch) return allergens;

    return allergens.filter((allergen) =>
      allergen.name.toLowerCase().includes(normalizedSearch),
    );
  }, [allergenSearch, allergens]);

  useEffect(() => {
    if (!isInitialized) return;

    if (!isAuthenticated) {
      router.replace('/login');
      return;
    }

    if (user?.onboardingStatus === 'completed') {
      router.replace('/(tabs)');
    }
  }, [isAuthenticated, isInitialized, user?.onboardingStatus]);

  useEffect(() => {
    let isMounted = true;

    const loadOptions = async () => {
      try {
        setIsLoadingOptions(true);
        setLoadError(null);
        const [nextGoals, nextAllergens] = await Promise.all([
          onboardingService.getGoals(),
          onboardingService.getAllergens(),
        ]);

        if (!isMounted) return;

        setGoals(nextGoals);
        setAllergens(nextAllergens);
      } catch (error) {
        if (__DEV__) {
          console.warn('[Onboarding] options load error', error);
        }

        if (isMounted) {
          setLoadError('No pudimos cargar las opciones. Revisa tu conexión e intenta de nuevo.');
        }
      } finally {
        if (isMounted) {
          setIsLoadingOptions(false);
        }
      }
    };

    if (isAuthenticated) {
      void loadOptions();
    }

    return () => {
      isMounted = false;
    };
  }, [isAuthenticated]);

  const draftSnapshot = useMemo<OnboardingDraft>(
    () => ({
      activeStep,
      selectedGoalId,
      selectedAllergenIds,
      dateOfBirth,
      genre,
      weightKg,
      heightCm,
      likes,
      dislikes,
      medicalConditions,
      notes,
      injuries,
    }),
    [
      activeStep,
      selectedGoalId,
      selectedAllergenIds,
      dateOfBirth,
      genre,
      weightKg,
      heightCm,
      likes,
      dislikes,
      medicalConditions,
      notes,
      injuries,
    ],
  );

  useEffect(() => {
    if (!user?.id || isLoadingOptions || isDraftHydrated) return;

    // Sin opciones cargadas no podemos validar ids del draft; esperar al retry.
    if (goals.length === 0 && allergens.length === 0) return;

    let cancelled = false;

    const hydrateDraft = async () => {
      const draft = await readPersistentCache<OnboardingDraft>(
        getOnboardingDraftKey(user.id),
        ONBOARDING_DRAFT_VERSION,
      );

      if (cancelled) return;

      if (draft) {
        const goalIds = new Set(goals.map((goal) => goal.id));
        const allergenIds = new Set(allergens.map((allergen) => allergen.id));

        setSelectedGoalId(
          draft.selectedGoalId !== null && goalIds.has(draft.selectedGoalId)
            ? draft.selectedGoalId
            : null,
        );
        setSelectedAllergenIds(
          (draft.selectedAllergenIds ?? []).filter((id) => allergenIds.has(id)),
        );
        setDateOfBirth(draft.dateOfBirth ?? '');
        setGenre(draft.genre ?? null);
        setWeightKg(draft.weightKg ?? '');
        setHeightCm(draft.heightCm ?? '');
        setLikes(draft.likes ?? []);
        setDislikes(draft.dislikes ?? []);
        setMedicalConditions(draft.medicalConditions ?? '');
        setNotes(draft.notes ?? '');
        setInjuries(draft.injuries ?? []);
        setActiveStep(
          Math.min(Math.max(draft.activeStep ?? 0, 0), stepTitles.length - 1),
        );
      }

      setIsDraftHydrated(true);
    };

    void hydrateDraft();

    return () => {
      cancelled = true;
    };
  }, [allergens, goals, isDraftHydrated, isLoadingOptions, user?.id]);

  useEffect(() => {
    if (!isDraftHydrated || isSubmitting || !user?.id) return;

    const timer = setTimeout(() => {
      void writePersistentCache(
        getOnboardingDraftKey(user.id),
        ONBOARDING_DRAFT_VERSION,
        draftSnapshot,
      );
    }, 800);

    return () => clearTimeout(timer);
  }, [draftSnapshot, isDraftHydrated, isSubmitting, user?.id]);

  const canContinue = (() => {
    if (activeStep === 0) return Boolean(selectedGoal);
    if (activeStep === 2) return Boolean(dateOfBirth && genre);
    if (activeStep === 3) return getMeasurementsError(weightKg, heightCm) === null;
    return true;
  })();

  const validateCurrentStep = () => {
    if (activeStep === 0 && !selectedGoal) {
      setStepError('Selecciona un objetivo para continuar.');
      triggerShake();
      return false;
    }

    if (activeStep === 2) {
      if (!dateOfBirth) {
        setStepError('La fecha de nacimiento es obligatoria.');
        triggerShake();
        return false;
      }

      if (dateOfBirth > todayKey) {
        setStepError('La fecha de nacimiento no puede ser futura.');
        triggerShake();
        return false;
      }

      if (!genre) {
        setStepError('El sexo es obligatorio.');
        triggerShake();
        return false;
      }
    }

    if (activeStep === 3) {
      const measurementsError = getMeasurementsError(weightKg, heightCm);
      if (measurementsError) {
        setStepError(measurementsError);
        triggerShake();
        return false;
      }
    }

    setStepError(null);
    return true;
  };

  const goNext = () => {
    if (!validateCurrentStep()) return;

    if (activeStep === 4) {
      addPreference('like');
      addPreference('dislike');
    }

    if (activeStep < stepTitles.length - 1) {
      setStepDirection(1);
      setActiveStep((currentStep) => currentStep + 1);
      scrollToTop();
      return;
    }

    void submitOnboarding();
  };

  const goBack = () => {
    setStepError(null);
    setStepDirection(-1);
    setActiveStep((currentStep) => Math.max(0, currentStep - 1));
    scrollToTop();
  };

  const handleExit = () => {
    Alert.alert(
      'Salir del onboarding',
      'Tu progreso queda guardado en este dispositivo. Cuando vuelvas a iniciar sesión continuarás donde lo dejaste.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Salir',
          style: 'destructive',
          onPress: () => {
            // Guardado inmediato: el debounce de 800ms podría no haber corrido.
            if (user?.id) {
              void writePersistentCache(
                getOnboardingDraftKey(user.id),
                ONBOARDING_DRAFT_VERSION,
                draftSnapshot,
              );
            }
            void logout();
            router.replace('/login');
          },
        },
      ],
    );
  };

  const toggleAllergen = (allergenId: number) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedAllergenIds((currentIds) =>
      currentIds.includes(allergenId)
        ? currentIds.filter((id) => id !== allergenId)
        : [...currentIds, allergenId],
    );
  };

  const addPreference = (kind: 'like' | 'dislike') => {
    const value = (kind === 'like' ? currentLike : currentDislike).trim();
    if (!value) return;

    if (kind === 'like') {
      setLikes((currentValues) =>
        currentValues.includes(value) ? currentValues : [...currentValues, value],
      );
      setCurrentLike('');
      return;
    }

    setDislikes((currentValues) =>
      currentValues.includes(value) ? currentValues : [...currentValues, value],
    );
    setCurrentDislike('');
  };

  const removePreference = (kind: 'like' | 'dislike', value: string) => {
    if (kind === 'like') {
      setLikes((currentValues) => currentValues.filter((item) => item !== value));
      return;
    }

    setDislikes((currentValues) => currentValues.filter((item) => item !== value));
  };

  const addInjury = () => {
    if (!newInjury.name.trim() || !newInjury.body_part.trim()) {
      setStepError('Agrega nombre y parte del cuerpo para registrar la lesión.');
      return;
    }

    setInjuries((currentInjuries) => [
      ...currentInjuries,
      {
        name: newInjury.name.trim(),
        body_part: newInjury.body_part.trim(),
        severity: newInjury.severity,
        status: newInjury.status,
        limitations: newInjury.limitations.trim(),
        diagnosis_date: newInjury.diagnosis_date || null,
        recovery_date: newInjury.recovery_date || null,
      },
    ]);
    setNewInjury(emptyInjury);
    setStepError(null);
  };

  const submitOnboarding = async () => {
    const measurementsError = getMeasurementsError(weightKg, heightCm);
    if (measurementsError) {
      // Un draft guardado por una versión anterior puede traer un peso imposible:
      // volver a Medidas en lugar de mostrar el error crudo del backend.
      setStepDirection(-1);
      setActiveStep(3);
      scrollToTop();
      setStepError(measurementsError);
      return;
    }

    const userId = Number(user?.id);
    const parsedWeight = parsePositiveNumber(weightKg);
    const parsedHeight = parsePositiveNumber(heightCm);

    if (!Number.isFinite(userId) || !dateOfBirth || !genre || !parsedWeight || !parsedHeight) {
      setStepError('Faltan datos requeridos para completar tu onboarding.');
      return;
    }

    const payload: OnboardingPayload = {
      user_id: userId,
      form_version: 'v1',
      date_of_birth: dateOfBirth,
      genre,
      goals: selectedGoal ? [selectedGoal] : [],
      allergens: allergens.filter((allergen) => selectedAllergenIds.includes(allergen.id)),
      metrics: {
        weight_kg: parsedWeight,
        height_cm: parsedHeight,
      },
      preferences: {
        likes,
        dislikes,
      },
      injuries,
      medical_conditions: medicalConditions.trim(),
      notes: notes.trim(),
    };

    try {
      setIsSubmitting(true);
      setStepError(null);
      await onboardingService.submitOnboarding(payload);
      void removePersistentCache(getOnboardingDraftKey(userId));
      const refreshedUser = await refreshUser();

      if (refreshedUser?.onboardingStatus !== 'completed') {
        Alert.alert(
          'Onboarding guardado',
          'Guardamos tus datos, pero aún no pudimos confirmar el estado actualizado. Intenta abrir la app de nuevo.',
        );
        return;
      }

      router.replace('/health-setup');
    } catch (error) {
      const apiError = error as ApiError;
      setStepError(apiError.message || 'No pudimos guardar tu onboarding. Intenta de nuevo.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDateSelect = (date: Date) => {
    const dateKey = toLocalDateKey(date);
    if (!dateKey) {
      setDatePickerTarget(null);
      return;
    }

    if (datePickerTarget === 'birth') {
      setDateOfBirth(dateKey);
    } else if (datePickerTarget === 'diagnosis') {
      setNewInjury((currentInjury) => ({ ...currentInjury, diagnosis_date: dateKey }));
    } else if (datePickerTarget === 'recovery') {
      setNewInjury((currentInjury) => ({ ...currentInjury, recovery_date: dateKey }));
    }

    setDatePickerTarget(null);
  };

  const datePickerSelectedDate = (() => {
    if (datePickerTarget === 'birth') return dateOfBirth;
    if (datePickerTarget === 'diagnosis') return newInjury.diagnosis_date;
    if (datePickerTarget === 'recovery') return newInjury.recovery_date;
    return undefined;
  })();

  const datePickerTitle = (() => {
    if (datePickerTarget === 'birth') return 'Fecha de nacimiento';
    if (datePickerTarget === 'diagnosis') return 'Fecha de diagnóstico';
    return 'Fecha de recuperación';
  })();

  const measurementsError = getMeasurementsError(weightKg, heightCm);
  const numericWeight = parsePositiveNumber(weightKg);
  const numericHeight = parsePositiveNumber(heightCm);
  const imcHint =
    !measurementsError && numericWeight && numericHeight
      ? `IMC aproximado: ${(
          Math.round((numericWeight / (numericHeight / 100) ** 2) * 10) / 10
        ).toLocaleString('es-MX', { minimumFractionDigits: 1 })}. Tu profesional lo revisa contigo.`
      : null;

  if (!isInitialized || (isAuthenticated && isLoadingOptions)) {
    return <LoadingSpinner fullScreen text="Preparando onboarding..." />;
  }

  if (loadError) {
    return (
      <View style={[styles.centeredState, { backgroundColor: aurora.ground }]}>
        <Ionicons name="alert-circle-outline" size={36} color={aurora.tones.rose.ink} />
        <Text style={[styles.centeredTitle, auroraFont('extrabold'), { color: aurora.text }]}>
          No pudimos cargar el onboarding
        </Text>
        <Text
          style={[
            styles.centeredError,
            auroraFont('medium'),
            { color: aurora.tones.rose.ink },
          ]}
        >
          {loadError}
        </Text>
        <AuroraButton
          label="Reintentar"
          onPress={() => {
            setLoadError(null);
            setIsLoadingOptions(true);
            void Promise.all([onboardingService.getGoals(), onboardingService.getAllergens()])
              .then(([nextGoals, nextAllergens]) => {
                setGoals(nextGoals);
                setAllergens(nextAllergens);
              })
              .catch(() => {
                setLoadError('No pudimos cargar las opciones. Revisa tu conexión e intenta de nuevo.');
              })
              .finally(() => setIsLoadingOptions(false));
          }}
          style={styles.retryButton}
        />
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: aurora.ground }]}>
      <AuthBackdrop width={width} height={screenHeight} />

      <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
        <View style={styles.headerTop}>
          <Text
            style={[
              styles.stepLabel,
              scaledText.stepLabel,
              auroraFont('extrabold'),
              { color: aurora.tones.blue.ink },
            ]}
          >
            Paso {activeStep + 1} de {stepTitles.length}
          </Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Salir del onboarding"
            onPress={handleExit}
            style={({ pressed }) => [
              styles.exitButton,
              {
                backgroundColor: aurora.glass,
                borderColor: aurora.glassBorder,
                boxShadow: aurora.shadow,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.exitText,
                auroraFont('bold'),
                { color: aurora.muted },
              ]}
            >
              Salir
            </Text>
          </Pressable>
        </View>

        <View style={styles.progressSegments}>
          {stepTitles.map((title, index) =>
            index <= activeStep ? (
              <LinearGradient
                key={title}
                colors={aurora.tones.blue.gradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.progressSegment}
              />
            ) : (
              <View
                key={title}
                style={[styles.progressSegment, { backgroundColor: aurora.surface3 }]}
              />
            ),
          )}
        </View>

        <Animated.Text
          key={activeStep}
          entering={FadeIn.duration(220)}
          style={[
            styles.stepTitle,
            scaledText.stepTitle,
            auroraFont('extrabold'),
            { color: aurora.text },
          ]}
        >
          {stepTitles[activeStep]}
        </Animated.Text>
        <Text
          style={[
            styles.stepHint,
            scaledText.stepHint,
            auroraFont('medium'),
            { color: aurora.muted },
          ]}
        >
          {stepHints[activeStep]}
        </Text>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          ref={scrollRef}
          style={styles.scroll}
          contentContainerStyle={[styles.content, { paddingHorizontal: contentPadding }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <OnboardingStepTransition stepKey={activeStep} direction={stepDirection}>
            <Animated.View style={shakeStyle}>
              {activeStep === 0 ? (
                <View style={styles.stepStack}>
                  {goals.map((goal, index) => {
                    const look = GOAL_LOOKS[index % GOAL_LOOKS.length];
                    const isSelected = selectedGoalId === goal.id;

                    return (
                      <Pressable
                        key={goal.id}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: isSelected }}
                        accessibilityLabel={goal.name}
                        onPress={() => {
                          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                          setSelectedGoalId(goal.id);
                          setStepError(null);
                        }}
                        style={({ pressed }) => [
                          styles.goalCard,
                          {
                            backgroundColor: aurora.surface,
                            borderColor: isSelected ? aurora.tones.blue.tone : aurora.border,
                            borderWidth: isSelected ? 1.5 : 1,
                            boxShadow: aurora.shadow,
                            opacity: pressed ? 0.96 : 1,
                          },
                        ]}
                      >
                        <IconBadge icon={look.icon} tone={look.tone} size={46} />
                        <View style={styles.goalCopy}>
                          <Text
                            style={[
                              styles.goalName,
                              auroraFont('extrabold'),
                              { color: aurora.text },
                            ]}
                          >
                            {goal.name}
                          </Text>
                          {goal.description ? (
                            <Text
                              style={[
                                styles.goalDescription,
                                auroraFont('medium'),
                                { color: aurora.muted },
                              ]}
                            >
                              {goal.description}
                            </Text>
                          ) : null}
                        </View>
                        <View
                          style={[
                            styles.radio,
                            isSelected
                              ? null
                              : { borderWidth: 2, borderColor: aurora.borderStrong },
                          ]}
                        >
                          {isSelected ? (
                            <LinearGradient
                              colors={aurora.tones.blue.gradient}
                              start={{ x: 0, y: 0 }}
                              end={{ x: 1, y: 1 }}
                              style={[StyleSheet.absoluteFill, styles.radioFill]}
                            />
                          ) : null}
                          {isSelected ? (
                            <Ionicons name="checkmark" size={13} color={aurora.onTone} />
                          ) : null}
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

              {activeStep === 1 ? (
                <View>
                  <View
                    style={[
                      styles.searchBox,
                      { backgroundColor: aurora.surface, borderColor: aurora.borderStrong },
                    ]}
                  >
                    <Ionicons name="search-outline" size={18} color={aurora.faint} />
                    <TextInput
                      value={allergenSearch}
                      onChangeText={setAllergenSearch}
                      placeholder="Buscar alergias…"
                      placeholderTextColor={aurora.faint}
                      accessibilityLabel="Buscar alergias"
                      selectionColor={aurora.tones.blue.tone}
                      style={[
                        styles.searchInput,
                        auroraFont('medium'),
                        { color: aurora.text },
                      ]}
                    />
                  </View>
                  <Text
                    style={[
                      styles.helperText,
                      auroraFont('medium'),
                      { color: aurora.faint },
                    ]}
                  >
                    Puedes elegir varias o continuar sin seleccionar.
                  </Text>
                  <View style={styles.chipGrid}>
                    {filteredAllergens.map((allergen) => (
                      <ChoiceChip
                        key={allergen.id}
                        label={allergen.name}
                        selected={selectedAllergenIds.includes(allergen.id)}
                        onPress={() => toggleAllergen(allergen.id)}
                      />
                    ))}
                  </View>
                  {filteredAllergens.length === 0 ? (
                    <Text
                      style={[
                        styles.helperTextSpaced,
                        auroraFont('medium'),
                        { color: aurora.muted },
                      ]}
                    >
                      No encontramos resultados.
                    </Text>
                  ) : null}
                </View>
              ) : null}

              {activeStep === 2 ? (
                <View style={styles.stepStack}>
                  <Text
                    style={[
                      styles.stepNote,
                      auroraFont('medium'),
                      { color: aurora.muted },
                    ]}
                  >
                    Necesitamos estos datos para personalizar tus cálculos.
                  </Text>

                  <View>
                    <Text
                      style={[
                        styles.fieldLabel,
                        auroraFont('bold'),
                        { color: aurora.text },
                      ]}
                    >
                      Fecha de nacimiento
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Fecha de nacimiento: ${formatDateLabel(
                        dateOfBirth,
                        'sin seleccionar',
                      )}. Cambiar`}
                      onPress={() => setDatePickerTarget('birth')}
                      style={({ pressed }) => [
                        styles.dateCard,
                        {
                          backgroundColor: aurora.surface,
                          borderColor: aurora.tones.blue.line,
                          boxShadow: aurora.shadow,
                          opacity: pressed ? 0.98 : 1,
                        },
                      ]}
                    >
                      <IconBadge icon="calendar-outline" tone="blue" size={40} />
                      <View style={styles.dateCopy}>
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.dateValue,
                            auroraFont('extrabold'),
                            { color: aurora.text },
                          ]}
                        >
                          {formatDateLabel(dateOfBirth, 'Seleccionar fecha')}
                        </Text>
                        <Text
                          style={[
                            styles.dateCaption,
                            auroraFont('medium'),
                            { color: aurora.faint },
                          ]}
                        >
                          {age !== null
                            ? `${age} años · toca para cambiarla`
                            : 'Toca para elegir la fecha'}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={17} color={aurora.faint} />
                    </Pressable>
                  </View>

                  <View>
                    <Text
                      style={[
                        styles.fieldLabel,
                        auroraFont('bold'),
                        { color: aurora.text },
                      ]}
                    >
                      Sexo
                    </Text>
                    <View style={styles.twoColumn}>
                      {genreOptions.map((option) => (
                        <SelectOption
                          key={option.value}
                          label={option.label}
                          selected={genre === option.value}
                          onPress={() => {
                            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                            setGenre(option.value);
                            setStepError(null);
                          }}
                        />
                      ))}
                    </View>
                    <Text
                      style={[
                        styles.helperTextSpaced,
                        auroraFont('medium'),
                        { color: aurora.faint },
                      ]}
                    >
                      Lo usamos para calcular tu gasto energético y tus metas.
                    </Text>
                  </View>
                </View>
              ) : null}

              {activeStep === 3 ? (
                <View style={styles.stepStack}>
                  <View style={styles.twoColumn}>
                    <MetricCard
                      label="Peso"
                      unit="kg"
                      value={weightKg}
                      placeholder="78.5"
                      onChange={(value) => {
                        setWeightKg(sanitizeDecimalInput(value));
                        setStepError(null);
                      }}
                    />
                    <MetricCard
                      label="Altura"
                      unit="cm"
                      value={heightCm}
                      placeholder="175"
                      onChange={(value) => {
                        setHeightCm(sanitizeDecimalInput(value));
                        setStepError(null);
                      }}
                    />
                  </View>
                  <Text
                    accessibilityRole={measurementsError ? 'alert' : undefined}
                    accessibilityLiveRegion="polite"
                    style={[
                      styles.measureHint,
                      auroraFont('semibold'),
                      measurementsError
                        ? { color: aurora.tones.rose.ink, backgroundColor: aurora.tones.rose.soft }
                        : { color: aurora.muted, backgroundColor: aurora.surface2 },
                    ]}
                  >
                    {measurementsError ?? imcHint ?? 'Ingresa peso y altura válidos.'}
                  </Text>
                </View>
              ) : null}

              {activeStep === 4 ? (
                <View style={styles.stepStack}>
                  <PreferenceCard
                    title="Alimentos que te gustan"
                    tone="emerald"
                    value={currentLike}
                    onChange={setCurrentLike}
                    onAdd={() => addPreference('like')}
                    items={likes}
                    onRemove={(item) => removePreference('like', item)}
                  />
                  <PreferenceCard
                    title="Alimentos que no te gustan"
                    tone="rose"
                    value={currentDislike}
                    onChange={setCurrentDislike}
                    onAdd={() => addPreference('dislike')}
                    items={dislikes}
                    onRemove={(item) => removePreference('dislike', item)}
                  />
                </View>
              ) : null}

              {activeStep === 5 ? (
                <View style={styles.stepStack}>
                  <AuroraTextField
                    label="Condiciones médicas"
                    value={medicalConditions}
                    onChangeText={setMedicalConditions}
                    placeholder="Ej. diabetes, hipertensión…"
                    placeholderTextColor={aurora.faint}
                    multiline
                    tone="blue"
                  />

                  <AuroraCard padding={16} radius={22}>
                    <Text
                      style={[
                        styles.sectionTitle,
                        auroraFont('extrabold'),
                        { color: aurora.text },
                      ]}
                    >
                      Lesiones o cirugías
                    </Text>

                    {injuries.map((injury, index) => {
                      const statusLabel =
                        statusOptions.find((option) => option.value === injury.status)?.label ??
                        'Activa';

                      return (
                        <AuroraCallout
                          key={`${injury.name}-${index}`}
                          tone="amber"
                          icon="medkit-outline"
                          title={injury.name}
                          text={`${injury.body_part} · severidad ${injury.severity} · ${statusLabel.toLowerCase()}`}
                          style={styles.injuryCallout}
                          accessory={
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Quitar ${injury.name}`}
                              onPress={() =>
                                setInjuries((currentInjuries) =>
                                  currentInjuries.filter((_, itemIndex) => itemIndex !== index),
                                )
                              }
                              hitSlop={8}
                              style={styles.removeInjury}
                            >
                              <Ionicons name="close" size={16} color={aurora.faint} />
                            </Pressable>
                          }
                        />
                      );
                    })}

                    <Text
                      style={[
                        styles.fieldLabel,
                        auroraFont('bold'),
                        { color: aurora.text },
                      ]}
                    >
                      Agregar otra
                    </Text>
                    <View style={styles.twoColumn}>
                      <AuroraTextField
                        accessibilityLabel="Parte del cuerpo"
                        value={newInjury.body_part}
                        onChangeText={(value) =>
                          setNewInjury((currentInjury) => ({ ...currentInjury, body_part: value }))
                        }
                        placeholder="Parte del cuerpo"
                        placeholderTextColor={aurora.faint}
                        tone="blue"
                      />
                      <AuroraTextField
                        accessibilityLabel="Nombre de la lesión o cirugía"
                        value={newInjury.name}
                        onChangeText={(value) =>
                          setNewInjury((currentInjury) => ({ ...currentInjury, name: value }))
                        }
                        placeholder="Lesión o cirugía"
                        placeholderTextColor={aurora.faint}
                        tone="blue"
                      />
                    </View>

                    <Text
                      style={[
                        styles.subLabel,
                        auroraFont('bold'),
                        { color: aurora.muted },
                      ]}
                    >
                      Severidad
                    </Text>
                    <View style={styles.severityRow}>
                      {[1, 2, 3, 4, 5].map((value) => (
                        <SelectOption
                          key={value}
                          label={String(value)}
                          tabular
                          height={42}
                          selected={newInjury.severity === value}
                          onPress={() =>
                            setNewInjury((currentInjury) => ({
                              ...currentInjury,
                              severity: value,
                            }))
                          }
                        />
                      ))}
                    </View>

                    <Text
                      style={[
                        styles.subLabel,
                        auroraFont('bold'),
                        { color: aurora.muted },
                      ]}
                    >
                      Estado
                    </Text>
                    <View style={styles.chipGrid}>
                      {statusOptions.map((option) => (
                        <ChoiceChip
                          key={option.value}
                          label={option.label}
                          compact
                          selected={newInjury.status === option.value}
                          onPress={() =>
                            setNewInjury((currentInjury) => ({
                              ...currentInjury,
                              status: option.value,
                            }))
                          }
                        />
                      ))}
                    </View>

                    <AuroraTextField
                      accessibilityLabel="Limitaciones"
                      value={newInjury.limitations}
                      onChangeText={(value) =>
                        setNewInjury((currentInjury) => ({ ...currentInjury, limitations: value }))
                      }
                      placeholder="Limitaciones"
                      placeholderTextColor={aurora.faint}
                      tone="blue"
                      style={styles.spacedField}
                    />

                    <View style={styles.twoColumn}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Fecha de diagnóstico: ${formatDateLabel(
                          newInjury.diagnosis_date,
                          'sin seleccionar',
                        )}. Cambiar`}
                        onPress={() => setDatePickerTarget('diagnosis')}
                        style={[
                          styles.smallDateButton,
                          {
                            backgroundColor: aurora.surface2,
                            borderColor: aurora.borderStrong,
                          },
                        ]}
                      >
                        <Ionicons name="calendar-outline" size={16} color={aurora.tones.blue.ink} />
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.smallDateText,
                            auroraFont('semibold'),
                            {
                              color: newInjury.diagnosis_date ? aurora.text : aurora.faint,
                            },
                          ]}
                        >
                          {formatDateLabel(newInjury.diagnosis_date, 'Diagnóstico')}
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Fecha de recuperación: ${formatDateLabel(
                          newInjury.recovery_date,
                          'sin seleccionar',
                        )}. Cambiar`}
                        onPress={() => setDatePickerTarget('recovery')}
                        style={[
                          styles.smallDateButton,
                          {
                            backgroundColor: aurora.surface2,
                            borderColor: aurora.borderStrong,
                          },
                        ]}
                      >
                        <Ionicons name="calendar-outline" size={16} color={aurora.tones.blue.ink} />
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.smallDateText,
                            auroraFont('semibold'),
                            {
                              color: newInjury.recovery_date ? aurora.text : aurora.faint,
                            },
                          ]}
                        >
                          {formatDateLabel(newInjury.recovery_date, 'Recuperación')}
                        </Text>
                      </Pressable>
                    </View>

                    <AuroraButton
                      label="Agregar lesión"
                      icon="add"
                      variant="soft"
                      tone="blue"
                      height={46}
                      onPress={addInjury}
                      style={styles.addInjuryButton}
                    />
                  </AuroraCard>

                  <AuroraTextField
                    label="Notas adicionales"
                    value={notes}
                    onChangeText={setNotes}
                    placeholder="Cualquier otro detalle que debamos saber…"
                    placeholderTextColor={aurora.faint}
                    multiline
                    tone="blue"
                  />
                </View>
              ) : null}
            </Animated.View>
          </OnboardingStepTransition>

          {stepError ? (
            <View
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              style={[
                styles.stepErrorBox,
                {
                  backgroundColor: aurora.tones.rose.soft,
                  borderColor: aurora.tones.rose.line,
                },
              ]}
            >
              <Ionicons
                name="alert-circle-outline"
                size={18}
                color={aurora.tones.rose.ink}
              />
              <Text
                style={[
                  styles.stepErrorText,
                  auroraFont('semibold'),
                  { color: aurora.tones.rose.ink },
                ]}
              >
                {stepError}
              </Text>
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>

      <AuroraGlass radius={0} style={styles.footerGlass}>
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom + 12, 20) }]}>
          {!canContinue && !isSubmitting && activeStep === 0 ? (
            <Text
              style={[
                styles.footerHint,
                auroraFont('bold'),
                { color: aurora.faint },
              ]}
            >
              Selecciona un objetivo para continuar
            </Text>
          ) : null}
          {!canContinue && !isSubmitting && activeStep === 2 ? (
            <Text
              style={[
                styles.footerHint,
                auroraFont('bold'),
                { color: aurora.faint },
              ]}
            >
              Completa fecha de nacimiento y sexo
            </Text>
          ) : null}
          {!canContinue && !isSubmitting && activeStep === 3 ? (
            <Text
              style={[
                styles.footerHint,
                auroraFont('bold'),
                { color: aurora.faint },
              ]}
            >
              Ingresa peso y altura válidos
            </Text>
          ) : null}

          <View style={styles.actions}>
            {activeStep > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Atrás"
                onPress={goBack}
                disabled={isSubmitting}
                style={({ pressed }) => [
                  styles.actionBase,
                  styles.backAction,
                  {
                    backgroundColor: aurora.surface,
                    borderColor: aurora.borderStrong,
                    opacity: pressed || isSubmitting ? 0.75 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.backLabel,
                    auroraFont('bold'),
                    { color: aurora.text },
                  ]}
                >
                  Atrás
                </Text>
              </Pressable>
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                activeStep === stepTitles.length - 1 ? 'Completar registro' : 'Siguiente'
              }
              accessibilityState={{ busy: isSubmitting, disabled: isSubmitting }}
              onPress={goNext}
              disabled={isSubmitting}
              style={({ pressed }) => [
                styles.actionBase,
                styles.nextAction,
                {
                  opacity: isSubmitting
                    ? 0.85
                    : !canContinue
                      ? 0.5
                      : pressed
                        ? 0.94
                        : 1,
                },
              ]}
            >
              <LinearGradient
                colors={PRIMARY_GRADIENT}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              <View style={styles.nextContent}>
                {isSubmitting ? <ActivityIndicator size="small" color="#ffffff" /> : null}
                <Text
                  numberOfLines={1}
                  style={[
                    styles.nextLabel,
                    auroraFont('extrabold'),
                    { color: '#ffffff' },
                  ]}
                >
                  {activeStep === stepTitles.length - 1 ? 'Completar registro' : 'Siguiente'}
                </Text>
                {!isSubmitting ? (
                  <Ionicons name="arrow-forward" size={18} color="#ffffff" />
                ) : null}
              </View>
            </Pressable>
          </View>
        </View>
      </AuroraGlass>

      <CalendarDatePickerModal
        visible={datePickerTarget !== null}
        title={datePickerTitle}
        selectedDate={datePickerSelectedDate}
        initialVisibleDate={datePickerTarget === 'birth' ? '1995-01-01' : undefined}
        maxDate={datePickerTarget === 'birth' || datePickerTarget === 'diagnosis' ? todayKey : undefined}
        pickerFlow={datePickerTarget === 'birth' ? 'birthdate' : 'default'}
        requireConfirmation={datePickerTarget !== 'birth'}
        onClose={() => setDatePickerTarget(null)}
        onSelect={handleDateSelect}
      />
    </View>
  );
}

type SelectOptionProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  height?: number;
  compact?: boolean;
  tabular?: boolean;
  accessibilityLabel?: string;
};

/** Botón de una sola elección: sexo, severidad y estado comparten esta pastilla Aurora. */
const SelectOption = ({
  label,
  selected,
  onPress,
  height = 54,
  compact = false,
  tabular = false,
  accessibilityLabel,
}: SelectOptionProps) => {
  const aurora = useAurora();
  const radius = compact ? 999 : Math.round(height * 0.31);

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.selectOption,
        compact ? styles.selectOptionCompact : null,
        {
          height,
          borderRadius: radius,
          backgroundColor: aurora.surface,
          borderColor: selected ? aurora.tones.blue.tone : aurora.borderStrong,
          borderWidth: selected ? 0 : 1,
          opacity: pressed ? 0.92 : 1,
        },
      ]}
    >
      {selected ? (
        <LinearGradient
          colors={aurora.tones.blue.gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
        />
      ) : null}
      <Text
        numberOfLines={1}
        style={[
          styles.selectLabel,
          auroraFont(selected ? 'extrabold' : 'bold'),
          tabular ? styles.tabular : null,
          {
            color: selected ? aurora.onTone : aurora.text,
            fontSize: compact ? 13 : 15,
          },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
};

type ChoiceChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  compact?: boolean;
};

/** Chip multiselección: relleno degradado azul cuando está activo. */
const ChoiceChip = ({ label, selected, onPress, compact = false }: ChoiceChipProps) => {
  const aurora = useAurora();

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.choiceChip,
        compact ? styles.choiceChipCompact : null,
        {
          backgroundColor: aurora.surface,
          borderColor: selected ? aurora.tones.blue.tone : aurora.borderStrong,
          borderWidth: selected ? 0 : 1,
          opacity: pressed ? 0.92 : 1,
        },
      ]}
    >
      {selected ? (
        <LinearGradient
          colors={aurora.tones.blue.gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {selected ? <Ionicons name="checkmark" size={14} color={aurora.onTone} /> : null}
      <Text
        numberOfLines={1}
        style={[
          styles.choiceChipText,
          auroraFont(selected ? 'extrabold' : 'bold'),
          { color: selected ? aurora.onTone : aurora.text },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
};

type MetricCardProps = {
  label: string;
  unit: string;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
};

/** Tarjeta de peso o altura con el número grande y la unidad al lado. */
const MetricCard = ({ label, unit, value, placeholder, onChange }: MetricCardProps) => {
  const aurora = useAurora();

  return (
    <View
      style={[
        styles.metricCard,
        { backgroundColor: aurora.surface, borderColor: aurora.border, boxShadow: aurora.shadow },
      ]}
    >
      <Text
        style={[styles.metricLabel, auroraFont('bold'), { color: aurora.text }]}
      >
        {label}
      </Text>
      <View
        style={[
          styles.metricInputRow,
          { backgroundColor: aurora.surface2, borderColor: aurora.borderStrong },
        ]}
      >
        <TextInput
          value={value}
          onChangeText={onChange}
          keyboardType="decimal-pad"
          placeholder={placeholder}
          placeholderTextColor={aurora.faint}
          accessibilityLabel={`${label} (${unit})`}
          selectionColor={aurora.tones.blue.tone}
          style={[styles.metricInput, auroraFont('extrabold'), { color: aurora.text }]}
        />
        <Text
          style={[styles.metricUnit, auroraFont('bold'), { color: aurora.faint }]}
        >
          {unit}
        </Text>
      </View>
    </View>
  );
};

type PreferenceCardProps = {
  title: string;
  tone: AuroraTone;
  value: string;
  onChange: (value: string) => void;
  onAdd: () => void;
  items: string[];
  onRemove: (item: string) => void;
};

/** Sección de alimentos: chips con su quitar y un campo para agregar uno nuevo. */
const PreferenceCard = ({
  title,
  tone,
  value,
  onChange,
  onAdd,
  items,
  onRemove,
}: PreferenceCardProps) => {
  const aurora = useAurora();
  const colors = aurora.tones[tone];

  return (
    <AuroraCard padding={16} radius={22}>
      <View style={styles.preferenceHead}>
        <View style={[styles.preferenceDot, { backgroundColor: colors.tone }]} />
        <Text
          style={[
            styles.preferenceTitle,
            auroraFont('extrabold'),
            { color: aurora.text },
          ]}
        >
          {title}
        </Text>
      </View>

      {items.length > 0 ? (
        <View style={styles.chipGridSpaced}>
          {items.map((item) => (
            <Pressable
              key={item}
              accessibilityRole="button"
              accessibilityLabel={`Quitar ${item}`}
              onPress={() => onRemove(item)}
              style={[styles.preferenceChip, { backgroundColor: colors.soft }]}
            >
              <Text
                style={[
                  styles.preferenceChipText,
                  auroraFont('bold'),
                  { color: colors.ink },
                ]}
              >
                {item}
              </Text>
              <Ionicons name="close" size={13} color={colors.ink} />
            </Pressable>
          ))}
        </View>
      ) : null}

      <View
        style={[
          styles.preferenceInputRow,
          { backgroundColor: aurora.surface2, borderColor: aurora.borderStrong },
        ]}
      >
        <TextInput
          value={value}
          onChangeText={onChange}
          onSubmitEditing={onAdd}
          returnKeyType="done"
          placeholder="Agregar alimento"
          placeholderTextColor={aurora.faint}
          accessibilityLabel={title}
          selectionColor={aurora.tones.blue.tone}
          style={[styles.preferenceInput, auroraFont('medium'), { color: aurora.text }]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Agregar"
          onPress={onAdd}
          style={({ pressed }) => [
            styles.preferenceAdd,
            { opacity: pressed ? 0.9 : 1 },
          ]}
        >
          <LinearGradient
            colors={aurora.tones.blue.gradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <Ionicons name="add" size={16} color={aurora.onTone} />
        </Pressable>
      </View>
    </AuroraCard>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  stepLabel: {
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  exitButton: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exitText: {
    fontSize: 13.5,
  },
  progressSegments: {
    flexDirection: 'row',
    gap: 5,
    marginTop: 10,
  },
  progressSegment: {
    flex: 1,
    height: 6,
    borderRadius: 3,
  },
  stepTitle: {
    marginTop: 16,
    lineHeight: 31,
    letterSpacing: -0.6,
  },
  stepHint: {
    marginTop: 6,
    lineHeight: 20,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingTop: 4,
    paddingBottom: 24,
  },
  stepStack: {
    gap: 14,
  },
  goalCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: 22,
  },
  goalCopy: {
    flex: 1,
    minWidth: 0,
  },
  goalName: {
    fontSize: 15.5,
    lineHeight: 20,
  },
  goalDescription: {
    marginTop: 2,
    fontSize: 12.5,
    lineHeight: 17,
  },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  radioFill: {
    borderRadius: 12,
  },
  searchBox: {
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    fontSize: 15,
  },
  helperText: {
    marginTop: 12,
    marginHorizontal: 4,
    fontSize: 12.5,
    lineHeight: 17,
  },
  helperTextSpaced: {
    marginTop: 8,
    marginHorizontal: 4,
    fontSize: 12,
    lineHeight: 17,
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  chipGridSpaced: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  fieldLabel: {
    marginBottom: 8,
    fontSize: 13,
    lineHeight: 17,
  },
  subLabel: {
    marginTop: 12,
    marginBottom: 6,
    fontSize: 12.5,
    lineHeight: 16,
  },
  stepNote: {
    marginHorizontal: 2,
    marginBottom: -4,
    fontSize: 13,
    lineHeight: 18,
  },
  dateCard: {
    minHeight: 70,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  dateCopy: {
    flex: 1,
    minWidth: 0,
  },
  dateValue: {
    fontSize: 16,
    lineHeight: 21,
  },
  dateCaption: {
    marginTop: 2,
    fontSize: 12,
    lineHeight: 16,
  },
  twoColumn: {
    flexDirection: 'row',
    gap: 10,
  },
  selectOption: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  selectOptionCompact: {
    flex: 0,
    paddingHorizontal: 13,
  },
  selectLabel: {
    textAlign: 'center',
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  measureHint: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 13,
    fontSize: 12.5,
    lineHeight: 18,
  },
  severityRow: {
    flexDirection: 'row',
    gap: 6,
  },
  smallDateButton: {
    flex: 1,
    minWidth: 0,
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  smallDateText: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
  },
  addInjuryButton: {
    marginTop: 14,
  },
  spacedField: {
    marginTop: 12,
  },
  injuryCallout: {
    marginBottom: 12,
  },
  sectionTitle: {
    marginBottom: 12,
    fontSize: 15,
    lineHeight: 20,
  },
  removeInjury: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    overflow: 'hidden',
  },
  choiceChipCompact: {
    minHeight: 34,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  choiceChipText: {
    fontSize: 13.5,
    lineHeight: 18,
  },
  metricCard: {
    flex: 1,
    minWidth: 0,
    padding: 16,
    borderRadius: 22,
    borderWidth: 1,
  },
  metricLabel: {
    fontSize: 13,
    lineHeight: 17,
  },
  metricInputRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
  },
  metricInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 30,
    lineHeight: 35,
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  },
  metricUnit: {
    fontSize: 14,
  },
  preferenceHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  preferenceDot: {
    width: 10,
    height: 10,
    borderRadius: 3,
  },
  preferenceTitle: {
    fontSize: 15,
    lineHeight: 20,
  },
  preferenceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 999,
  },
  preferenceChipText: {
    fontSize: 13.5,
  },
  preferenceInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 46,
    marginTop: 12,
    paddingLeft: 14,
    paddingRight: 5,
    borderRadius: 14,
    borderWidth: 1,
  },
  preferenceInput: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    fontSize: 14.5,
  },
  preferenceAdd: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  stepErrorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginTop: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  stepErrorText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  footerGlass: {
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  footerHint: {
    marginBottom: 10,
    textAlign: 'center',
    fontSize: 12.5,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
  },
  actionBase: {
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  backAction: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
  },
  backLabel: {
    fontSize: 15,
  },
  nextAction: {
    flex: 1.6,
    minWidth: 0,
  },
  nextContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 12,
  },
  nextLabel: {
    fontSize: 16,
  },
  centeredState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  centeredTitle: {
    marginTop: 16,
    fontSize: 19,
    lineHeight: 24,
    textAlign: 'center',
  },
  centeredError: {
    marginTop: 8,
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: 24,
    alignSelf: 'stretch',
  },
});
