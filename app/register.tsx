import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { AuthBackdrop } from '../src/components/auth/AuthBackdrop';
import { AuthPrimaryButton, AuthSecondaryButton } from '../src/components/auth/AuthButtons';
import { TurnstileChallengeModal } from '../src/components/auth/TurnstileChallengeModal';
import { AuroraGlass } from '../src/components/aurora';
import { CountryPicker, type CountryItem } from '../src/vendor/countryPicker';
import { scaledFontSize } from '../src/constants/colors';
import { registrationService } from '../src/services/registration';
import { useAuthStore } from '../src/store/authStore';
import { auroraFont, useAurora } from '../src/theme/aurora';
import {
  buildE164Phone,
  DEFAULT_PHONE_COUNTRY,
  sanitizePhoneDigits,
  splitE164Phone,
} from '../src/utils/phone';
import type { ApiError } from '../src/types';

type PhoneAvailabilityStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'unavailable'
  | 'invalid'
  | 'error';

type RegisterStep = 'details' | 'verify-email';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const E164_PHONE_PATTERN = /^\+[1-9]\d{7,14}$/;

const createSignupSessionId = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const randomValue = Math.floor(Math.random() * 16);
    const value = character === 'x' ? randomValue : (randomValue & 0x3) | 0x8;
    return value.toString(16);
  });

const normalizeEmail = (value: string) => value.trim().toLowerCase();

type RegisterTextFieldProps = Omit<TextInputProps, 'value' | 'onChangeText'> & {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  invalid?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
};

/** Aurora field of this form: the label sits above the box, which floats a blue ring on focus. */
const RegisterTextField = ({
  label,
  value,
  onChangeText,
  icon,
  invalid = false,
  secureTextEntry,
  containerStyle,
  style,
  onFocus,
  onBlur,
  ...rest
}: RegisterTextFieldProps) => {
  const aurora = useAurora();
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const isPassword = secureTextEntry !== undefined;
  const ring = invalid ? aurora.tones.rose : aurora.tones.blue;

  return (
    <View style={containerStyle}>
      <Text style={[styles.fieldLabel, { color: aurora.text }]}>{label}</Text>
      <View
        style={[
          styles.fieldBox,
          isPassword ? styles.passwordBox : null,
          {
            backgroundColor: aurora.surface,
            borderColor: invalid ? aurora.tones.rose.tone : focused ? aurora.tones.blue.tone : aurora.borderStrong,
            boxShadow: focused ? `0px 0px 0px 4px ${ring.soft}` : undefined,
          },
        ]}
      >
        {icon ? (
          <Ionicons
            name={icon}
            size={18}
            color={focused ? aurora.tones.blue.ink : aurora.faint}
            style={styles.fieldIcon}
          />
        ) : null}
        <TextInput
          accessibilityLabel={label}
          selectionColor={aurora.tones.blue.tone}
          cursorColor={aurora.tones.blue.tone}
          value={value}
          onChangeText={onChangeText}
          placeholderTextColor={aurora.faint}
          secureTextEntry={isPassword && !revealed}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          style={[
            styles.fieldInput,
            isPassword ? styles.fieldInputWithToggle : null,
            { color: aurora.text },
            style,
          ]}
          {...rest}
        />
        {isPassword ? (
          <Pressable
            onPress={() => setRevealed((current) => !current)}
            accessibilityRole="button"
            accessibilityLabel={revealed ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            style={styles.reveal}
          >
            <Ionicons
              name={revealed ? 'eye-off-outline' : 'eye-outline'}
              size={18}
              color={aurora.faint}
            />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
};

type PhoneFieldProps = {
  value: string;
  onChangeValue: (value: string) => void;
  note?: string;
  noteTone?: 'faint' | 'emerald' | 'rose';
};

/** Country chip + national number, kept in E164 so the availability check is unchanged. */
const PhoneField = ({ value, onChangeValue, note, noteTone = 'faint' }: PhoneFieldProps) => {
  const aurora = useAurora();
  const [focused, setFocused] = useState(false);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [country, setCountry] = useState<CountryItem>(DEFAULT_PHONE_COUNTRY);
  const [nationalNumber, setNationalNumber] = useState('');

  useEffect(() => {
    const nextValue = splitE164Phone(value);
    setCountry(nextValue.country);
    setNationalNumber(nextValue.nationalNumber);
  }, [value]);

  const handleNumberChange = (text: string) => {
    const digits = sanitizePhoneDigits(text);
    setNationalNumber(digits);
    onChangeValue(buildE164Phone(country, digits));
  };

  const handleCountrySelect = (item: CountryItem) => {
    setCountry(item);
    setPickerVisible(false);
    onChangeValue(buildE164Phone(item, nationalNumber));
  };

  const noteColor =
    noteTone === 'rose'
      ? aurora.tones.rose.ink
      : noteTone === 'emerald'
        ? aurora.tones.emerald.ink
        : aurora.faint;

  return (
    <View>
      <Text style={[styles.fieldLabel, { color: aurora.text }]}>Teléfono</Text>
      <View
        style={[
          styles.fieldBox,
          styles.phoneBox,
          {
            backgroundColor: aurora.surface,
            borderColor: focused ? aurora.tones.blue.tone : aurora.borderStrong,
            boxShadow: focused ? `0px 0px 0px 4px ${aurora.tones.blue.soft}` : undefined,
          },
        ]}
      >
        <Pressable
          onPress={() => setPickerVisible(true)}
          accessibilityRole="button"
          accessibilityLabel="Cambiar país"
          style={[styles.countryChip, { backgroundColor: aurora.surface2 }]}
        >
          <Text style={[styles.countryChipText, { color: aurora.text }]}>
            {country.code} {country.dial_code}
          </Text>
        </Pressable>
        <TextInput
          accessibilityLabel="Teléfono"
          value={nationalNumber}
          onChangeText={handleNumberChange}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder="55 1234 5678"
          placeholderTextColor={aurora.faint}
          keyboardType="phone-pad"
          autoComplete="tel"
          selectionColor={aurora.tones.blue.tone}
          cursorColor={aurora.tones.blue.tone}
          style={[styles.fieldInput, styles.phoneInput, { color: aurora.text }]}
        />
      </View>
      {note ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[styles.fieldNote, { color: noteColor }]}
        >
          {note}
        </Text>
      ) : null}
      <CountryPicker
        show={pickerVisible}
        lang="es"
        initialState={country.dial_code}
        inputPlaceholder="Busca un país"
        searchMessage="No encontramos resultados"
        onBackdropPress={() => setPickerVisible(false)}
        pickerButtonOnPress={handleCountrySelect}
        style={{
          modal: {
            backgroundColor: aurora.surface,
            height: '72%',
            paddingHorizontal: 20,
            paddingTop: 28,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
          },
          textInput: {
            backgroundColor: aurora.surface2,
            borderRadius: 15,
            borderWidth: 1,
            borderColor: aurora.borderStrong,
            paddingHorizontal: 16,
            color: aurora.text,
            fontSize: 15,
          },
          countryButtonStyles: {
            borderBottomColor: aurora.border,
          },
          dialCode: { color: aurora.muted },
          countryName: { color: aurora.text },
        }}
      />
    </View>
  );
};

export default function RegisterScreen() {
  const aurora = useAurora();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { completeSignupSession, isAuthenticated, user } = useAuthStore();

  const scaledText = useMemo(
    () => ({
      headerTitle: { fontSize: scaledFontSize('3xl', width) },
      headerSubtitle: { fontSize: scaledFontSize('sm', width) },
      stepPillText: { fontSize: scaledFontSize('xs', width) },
      cardSubtitle: { fontSize: scaledFontSize('sm', width) },
      errorText: { fontSize: scaledFontSize('sm', width) },
      signInText: { fontSize: scaledFontSize('sm', width) },
    }),
    [width],
  );

  const [step, setStep] = useState<RegisterStep>('details');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [signupSessionId, setSignupSessionId] = useState(() => createSignupSessionId());
  const [phoneAvailability, setPhoneAvailability] =
    useState<PhoneAvailabilityStatus>('idle');
  const [formError, setFormError] = useState<string | null>(null);
  const [verificationMessage, setVerificationMessage] = useState<string | null>(null);
  const [resendAvailableAt, setResendAvailableAt] = useState<number | null>(null);
  const [resendCountdown, setResendCountdown] = useState(0);
  const [isCaptchaVisible, setIsCaptchaVisible] = useState(false);
  const [captchaSessionKey, setCaptchaSessionKey] = useState(0);
  const [isSendingCode, setIsSendingCode] = useState(false);
  const [isVerifyingCode, setIsVerifyingCode] = useState(false);
  const [isCreatingAccount, setIsCreatingAccount] = useState(false);

  const normalizedEmail = normalizeEmail(email);
  const isPhoneFormatValid = E164_PHONE_PATTERN.test(phoneNumber);
  const isEmailValid = EMAIL_PATTERN.test(normalizedEmail);
  const isPasswordValid = password.length >= 8;
  const doPasswordsMatch = password === confirmPassword;
  const canSendCode = useMemo(
    () =>
      firstName.trim() !== '' &&
      lastName.trim() !== '' &&
      isEmailValid &&
      isPhoneFormatValid &&
      phoneAvailability === 'available' &&
      isPasswordValid &&
      confirmPassword !== '' &&
      doPasswordsMatch &&
      !isSendingCode,
    [
      confirmPassword,
      doPasswordsMatch,
      firstName,
      isEmailValid,
      isPasswordValid,
      isPhoneFormatValid,
      isSendingCode,
      lastName,
      phoneAvailability,
    ],
  );

  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }

    router.replace(user?.onboardingStatus === 'completed' ? '/' : '/onboarding');
  }, [isAuthenticated, user?.onboardingStatus]);

  useEffect(() => {
    if (!phoneNumber) {
      setPhoneAvailability('idle');
      return;
    }

    if (!isPhoneFormatValid) {
      setPhoneAvailability('invalid');
      return;
    }

    setPhoneAvailability('checking');

    const timer = setTimeout(() => {
      void registrationService
        .checkPhoneAvailability({ phone_number: phoneNumber })
        .then((response) => {
          setPhoneAvailability(response.isAvailable ? 'available' : 'unavailable');
        })
        .catch(() => {
          setPhoneAvailability('error');
        });
    }, 450);

    return () => clearTimeout(timer);
  }, [isPhoneFormatValid, phoneNumber]);

  useEffect(() => {
    if (!resendAvailableAt) {
      setResendCountdown(0);
      return;
    }

    const updateCountdown = () => {
      const nextCountdown = Math.max(
        0,
        Math.ceil((resendAvailableAt - Date.now()) / 1000),
      );
      setResendCountdown(nextCountdown);
    };

    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);

    return () => clearInterval(timer);
  }, [resendAvailableAt]);

  const phoneHelperText = (() => {
    if (!phoneNumber) {
      return 'Usaremos este número para identificar tu cuenta.';
    }

    if (phoneAvailability === 'checking') return 'Validando disponibilidad...';
    if (phoneAvailability === 'available') return 'Teléfono disponible.';
    if (phoneAvailability === 'unavailable') return undefined;
    if (phoneAvailability === 'error') return undefined;
    return undefined;
  })();

  const phoneError = (() => {
    if (!phoneNumber || phoneAvailability === 'idle' || phoneAvailability === 'checking') {
      return undefined;
    }

    if (phoneAvailability === 'invalid') return 'Ingresa un teléfono válido.';
    if (phoneAvailability === 'unavailable') return 'Este teléfono ya está registrado.';
    if (phoneAvailability === 'error') return 'No pudimos validar el teléfono. Intenta de nuevo.';
    return undefined;
  })();

  const validateForm = () => {
    if (!firstName.trim() || !lastName.trim()) {
      setFormError('Ingresa tu nombre y apellido.');
      return false;
    }

    if (!isEmailValid) {
      setFormError('Ingresa un correo electrónico válido.');
      return false;
    }

    if (!isPhoneFormatValid || phoneAvailability !== 'available') {
      setFormError(phoneError || 'Valida tu teléfono antes de continuar.');
      return false;
    }

    if (!isPasswordValid) {
      setFormError('Tu contraseña debe tener al menos 8 caracteres.');
      return false;
    }

    if (!doPasswordsMatch) {
      setFormError('Las contraseñas no coinciden.');
      return false;
    }

    return true;
  };

  const openCaptcha = () => {
    if (!validateForm()) {
      return;
    }

    setFormError(null);
    setCaptchaSessionKey((currentValue) => currentValue + 1);
    setIsCaptchaVisible(true);
  };

  const sendVerificationCode = async (captchaToken: string) => {
    setIsCaptchaVisible(false);
    setIsSendingCode(true);
    setFormError(null);
    setVerificationMessage(null);

    try {
      const response = await registrationService.sendEmailVerification({
        name: firstName.trim(),
        lastname: lastName.trim(),
        email: normalizedEmail,
        password,
        role: 'CLIENT',
        phone_number: phoneNumber,
        signup_session_id: signupSessionId,
        captcha_token: captchaToken,
      });

      setStep('verify-email');
      setVerificationCode('');
      setVerificationMessage(`Te enviamos un código a ${normalizedEmail}.`);
      setResendAvailableAt(Date.now() + response.nextCooldownSeconds * 1000);
    } catch (error) {
      const apiError = error as ApiError;
      setFormError(apiError.message || 'No pudimos enviar el código. Intenta de nuevo.');
    } finally {
      setIsSendingCode(false);
    }
  };

  const verifyAndCreateAccount = async () => {
    if (verificationCode.trim().length !== 6) {
      setFormError('Ingresa el código de 6 dígitos.');
      return;
    }

    setIsVerifyingCode(true);
    setFormError(null);
    setVerificationMessage(null);

    try {
      const verification = await registrationService.verifyEmail({
        email: normalizedEmail,
        code: verificationCode.trim(),
        signup_session_id: signupSessionId,
      });

      setIsCreatingAccount(true);

      const signupResponse = await registrationService.signup({
        name: firstName.trim(),
        lastname: lastName.trim(),
        email: normalizedEmail,
        password,
        role: 'CLIENT',
        phone_number: phoneNumber,
        signup_session_id: signupSessionId,
        email_verification_proof: verification.verification_proof,
      });

      const accessToken = signupResponse.access_token || signupResponse.token;
      const refreshToken = signupResponse.refresh_token;

      if (!accessToken || !refreshToken) {
        throw new Error('La respuesta de registro no incluyó una sesión válida.');
      }

      const authResult = await completeSignupSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });

      if (authResult.status !== 'success') {
        throw new Error('No fue posible iniciar sesión después del registro.');
      }

      router.replace('/onboarding');
    } catch (error) {
      const apiError = error as ApiError;
      setFormError(apiError.message || 'No pudimos crear tu cuenta. Intenta de nuevo.');
    } finally {
      setIsVerifyingCode(false);
      setIsCreatingAccount(false);
    }
  };

  const handleBackToDetails = () => {
    setStep('details');
    setVerificationCode('');
    setVerificationMessage(null);
    setFormError(null);
    setSignupSessionId(createSignupSessionId());
  };

  const handleCaptchaClose = () => {
    setIsCaptchaVisible(false);
    setIsSendingCode(false);
  };

  const passwordScore = (() => {
    if (!password) return 0;
    if (password.length < 8) return 1;
    if (/\d/.test(password) && /[a-z]/i.test(password)) {
      return password.length >= 12 ? 4 : 3;
    }
    return 2;
  })();
  const strengthTone =
    passwordScore <= 2
      ? aurora.tones.rose.tone
      : passwordScore === 3
        ? '#d97706'
        : aurora.tones.emerald.tone;
  const strengthInk =
    passwordScore === 1
      ? aurora.tones.rose.ink
      : passwordScore === 3
        ? aurora.tones.amber.ink
        : passwordScore === 4
          ? aurora.tones.emerald.ink
          : aurora.faint;
  const strengthLabel =
    passwordScore <= 1
      ? 'Mínimo 8 caracteres.'
      : passwordScore === 2
        ? 'Aceptable: suma números.'
        : passwordScore === 3
          ? 'Buena contraseña.'
          : 'Muy segura.';
  const resendBlocked = resendCountdown > 0 || isSendingCode;

  return (
    <View style={[styles.root, { backgroundColor: aurora.ground }]}>
      <AuthBackdrop width={width} height={height} />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.content,
            {
              paddingTop: insets.top + 18,
              paddingBottom: Math.max(insets.bottom + 28, 28),
            },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Volver al inicio de sesión"
              onPress={() => router.replace('/login')}
              style={[
                styles.backButton,
                {
                  backgroundColor: aurora.glass,
                  borderColor: aurora.glassBorder,
                  boxShadow: aurora.shadow,
                },
              ]}
            >
              <Ionicons name="chevron-back" size={20} color={aurora.text} />
            </Pressable>
            <View
              accessible
              accessibilityRole="image"
              accessibilityLabel="FitPilot"
              style={styles.headerLogo}
            >
              <Svg width={44} height={33} viewBox="300 237 420 317">
                <Circle cx={551.23} cy={326.53} r={22.67} fill="#67b6df" />
                <Path
                  fill={aurora.text}
                  d="m353.3 317.15 129 64.2c9.22 5.82 12.63 17.52 13.5 31.8-4.04-11.79-12.3-17.7-32.1-26.85l-119.85-57.15c5.7 26.55 19.69 45.45 43.35 62.1 7.35 6.9 53.65 24.87 88.05 37.95 10 4.86 15.73 14.37 16.95 28.8-2.25-5.7-13.96-12.47-29.25-17.55-33.97-11.98-59.92-22.98-73.35-30.15 8.47 30.77 30.46 50.93 66.15 60.3 33.95 7.85 45.4 27.78 42.88 55.2l45.52-99c9.9-35.5 1.19-61.96-29.76-77.6L308.59 246.8c4.37 30.32 15.2 51.28 44.7 70.35Z"
                />
                <Path
                  fill="#67b6df"
                  d="M710.3 413.9c-.22-30.36-18.45-49.05-49.5-51.6H550.85c10.88 15.67 13.5 34.65 9.9 58.2 9.19-5.08 27.6-5.61 50.76-4.4l7.44-27.74c.79-3.18 3.16-4.79 6.91-5.06h6.83c6.15 1.28 6.83 6 5.92 10.05l-16.71 64.26c-1.82 6.84-4.28 9.6-9.69 10.74h-4.5c-2.73-.62-5.14-1.49-6.38-3.43-1.17-1.83-1.27-4.64-.78-7.92l6.16-23H574.7c-8.1.9-13.57 4.43-18.6 8.55-6.18 5.49-10.99 12.4-14.2 20.95l-37.1 80.9h48.6l25.24-52.93.67-1.37h63.19c40.05-3.49 69.5-40.69 67.8-76.2Zm-67.35 44.7h-6.9c-4-.48-5.61-3.1-4.21-8.4l12.86-48.16c.3-3.04 2.23-3.93 4.85-3.94h7.5c3.16 1.11 3.89 2.9 3.5 6.37l-13.26 49.67c-.51 2.81-2.1 4.09-4.34 4.46Zm30.64-35.16-4.09 17.31c-.59 2.67-1.84 3.71-3.47 3.79h-4.33c-2.58-.12-4.21-1.46-3.2-6.13l4.28-16.37c.61-3.2 2.12-4.51 4.32-4.38l2.55.1c3.57.6 4.81 2.54 3.94 5.67Z"
                />
              </Svg>
            </View>
          </View>

          <Animated.View entering={FadeInDown.duration(560)} style={styles.titleBlock}>
            <Text style={[styles.title, scaledText.headerTitle, { color: aurora.text }]}>
              Crea tu cuenta
            </Text>
            <Text
              style={[styles.subtitle, scaledText.headerSubtitle, { color: aurora.muted }]}
            >
              Verifica tu correo y completa tu onboarding personalizado.
            </Text>
            <View style={styles.progressRow}>
              <Text
                style={[
                  styles.progressLabel,
                  scaledText.stepPillText,
                  { color: aurora.tones.blue.ink },
                ]}
              >
                {step === 'details'
                  ? '1 de 2 · Datos de cuenta'
                  : '2 de 2 · Verificación'}
              </Text>
              <View style={styles.progressSegments}>
                <LinearGradient
                  colors={aurora.tones.blue.gradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.progressSegment}
                />
                {step === 'verify-email' ? (
                  <LinearGradient
                    colors={aurora.tones.blue.gradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.progressSegment}
                  />
                ) : (
                  <View
                    style={[styles.progressSegment, { backgroundColor: aurora.surface3 }]}
                  />
                )}
              </View>
            </View>
          </Animated.View>

          {formError ? (
            <Animated.View
              entering={FadeInDown.duration(420)}
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              style={[
                styles.errorCard,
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
                style={styles.errorIcon}
              />
              <Text
                style={[
                  styles.errorText,
                  scaledText.errorText,
                  { color: aurora.tones.rose.ink },
                ]}
              >
                {formError}
              </Text>
            </Animated.View>
          ) : null}

          {step === 'details' ? (
            <Animated.View entering={FadeInDown.duration(560).delay(60)}>
              <AuroraGlass radius={28} elevated style={styles.card}>
                <View style={styles.cardInner}>
                  <View style={styles.nameRow}>
                    <RegisterTextField
                      label="Nombre"
                      placeholder="Tu nombre"
                      value={firstName}
                      onChangeText={(value) => {
                        setFirstName(value);
                        setFormError(null);
                      }}
                      autoComplete="given-name"
                      containerStyle={styles.nameField}
                    />
                    <RegisterTextField
                      label="Apellido"
                      placeholder="Tu apellido"
                      value={lastName}
                      onChangeText={(value) => {
                        setLastName(value);
                        setFormError(null);
                      }}
                      autoComplete="family-name"
                      containerStyle={styles.nameField}
                    />
                  </View>

                  <RegisterTextField
                    label="Correo electrónico"
                    placeholder="tu@email.com"
                    value={email}
                    onChangeText={(value) => {
                      setEmail(value);
                      setFormError(null);
                    }}
                    autoCapitalize="none"
                    autoComplete="email"
                    keyboardType="email-address"
                    icon="mail-outline"
                    invalid={Boolean(email.trim() && !isEmailValid)}
                    containerStyle={styles.spacedField}
                  />

                  <PhoneField
                    value={phoneNumber}
                    onChangeValue={(value) => {
                      setPhoneNumber(value);
                      setFormError(null);
                    }}
                    note={phoneError ?? phoneHelperText}
                    noteTone={
                      phoneError
                        ? 'rose'
                        : phoneAvailability === 'available'
                          ? 'emerald'
                          : 'faint'
                    }
                  />

                  <RegisterTextField
                    label="Contraseña"
                    placeholder="Mínimo 8 caracteres"
                    value={password}
                    onChangeText={(value) => {
                      setPassword(value);
                      setFormError(null);
                    }}
                    secureTextEntry
                    autoComplete="new-password"
                    icon="lock-closed-outline"
                    invalid={Boolean(password && !isPasswordValid)}
                    containerStyle={styles.spacedField}
                  />
                  <View style={styles.strengthBars} accessibilityElementsHidden>
                    {[1, 2, 3, 4].map((level) => (
                      <View
                        key={level}
                        style={[
                          styles.strengthBar,
                          {
                            backgroundColor:
                              passwordScore >= level ? strengthTone : aurora.surface3,
                          },
                        ]}
                      />
                    ))}
                  </View>
                  <Text style={[styles.strengthLabel, { color: strengthInk }]}>
                    {strengthLabel}
                  </Text>

                  <RegisterTextField
                    label="Confirmar contraseña"
                    placeholder="Repite tu contraseña"
                    value={confirmPassword}
                    onChangeText={(value) => {
                      setConfirmPassword(value);
                      setFormError(null);
                    }}
                    secureTextEntry
                    autoComplete="new-password"
                    icon="lock-closed-outline"
                    invalid={Boolean(confirmPassword && !doPasswordsMatch)}
                    containerStyle={styles.confirmField}
                  />
                  {confirmPassword && !doPasswordsMatch ? (
                    <Text
                      accessibilityRole="alert"
                      style={[styles.matchNote, { color: aurora.tones.rose.ink }]}
                    >
                      Las contraseñas no coinciden.
                    </Text>
                  ) : confirmPassword && doPasswordsMatch ? (
                    <Text style={[styles.matchNote, { color: aurora.tones.emerald.ink }]}>
                      Coinciden.
                    </Text>
                  ) : null}

                  <AuthPrimaryButton
                    title="Enviar código de verificación"
                    loadingTitle="Enviando código"
                    onPress={openCaptcha}
                    loading={isSendingCode}
                    disabled={!canSendCode}
                    style={styles.primaryAction}
                  />

                  <View style={styles.securityNote}>
                    <Ionicons
                      name="shield-checkmark-outline"
                      size={14}
                      color={aurora.faint}
                    />
                    <Text style={[styles.securityText, { color: aurora.faint }]}>
                      Antes del envío hay una verificación de seguridad.
                    </Text>
                  </View>
                </View>
              </AuroraGlass>
            </Animated.View>
          ) : (
            <Animated.View entering={FadeInDown.duration(560)}>
              <AuroraGlass radius={28} elevated style={styles.card}>
                <View style={styles.verifyInner}>
                  <View style={styles.verifyHeader}>
                    <LinearGradient
                      colors={aurora.tones.blue.gradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={[
                        styles.verifyIcon,
                        { boxShadow: `0px 12px 22px -12px ${aurora.tones.blue.tone}` },
                      ]}
                    >
                      <Ionicons
                        name="shield-checkmark-outline"
                        size={22}
                        color={aurora.onTone}
                      />
                    </LinearGradient>
                    <View style={styles.verifyCopy}>
                      <Text style={[styles.verifyTitle, { color: aurora.text }]}>
                        Verifica tu correo
                      </Text>
                      <Text
                        style={[
                          styles.verifySubtitle,
                          scaledText.cardSubtitle,
                          { color: aurora.muted },
                        ]}
                      >
                        Captura el código de 6 dígitos que enviamos a{' '}
                        <Text style={[{ color: aurora.text }, auroraFont('bold')]}>
                          {normalizedEmail}
                        </Text>
                        .
                      </Text>
                    </View>
                  </View>

                  {verificationMessage ? (
                    <View
                      style={[
                        styles.successCard,
                        { backgroundColor: aurora.tones.emerald.soft },
                      ]}
                    >
                      <Ionicons
                        name="checkmark-circle"
                        size={15}
                        color={aurora.tones.emerald.ink}
                      />
                      <Text
                        style={[
                          styles.successText,
                          { color: aurora.tones.emerald.ink },
                        ]}
                      >
                        {verificationMessage}
                      </Text>
                    </View>
                  ) : null}

                  <View style={styles.codeBoxes}>
                    {[0, 1, 2, 3, 4, 5].map((index) => {
                      const character = verificationCode[index];
                      const active = index === verificationCode.length;
                      return (
                        <View
                          key={index}
                          style={[
                            styles.codeBox,
                            {
                              backgroundColor: aurora.surface,
                              borderColor: active
                                ? aurora.tones.blue.tone
                                : character
                                  ? aurora.tones.blue.line
                                  : aurora.borderStrong,
                              boxShadow: active
                                ? `0px 0px 0px 4px ${aurora.tones.blue.soft}`
                                : undefined,
                            },
                          ]}
                        >
                          <Text style={[styles.codeDigit, { color: aurora.text }]}>
                            {character ?? ''}
                          </Text>
                          {active ? (
                            <View
                              style={[
                                styles.caret,
                                { backgroundColor: aurora.tones.blue.tone },
                              ]}
                            />
                          ) : null}
                        </View>
                      );
                    })}
                    <TextInput
                      accessibilityLabel="Código de verificación"
                      value={verificationCode}
                      onChangeText={(value) => {
                        setVerificationCode(value.replace(/\D/g, '').slice(0, 6));
                        setFormError(null);
                      }}
                      keyboardType="number-pad"
                      maxLength={6}
                      style={styles.codeInputOverlay}
                    />
                  </View>

                  <AuthPrimaryButton
                    title="Crear cuenta"
                    loadingTitle="Creando cuenta"
                    onPress={verifyAndCreateAccount}
                    loading={isVerifyingCode || isCreatingAccount}
                    disabled={verificationCode.trim().length !== 6}
                    style={styles.createButton}
                  />

                  <View pointerEvents={resendBlocked ? 'none' : 'auto'}>
                    <AuthSecondaryButton
                      title={
                        resendCountdown > 0
                          ? `Reenviar código en ${resendCountdown} s`
                          : 'Reenviar código'
                      }
                      onPress={openCaptcha}
                      style={[
                        styles.resendButton,
                        resendBlocked ? styles.resendButtonDisabled : null,
                        {
                          backgroundColor: aurora.tones.blue.soft,
                          borderColor: aurora.tones.blue.line,
                        },
                      ]}
                    />
                  </View>

                  <Pressable onPress={handleBackToDetails} style={styles.editButton}>
                    <Text style={[styles.editText, { color: aurora.muted }]}>
                      Editar datos de cuenta
                    </Text>
                  </Pressable>
                </View>
              </AuroraGlass>
            </Animated.View>
          )}

          <Pressable onPress={() => router.replace('/login')} style={styles.signInLink}>
            <Text
              style={[
                styles.signInText,
                scaledText.signInText,
                { color: aurora.text },
              ]}
            >
              ¿Ya tienes cuenta?{' '}
              <Text style={[{ color: aurora.tones.blue.ink }, auroraFont('extrabold')]}>
                Inicia sesión
              </Text>
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>

      <TurnstileChallengeModal
        key={captchaSessionKey}
        visible={isCaptchaVisible}
        onClose={handleCaptchaClose}
        onToken={sendVerificationCode}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  headerLogo: {
    marginLeft: 'auto',
  },
  titleBlock: {
    marginTop: 18,
  },
  title: {
    ...auroraFont('extrabold'),
    lineHeight: 33,
    letterSpacing: -0.75,
  },
  subtitle: {
    ...auroraFont('medium'),
    marginTop: 8,
    lineHeight: 22,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 16,
  },
  progressLabel: {
    ...auroraFont('extrabold'),
  },
  progressSegments: {
    flex: 1,
    flexDirection: 'row',
    gap: 4,
  },
  progressSegment: {
    flex: 1,
    height: 6,
    borderRadius: 3,
  },
  errorCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  errorIcon: {
    marginTop: 1,
  },
  errorText: {
    ...auroraFont('semibold'),
    flex: 1,
    lineHeight: 19,
  },
  card: {
    marginTop: 16,
  },
  cardInner: {
    paddingHorizontal: 18,
    paddingTop: 20,
    paddingBottom: 20,
  },
  verifyInner: {
    paddingHorizontal: 18,
    paddingTop: 22,
    paddingBottom: 18,
  },
  nameRow: {
    flexDirection: 'row',
    gap: 10,
  },
  nameField: {
    flex: 1,
    minWidth: 0,
  },
  spacedField: {
    marginTop: 14,
  },
  confirmField: {
    marginTop: 12,
  },
  fieldLabel: {
    ...auroraFont('bold'),
    fontSize: 13,
    lineHeight: 17,
  },
  fieldBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 52,
    marginTop: 7,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1,
  },
  fieldIcon: {
    flexShrink: 0,
  },
  fieldInput: {
    ...auroraFont('medium'),
    flex: 1,
    minWidth: 0,
    height: '100%',
    fontSize: 15,
    ...Platform.select({
      android: { includeFontPadding: false, textAlignVertical: 'center' as const },
    }),
  },
  fieldInputWithToggle: {
    paddingRight: 44,
  },
  passwordBox: {
    paddingRight: 5,
  },
  fieldNote: {
    ...auroraFont('semibold'),
    marginTop: 6,
    marginHorizontal: 2,
    fontSize: 12,
    lineHeight: 16,
  },
  reveal: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  phoneBox: {
    paddingLeft: 6,
    paddingRight: 14,
    gap: 10,
  },
  phoneInput: {
    fontVariant: ['tabular-nums'],
  },
  countryChip: {
    height: 40,
    paddingHorizontal: 10,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countryChipText: {
    ...auroraFont('extrabold'),
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  strengthBars: {
    flexDirection: 'row',
    gap: 4,
    marginTop: 8,
  },
  strengthBar: {
    flex: 1,
    height: 5,
    borderRadius: 3,
  },
  strengthLabel: {
    ...auroraFont('semibold'),
    marginTop: 6,
    marginHorizontal: 2,
    fontSize: 12,
    lineHeight: 16,
  },
  matchNote: {
    ...auroraFont('bold'),
    marginTop: 6,
    marginHorizontal: 2,
    fontSize: 12,
    lineHeight: 16,
  },
  primaryAction: {
    marginTop: 18,
  },
  securityNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 10,
  },
  securityText: {
    ...auroraFont('regular'),
    fontSize: 12,
    lineHeight: 17,
  },
  verifyHeader: {
    flexDirection: 'row',
    gap: 12,
  },
  verifyIcon: {
    width: 46,
    height: 46,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifyCopy: {
    flex: 1,
    minWidth: 0,
  },
  verifyTitle: {
    ...auroraFont('extrabold'),
    fontSize: 19,
    lineHeight: 24,
  },
  verifySubtitle: {
    ...auroraFont('medium'),
    marginTop: 4,
    lineHeight: 20,
  },
  successCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 13,
  },
  successText: {
    ...auroraFont('bold'),
    flex: 1,
    fontSize: 12.5,
    lineHeight: 17,
  },
  codeBoxes: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 16,
  },
  codeBox: {
    flex: 1,
    height: 58,
    borderRadius: 16,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeDigit: {
    ...auroraFont('extrabold'),
    fontSize: 24,
    lineHeight: 28,
    fontVariant: ['tabular-nums'],
  },
  caret: {
    width: 2,
    height: 22,
    borderRadius: 1,
  },
  codeInputOverlay: {
    position: 'absolute',
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    opacity: 0,
    fontSize: 16,
  },
  createButton: {
    marginTop: 18,
  },
  resendButton: {
    marginTop: 10,
    height: 46,
    borderRadius: 15,
  },
  resendButtonDisabled: {
    opacity: 0.55,
  },
  editButton: {
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editText: {
    ...auroraFont('bold'),
    fontSize: 14,
  },
  signInLink: {
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
  },
  signInText: {
    ...auroraFont('bold'),
    textAlign: 'center',
  },
});
