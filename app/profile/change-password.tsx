import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AuroraBackdrop,
  AuroraButton,
  AuroraCard,
  AuroraDetailHeader,
} from '../../src/components/aurora';
import { auroraFont, useAurora } from '../../src/theme/aurora';
import { changePassword } from '../../src/services/account';

type FormErrors = {
  currentPassword?: string;
  newPassword?: string;
  confirmPassword?: string;
};

type PasswordFieldProps = {
  label: string;
  placeholder: string;
  value: string;
  onChangeText: (value: string) => void;
  error?: string;
  invalid?: boolean;
  revealed: boolean;
  onToggleReveal: () => void;
  autoComplete: 'current-password' | 'new-password';
  style?: React.ComponentProps<typeof View>['style'];
};

/** Aurora password field: lock icon, a blue ring on focus and the shared show/hide eye. */
const PasswordField = ({
  label,
  placeholder,
  value,
  onChangeText,
  error,
  invalid = false,
  revealed,
  onToggleReveal,
  autoComplete,
  style,
}: PasswordFieldProps) => {
  const aurora = useAurora();
  const [focused, setFocused] = useState(false);
  const isInvalid = invalid || Boolean(error);

  return (
    <View style={style}>
      <Text style={[styles.fieldLabel, { color: aurora.text }]}>{label}</Text>
      <View
        style={[
          styles.fieldBox,
          {
            backgroundColor: aurora.surface2,
            borderColor: isInvalid
              ? aurora.tones.rose.tone
              : focused
                ? aurora.tones.blue.tone
                : aurora.borderStrong,
            boxShadow: focused
              ? `0px 0px 0px 4px ${isInvalid ? aurora.tones.rose.soft : aurora.tones.blue.soft}`
              : undefined,
          },
        ]}
      >
        <Ionicons
          name="lock-closed-outline"
          size={18}
          color={focused && !isInvalid ? aurora.tones.blue.ink : aurora.faint}
          style={styles.fieldIcon}
        />
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={aurora.faint}
          secureTextEntry={!revealed}
          autoComplete={autoComplete}
          selectionColor={aurora.tones.blue.tone}
          cursorColor={aurora.tones.blue.tone}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[styles.fieldInput, { color: aurora.text }]}
        />
        <Pressable
          onPress={onToggleReveal}
          accessibilityRole="button"
          accessibilityLabel={revealed ? 'Ocultar contraseñas' : 'Mostrar contraseñas'}
          style={styles.reveal}
        >
          <Ionicons
            name={revealed ? 'eye-off-outline' : 'eye-outline'}
            size={18}
            color={aurora.faint}
          />
        </Pressable>
      </View>
      {error ? (
        <Text
          accessibilityRole="alert"
          style={[styles.fieldError, { color: aurora.tones.rose.ink }]}
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
};

export default function ChangePasswordScreen() {
  const aurora = useAurora();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordsVisible, setPasswordsVisible] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validateForm = () => {
    const nextErrors: FormErrors = {};

    if (!currentPassword.trim()) {
      nextErrors.currentPassword = 'La contraseña actual es obligatoria.';
    }

    if (!newPassword.trim()) {
      nextErrors.newPassword = 'La nueva contraseña es obligatoria.';
    } else if (newPassword.trim().length < 6) {
      nextErrors.newPassword = 'La nueva contraseña debe tener al menos 6 caracteres.';
    } else if (newPassword === currentPassword) {
      nextErrors.newPassword = 'La nueva contraseña debe ser distinta a la actual.';
    }

    if (!confirmPassword.trim()) {
      nextErrors.confirmPassword = 'Confirma tu nueva contraseña.';
    } else if (confirmPassword !== newPassword) {
      nextErrors.confirmPassword = 'La confirmación no coincide con la nueva contraseña.';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validateForm()) {
      return;
    }

    setIsSubmitting(true);

    try {
      const result = await changePassword({
        currentPassword,
        newPassword,
      });

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');

      Alert.alert(
        'Éxito',
        result.sessions_closed
          ? 'Tu contraseña se actualizó y cerramos las demás sesiones activas.'
          : 'Tu contraseña se actualizó correctamente.',
        [{ text: 'OK', onPress: () => router.back() }],
      );
    } catch (error: any) {
      Alert.alert('Error', error.message || 'No fue posible actualizar tu contraseña.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  };

  const rules = [
    {
      label: 'Al menos 6 caracteres',
      met: newPassword.trim().length >= 6,
    },
    {
      label: 'Distinta a la actual',
      met: newPassword.length > 0 && newPassword !== currentPassword,
    },
    {
      label: 'La confirmación coincide',
      met: confirmPassword.length > 0 && confirmPassword === newPassword,
    },
  ];

  const togglePasswordsVisible = () => setPasswordsVisible((current) => !current);

  return (
    <View style={[styles.root, { backgroundColor: aurora.ground }]}>
      <AuroraBackdrop width={width} height={520} palette="profile" />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.headerWrap}>
          <AuroraDetailHeader
            eyebrow="Perfil · cuenta"
            title="Cambiar contraseña"
            subtitle="Mantendremos esta sesión activa y cerraremos las demás al guardar el cambio."
            tone="blue"
            titleSize={26}
            onBack={handleBack}
            backLabel="Volver a Perfil"
          />
        </View>

        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View entering={FadeInDown.duration(560)}>
            <AuroraCard elevated radius={26} padding={16} style={styles.card}>
              <PasswordField
                label="Contraseña actual"
                placeholder="Tu contraseña actual"
                value={currentPassword}
                onChangeText={(value) => {
                  setCurrentPassword(value);
                  setErrors((current) => ({ ...current, currentPassword: undefined }));
                }}
                error={errors.currentPassword}
                revealed={passwordsVisible}
                onToggleReveal={togglePasswordsVisible}
                autoComplete="current-password"
              />

              <PasswordField
                label="Nueva contraseña"
                placeholder="Mínimo 6 caracteres"
                value={newPassword}
                onChangeText={(value) => {
                  setNewPassword(value);
                  setErrors((current) => ({ ...current, newPassword: undefined }));
                }}
                error={errors.newPassword}
                revealed={passwordsVisible}
                onToggleReveal={togglePasswordsVisible}
                autoComplete="new-password"
                style={styles.spacedField}
              />

              <PasswordField
                label="Confirmar nueva contraseña"
                placeholder="Repite la nueva contraseña"
                value={confirmPassword}
                onChangeText={(value) => {
                  setConfirmPassword(value);
                  setErrors((current) => ({ ...current, confirmPassword: undefined }));
                }}
                error={errors.confirmPassword}
                invalid={
                  confirmPassword.length > 0 && confirmPassword !== newPassword
                }
                revealed={passwordsVisible}
                onToggleReveal={togglePasswordsVisible}
                autoComplete="new-password"
                style={styles.spacedField}
              />

              <View style={[styles.rules, { backgroundColor: aurora.surface2 }]}>
                {rules.map((rule) => (
                  <View
                    key={rule.label}
                    accessible
                    accessibilityLabel={`${rule.label}: ${rule.met ? 'cumplida' : 'pendiente'}`}
                    style={styles.ruleRow}
                  >
                    <View
                      style={[
                        styles.ruleMark,
                        rule.met
                          ? { backgroundColor: aurora.tones.emerald.tone }
                          : {
                              borderWidth: 1.5,
                              borderColor: aurora.borderStrong,
                            },
                      ]}
                    >
                      <Ionicons
                        name={rule.met ? 'checkmark' : 'remove'}
                        size={12}
                        color={rule.met ? '#ffffff' : aurora.faint}
                      />
                    </View>
                    <Text
                      style={[
                        styles.ruleText,
                        { color: rule.met ? aurora.tones.emerald.ink : aurora.muted },
                      ]}
                    >
                      {rule.label}
                    </Text>
                  </View>
                ))}
              </View>
            </AuroraCard>
          </Animated.View>

          <Animated.View entering={FadeInDown.duration(560).delay(60)}>
            <View
              style={[
                styles.sessionCallout,
                {
                  backgroundColor: aurora.tones.blue.soft,
                  borderColor: aurora.tones.blue.line,
                },
              ]}
            >
              <Ionicons
                name="phone-portrait-outline"
                size={20}
                color={aurora.tones.blue.ink}
                style={styles.sessionIcon}
              />
              <Text style={[styles.sessionText, { color: aurora.text }]}>
                <Text style={auroraFont('bold')}>Esta sesión sigue abierta.</Text>{' '}
                Al guardar cerraremos tu cuenta en los demás dispositivos.
              </Text>
            </View>
          </Animated.View>
        </ScrollView>

        <View
          style={[
            styles.footer,
            {
              backgroundColor: aurora.glass,
              borderTopColor: aurora.border,
              paddingBottom: insets.bottom + 16,
            },
          ]}
        >
          <AuroraButton
            label="Cancelar"
            variant="outline"
            tone="neutral"
            height={54}
            onPress={() => router.back()}
            style={styles.footerCancel}
          />
          <AuroraButton
            label="Actualizar contraseña"
            height={54}
            onPress={() => void handleSubmit()}
            loading={isSubmitting}
            style={styles.footerSave}
          />
        </View>
      </KeyboardAvoidingView>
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
  headerWrap: {
    paddingHorizontal: 16,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 20,
  },
  card: {
    paddingVertical: 18,
  },
  spacedField: {
    marginTop: 14,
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
    paddingLeft: 14,
    paddingRight: 5,
    borderRadius: 16,
    borderWidth: 1,
  },
  fieldIcon: {
    flexShrink: 0,
  },
  fieldInput: {
    ...auroraFont('semibold'),
    flex: 1,
    minWidth: 0,
    height: '100%',
    fontSize: 15.5,
    ...Platform.select({
      android: { includeFontPadding: false, textAlignVertical: 'center' as const },
    }),
  },
  reveal: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    flexShrink: 0,
  },
  fieldError: {
    ...auroraFont('bold'),
    marginTop: 6,
    marginHorizontal: 2,
    fontSize: 12,
    lineHeight: 16,
  },
  rules: {
    marginTop: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    gap: 8,
  },
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  ruleMark: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  ruleText: {
    ...auroraFont('semibold'),
    fontSize: 13,
    lineHeight: 17,
  },
  sessionCallout: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 22,
    borderWidth: 1,
  },
  sessionIcon: {
    marginTop: 1,
    flexShrink: 0,
  },
  sessionText: {
    ...auroraFont('medium'),
    flex: 1,
    fontSize: 13,
    lineHeight: 19.5,
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  footerCancel: {
    flex: 1,
  },
  footerSave: {
    flex: 1.5,
  },
});
