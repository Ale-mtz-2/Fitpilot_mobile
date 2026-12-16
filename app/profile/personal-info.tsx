import React, { useEffect, useState } from 'react';
import {
  Alert,
  Image,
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
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LoadingSpinner } from '../../src/components/common';
import {
  AuroraBackdrop,
  AuroraButton,
  AuroraCard,
  AuroraDetailHeader,
  AuroraTextField,
} from '../../src/components/aurora';
import { CountryPicker, type CountryItem } from '../../src/vendor/countryPicker';
import { auroraFont, useAurora } from '../../src/theme/aurora';
import {
  buildE164Phone,
  DEFAULT_PHONE_COUNTRY,
  sanitizePhoneDigits,
  splitE164Phone,
} from '../../src/utils/phone';
import { updateCurrentUser } from '../../src/services/account';
import { useAuthStore } from '../../src/store/authStore';

type FormState = {
  name: string;
  lastname: string;
  phoneNumber: string;
};

type FormErrors = {
  name?: string;
  lastname?: string;
  phoneNumber?: string;
};

/** Chip «MX +52» + número nacional, guardado en E164 para no tocar el resto del formulario. */
const PhoneField = ({
  value,
  onChangeValue,
  error,
  helperText,
}: {
  value: string;
  onChangeValue: (value: string) => void;
  error?: string;
  helperText?: string;
}) => {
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

  return (
    <View style={styles.spacedGroup}>
      <Text style={[styles.fieldLabel, { color: aurora.text }]}>Teléfono</Text>
      <View
        style={[
          styles.phoneBox,
          {
            backgroundColor: aurora.surface2,
            borderColor: error
              ? aurora.tones.rose.tone
              : focused
                ? aurora.tones.blue.tone
                : aurora.borderStrong,
            boxShadow: focused
              ? `0px 0px 0px 4px ${error ? aurora.tones.rose.soft : aurora.tones.blue.soft}`
              : undefined,
          },
        ]}
      >
        <Pressable
          onPress={() => setPickerVisible(true)}
          accessibilityRole="button"
          accessibilityLabel="Cambiar país"
          style={[styles.countryChip, { backgroundColor: aurora.surface }]}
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
      {error ? (
        <Text
          accessibilityRole="alert"
          style={[styles.fieldNote, { color: aurora.tones.rose.ink }]}
        >
          {error}
        </Text>
      ) : helperText ? (
        <Text style={[styles.fieldNote, { color: aurora.faint }]}>{helperText}</Text>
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

export default function PersonalInfoScreen() {
  const { user, refreshUser } = useAuthStore();
  const aurora = useAurora();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formState, setFormState] = useState<FormState>({
    name: '',
    lastname: '',
    phoneNumber: '',
  });
  const [errors, setErrors] = useState<FormErrors>({});

  useEffect(() => {
    if (!user) {
      return;
    }

    setFormState({
      name: user.firstName ?? '',
      lastname: user.lastName ?? '',
      phoneNumber: user.phoneNumber ?? '',
    });
  }, [user]);

  const validateForm = () => {
    const nextErrors: FormErrors = {};

    if (!formState.name.trim()) {
      nextErrors.name = 'El nombre es obligatorio.';
    }

    if (!formState.lastname.trim()) {
      nextErrors.lastname = 'Los apellidos son obligatorios.';
    }

    if (!formState.phoneNumber.trim()) {
      nextErrors.phoneNumber = 'El teléfono es obligatorio.';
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
      await updateCurrentUser({
        name: formState.name.trim(),
        lastname: formState.lastname.trim(),
        phone_number: formState.phoneNumber.trim(),
      });

      await refreshUser();

      Alert.alert(
        'Éxito',
        'Tu información personal se actualizó correctamente.',
        [{ text: 'OK', onPress: () => router.back() }],
      );
    } catch (error: any) {
      Alert.alert('Error', error.message || 'No fue posible actualizar tu perfil.');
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

  const header = (
    <View style={styles.headerWrap}>
      <AuroraDetailHeader
        eyebrow="Perfil · cuenta"
        title="Información personal"
        subtitle="Actualiza tu nombre, apellidos y teléfono de contacto."
        tone="blue"
        titleSize={26}
        onBack={handleBack}
        backLabel="Volver a Perfil"
      />
    </View>
  );

  if (!user) {
    return (
      <View style={[styles.root, { backgroundColor: aurora.ground }]}>
        <AuroraBackdrop width={width} height={520} palette="profile" />
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          {header}
          <ScrollView
            style={styles.flex}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <AuroraCard elevated radius={26} padding={16} style={styles.card}>
              <LoadingSpinner text="Cargando perfil..." color={aurora.tones.blue.tone} />
            </AuroraCard>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    );
  }

  const nameInitial = (formState.name.trim()[0] ?? user.displayName.trim()[0] ?? '').toUpperCase();
  const lastnameInitial = (
    formState.lastname.trim()[0] ??
    user.displayName.trim().split(/\s+/)[1]?.[0] ??
    ''
  ).toUpperCase();
  const initials = `${nameInitial}${lastnameInitial}` || user.email.trim()[0]?.toUpperCase() || '?';
  const phoneVerified = user.isPhoneVerified;

  return (
    <View style={[styles.root, { backgroundColor: aurora.ground }]}>
      <AuroraBackdrop width={width} height={520} palette="profile" />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {header}
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View entering={FadeInDown.duration(560)}>
            <View
              accessible
              accessibilityLabel={`Foto de perfil de ${user.displayName}`}
              accessibilityRole="image"
              style={styles.avatarWrap}
            >
              <View style={styles.avatarRing}>
                <LinearGradient
                  colors={['#2563eb', '#7c3aed', '#059669', '#2563eb']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={StyleSheet.absoluteFill}
                />
                <View style={[styles.avatarInner, { backgroundColor: aurora.ground }]}>
                  {user.profilePictureUrl ? (
                    <Image
                      source={{ uri: user.profilePictureUrl }}
                      style={styles.avatarImage}
                      resizeMode="cover"
                    />
                  ) : (
                    <LinearGradient
                      colors={['#ec4899', '#7c3aed']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.avatarFallback}
                    >
                      <Text style={styles.avatarInitials}>{initials}</Text>
                    </LinearGradient>
                  )}
                </View>
              </View>
            </View>
          </Animated.View>

          <Animated.View entering={FadeInDown.duration(560).delay(60)}>
            <AuroraCard elevated radius={26} padding={16} style={styles.card}>
              <AuroraTextField
                label="Nombre"
                tone="blue"
                value={formState.name}
                onChangeText={(value) => {
                  setFormState((current) => ({ ...current, name: value }));
                  setErrors((current) => ({ ...current, name: undefined }));
                }}
                error={errors.name}
                autoCapitalize="words"
                autoComplete="given-name"
              />

              <AuroraTextField
                label="Apellidos"
                tone="blue"
                value={formState.lastname}
                onChangeText={(value) => {
                  setFormState((current) => ({ ...current, lastname: value }));
                  setErrors((current) => ({ ...current, lastname: undefined }));
                }}
                error={errors.lastname}
                autoCapitalize="words"
                autoComplete="family-name"
                style={styles.spacedGroup}
              />

              <View style={styles.spacedGroup}>
                <Text style={[styles.fieldLabel, { color: aurora.text }]}>Correo electrónico</Text>
                <View
                  style={[styles.emailBox, { backgroundColor: aurora.surface3 }]}
                  accessible
                  accessibilityLabel={`Correo electrónico: ${user.email}`}
                >
                  <Text numberOfLines={1} style={[styles.emailValue, { color: aurora.muted }]}>
                    {user.email}
                  </Text>
                  <Ionicons name="lock-closed-outline" size={16} color={aurora.faint} />
                </View>
                <Text style={[styles.emailHint, { color: aurora.faint }]}>
                  Es tu usuario de acceso; no se edita aquí.
                </Text>
              </View>

              <PhoneField
                value={formState.phoneNumber}
                onChangeValue={(value) => {
                  setFormState((current) => ({ ...current, phoneNumber: value }));
                  setErrors((current) => ({ ...current, phoneNumber: undefined }));
                }}
                error={errors.phoneNumber}
                helperText="Si cambias tu número, quedará pendiente de verificación."
              />

              <View
                accessible
                accessibilityLabel={phoneVerified ? 'Número verificado' : 'Número pendiente de verificación'}
                style={[
                  styles.statusBadge,
                  {
                    backgroundColor: phoneVerified
                      ? aurora.tones.emerald.soft
                      : aurora.tones.amber.soft,
                  },
                ]}
              >
                <Ionicons
                  name={phoneVerified ? 'checkmark' : 'alert-circle-outline'}
                  size={13}
                  color={phoneVerified ? aurora.tones.emerald.ink : aurora.tones.amber.ink}
                />
                <Text
                  style={[
                    styles.statusBadgeText,
                    {
                      color: phoneVerified
                        ? aurora.tones.emerald.ink
                        : aurora.tones.amber.ink,
                    },
                  ]}
                >
                  {phoneVerified ? 'Número verificado' : 'Número pendiente de verificación'}
                </Text>
              </View>
            </AuroraCard>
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
            label="Guardar cambios"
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
  avatarWrap: {
    alignItems: 'center',
  },
  avatarRing: {
    width: 96,
    height: 96,
    borderRadius: 48,
    overflow: 'hidden',
  },
  avatarInner: {
    position: 'absolute',
    left: 3,
    top: 3,
    width: 90,
    height: 90,
    borderRadius: 45,
    overflow: 'hidden',
  },
  avatarImage: {
    width: 90,
    height: 90,
  },
  avatarFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    ...auroraFont('extrabold'),
    fontSize: 30,
    lineHeight: 36,
    color: '#ffffff',
  },
  card: {
    marginTop: 18,
    paddingVertical: 18,
  },
  spacedGroup: {
    marginTop: 14,
  },
  fieldLabel: {
    ...auroraFont('bold'),
    fontSize: 13,
    lineHeight: 17,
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
  phoneBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 52,
    marginTop: 7,
    paddingLeft: 6,
    paddingRight: 14,
    borderRadius: 16,
    borderWidth: 1,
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
  fieldNote: {
    ...auroraFont('semibold'),
    marginTop: 6,
    marginHorizontal: 2,
    fontSize: 12,
    lineHeight: 16,
  },
  emailBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 52,
    marginTop: 7,
    paddingHorizontal: 14,
    borderRadius: 16,
  },
  emailValue: {
    ...auroraFont('semibold'),
    flex: 1,
    minWidth: 0,
    fontSize: 15.5,
  },
  emailHint: {
    ...auroraFont('regular'),
    marginTop: 6,
    marginHorizontal: 2,
    fontSize: 12,
    lineHeight: 16,
  },
  statusBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 26,
    marginTop: 8,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  statusBadgeText: {
    ...auroraFont('extrabold'),
    fontSize: 12,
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
