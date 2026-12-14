import React, { useEffect, useState } from 'react';
import {
  Alert,
  View,
  Text,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Linking,
  Pressable,
  useWindowDimensions,
} from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuthStore } from '../src/store/authStore';
import { AuthBackdrop } from '../src/components/auth/AuthBackdrop';
import { AuthBrand } from '../src/components/auth/AuthBrand';
import { AuthPrimaryButton, AuthSecondaryButton } from '../src/components/auth/AuthButtons';
import { AuthTextField } from '../src/components/auth/AuthTextField';
import { BrandWordmark } from '../src/components/auth/BrandWordmark';
import { TurnstileChallengeModal } from '../src/components/auth/TurnstileChallengeModal';
import { clientForgotPasswordUrl } from '../src/constants/support';
import { auroraFont, useAurora } from '../src/theme/aurora';
import { isSmallScreen, isVerySmallScreen } from '../src/utils/responsive';
import type { LoginCredentials } from '../src/types';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isCaptchaVisible, setIsCaptchaVisible] = useState(false);
  const [captchaSessionKey, setCaptchaSessionKey] = useState(0);
  const [pendingCredentials, setPendingCredentials] = useState<LoginCredentials | null>(null);
  const { login, isLoading, error, clearError, isAuthenticated, user } = useAuthStore();
  const aurora = useAurora();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const smallScreen = isSmallScreen(width);
  const verySmallScreen = isVerySmallScreen(width);

  useEffect(() => {
    if (isAuthenticated) {
      if (user?.onboardingStatus !== 'completed') {
        router.replace('/onboarding');
        return;
      }

      router.replace('/');
    }
  }, [isAuthenticated, user?.onboardingStatus]);

  const handleChangeEmail = (value: string) => {
    if (error) {
      clearError();
    }

    setEmail(value);
  };

  const handleChangePassword = (value: string) => {
    if (error) {
      clearError();
    }

    setPassword(value);
  };

  const submitLogin = async (credentials: LoginCredentials) => {
    const normalizedCredentials = {
      email: credentials.email.trim(),
      password: credentials.password,
      captchaToken: credentials.captchaToken,
    };
    const result = await login(normalizedCredentials);

    if (result.status === 'success') {
      setPendingCredentials(null);
      setIsCaptchaVisible(false);
      router.replace('/');
      return;
    }

    if (result.status === 'captcha_required') {
      setPendingCredentials({
        email: normalizedCredentials.email,
        password: normalizedCredentials.password,
      });
      setCaptchaSessionKey((current) => current + 1);
      setIsCaptchaVisible(true);
      return;
    }

    setPendingCredentials(null);
    setIsCaptchaVisible(false);
  };

  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) {
      return;
    }

    await submitLogin({ email, password });
  };

  const handleCaptchaToken = async (token: string) => {
    if (!pendingCredentials) {
      setIsCaptchaVisible(false);
      return;
    }

    setIsCaptchaVisible(false);
    await submitLogin({
      ...pendingCredentials,
      captchaToken: token,
    });
  };

  const handleForgotPassword = async () => {
    if (!clientForgotPasswordUrl) {
      Alert.alert(
        'Enlace no disponible',
        'Todavía no hay una URL configurada para restablecer la contraseña.',
      );
      return;
    }

    try {
      await Linking.openURL(clientForgotPasswordUrl);
    } catch (forgotPasswordError) {
      if (__DEV__) {
        console.warn('[Auth] forgot password link error', forgotPasswordError);
      }

      Alert.alert(
        'No se pudo abrir el enlace',
        'Intenta de nuevo en unos minutos o contacta a soporte.',
      );
    }
  };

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
              paddingTop: insets.top + (smallScreen ? 16 : 24),
              paddingBottom: Math.max(insets.bottom + 24, 32),
            },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.spacerTop} />

          <Animated.View entering={FadeInDown.duration(560)}>
            <AuthBrand compact={verySmallScreen} />
          </Animated.View>

          {/* The fields sit straight on the backdrop, with no card around them. */}
          <Animated.View entering={FadeInDown.duration(560).delay(80)} style={styles.form}>
            <AuthTextField
              label="Correo electrónico"
              value={email}
              onChangeText={handleChangeEmail}
              invalid={Boolean(error)}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
            />
            <AuthTextField
              label="Contraseña"
              value={password}
              onChangeText={handleChangePassword}
              invalid={Boolean(error)}
              secureTextEntry
              autoComplete="password"
              textContentType="password"
            />

            {error ? (
              <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>
                <Ionicons name="alert-circle-outline" size={16} color={aurora.tones.rose.ink} style={styles.errorIcon} />
                <Text style={[styles.errorText, { color: aurora.tones.rose.ink }]}>{error}</Text>
              </View>
            ) : null}

            <AuthPrimaryButton
              title="Iniciar sesión"
              loadingTitle="Iniciando sesión"
              onPress={handleLogin}
              loading={isLoading}
              disabled={!email.trim() || !password.trim()}
              style={styles.loginButton}
            />

            <Pressable
              onPress={handleForgotPassword}
              accessibilityRole="link"
              style={styles.forgotPassword}
            >
              <Text style={[styles.forgotPasswordText, { color: aurora.text }]}>
                Olvidé mi contraseña
              </Text>
            </Pressable>
          </Animated.View>

          <View style={styles.spacerBottom} />

          <Animated.View entering={FadeInDown.duration(560).delay(160)} style={styles.footer}>
            <AuthSecondaryButton
              title="Crear cuenta nueva"
              onPress={() => router.push('/register')}
              style={styles.createAccount}
            />
            <Text style={[styles.professionalNote, { color: aurora.muted }]}>
              {'¿Ya trabajas con un profesional?\nUsa el mismo correo que compartiste con él.'}
            </Text>
            <View accessible accessibilityRole="image" accessibilityLabel="FitPilot" style={styles.signature}>
              <BrandWordmark width={86} color={aurora.muted} />
            </View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>

      <TurnstileChallengeModal
        key={captchaSessionKey}
        visible={isCaptchaVisible}
        onClose={() => setIsCaptchaVisible(false)}
        onToken={handleCaptchaToken}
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
    paddingHorizontal: 24,
  },
  spacerTop: {
    flexGrow: 1,
    flexBasis: 0,
    minHeight: 12,
  },
  spacerBottom: {
    flexGrow: 1.4,
    flexBasis: 0,
    minHeight: 28,
  },
  form: {
    marginTop: 34,
    gap: 12,
  },
  error: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 4,
  },
  errorIcon: {
    marginTop: 1,
  },
  errorText: {
    ...auroraFont('semibold'),
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  loginButton: {
    marginTop: 6,
  },
  forgotPassword: {
    alignSelf: 'center',
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 12,
    marginTop: -4,
  },
  forgotPasswordText: {
    ...auroraFont('bold'),
    fontSize: 14,
  },
  footer: {
    alignItems: 'center',
  },
  createAccount: {
    alignSelf: 'stretch',
  },
  professionalNote: {
    ...auroraFont('medium'),
    marginTop: 12,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  signature: {
    marginTop: 22,
  },
});
