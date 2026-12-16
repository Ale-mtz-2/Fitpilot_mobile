import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { spacing } from '../../constants/colors';
import { useAppTheme, useThemedStyles, type AppTheme } from '../../theme';
import { auroraFont, getAuroraTokens } from '../../theme/aurora';
import { pickProfileImageFromLibrary } from '../../utils/profileImagePicker';
import { AuroraButton, AuroraIconButton } from '../aurora';
import { clamp } from '../../utils/math';

interface ProfileImagePreviewModalProps {
  visible: boolean;
  imageUrl?: string | null;
  title?: string | null;
  onClose: () => void;
  onChangeImage?: (uri: string) => Promise<void> | void;
  isUploading?: boolean;
}

export const ProfileImagePreviewModal: React.FC<ProfileImagePreviewModalProps> = ({
  visible,
  imageUrl,
  title,
  onClose,
  onChangeImage,
  isUploading = false,
}) => {
  const { width, height } = useWindowDimensions();
  const { theme } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const aurora = getAuroraTokens(theme.isDark);
  const [hasImageError, setHasImageError] = useState(false);
  const [imageAspectRatio, setImageAspectRatio] = useState(1);
  const resolvedImageUrl = imageUrl ?? undefined;
  const canEditImage = Boolean(onChangeImage);
  const canRenderImage = Boolean(resolvedImageUrl) && !hasImageError;
  const modalWidth = Math.min(width - spacing.md * 2, 560);
  const stageWidth = Math.max(240, modalWidth - spacing.lg * 2);
  const maxStageHeight = Math.min(height * 0.56, 540);
  const minStageHeight = Math.min(maxStageHeight, 220);
  const stageHeight = clamp(
    stageWidth / Math.max(imageAspectRatio, 0.55),
    minStageHeight,
    maxStageHeight,
  );

  const handleDismiss = () => {
    if (isUploading) {
      return;
    }

    onClose();
  };

  const handlePickImage = async () => {
    if (!onChangeImage || isUploading) {
      return;
    }

    try {
      const result = await pickProfileImageFromLibrary();

      if (result.status === 'permission_denied') {
        Alert.alert(
          'Permiso requerido',
          'Necesitamos acceso a tu galería para actualizar tu foto de perfil.',
        );
        return;
      }

      if (result.status !== 'selected') {
        return;
      }

      await onChangeImage(result.uri);
    } catch (error) {
      if (__DEV__) {
        console.warn('[ProfileImagePreviewModal] change image failed', error);
      }

      Alert.alert(
        'No se pudo cambiar la foto',
        'Intenta de nuevo en un momento.',
      );
    }
  };

  useEffect(() => {
    setHasImageError(false);
  }, [imageUrl, visible]);

  useEffect(() => {
    let isCancelled = false;

    if (!visible || !resolvedImageUrl) {
      setImageAspectRatio(1);
      return undefined;
    }

    Image.getSize(
      resolvedImageUrl,
      (remoteWidth, remoteHeight) => {
        if (isCancelled || remoteWidth <= 0 || remoteHeight <= 0) {
          return;
        }

        setImageAspectRatio(remoteWidth / remoteHeight);
      },
      () => {
        if (!isCancelled) {
          setImageAspectRatio(1);
        }
      },
    );

    return () => {
      isCancelled = true;
    };
  }, [resolvedImageUrl, visible]);

  const emptyTitle = hasImageError
    ? 'No pudimos cargar esta foto.'
    : 'Aún no tienes foto de perfil.';
  const emptyText = hasImageError
    ? 'Puedes cerrar esta vista o elegir otra imagen.'
    : 'Agrega una foto para que tu perfil se vea más personal.';
  const emptyActionLabel = hasImageError ? 'Elegir otra foto' : 'Elegir una foto';
  const subtitle = canEditImage
    ? 'Puedes actualizarla desde aquí.'
    : 'Vista previa de tu foto actual.';
  const emptyTone = hasImageError ? aurora.tones.rose : aurora.tones.blue;
  const stageColors = theme.isDark
    ? (['#111b33', '#1d1230'] as const)
    : (['#eef2ff', '#fdf2f8'] as const);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={handleDismiss}
    >
      <View style={styles.overlay} pointerEvents="box-none">
        <Pressable
          style={styles.backdrop}
          onPress={handleDismiss}
          disabled={isUploading}
        />

        <View
          accessibilityViewIsModal
          accessibilityLabel="Foto de perfil"
          style={[styles.card, { maxWidth: modalWidth }]}
        >
          <View style={styles.header}>
            <View style={styles.headerCopy}>
              <Text style={styles.eyebrow}>Foto de perfil</Text>
              <Text numberOfLines={2} style={styles.title}>
                {title || 'Tu perfil'}
              </Text>
              <Text style={styles.subtitle}>{subtitle}</Text>
            </View>
            <AuroraIconButton
              icon="close"
              accessibilityLabel="Cerrar"
              disabled={isUploading}
              onPress={handleDismiss}
            />
          </View>

          <View style={styles.stageSection}>
            <LinearGradient
              colors={stageColors}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.stage, { height: stageHeight }]}
            >
              {canRenderImage ? (
                <Image
                  source={{ uri: resolvedImageUrl }}
                  style={styles.image}
                  resizeMode="contain"
                  accessibilityLabel="Tu foto de perfil actual"
                  onError={() => setHasImageError(true)}
                />
              ) : (
                <View style={styles.emptyState}>
                  <View
                    style={[
                      styles.emptyIconWrap,
                      { backgroundColor: emptyTone.soft, borderColor: emptyTone.line },
                    ]}
                  >
                    <Ionicons
                      name={hasImageError ? 'warning-outline' : 'image-outline'}
                      size={28}
                      color={emptyTone.ink}
                    />
                  </View>
                  <Text style={styles.emptyTitle}>{emptyTitle}</Text>
                  <Text style={styles.emptyText}>{emptyText}</Text>
                  {canEditImage ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={emptyActionLabel}
                      accessibilityState={{ disabled: isUploading }}
                      onPress={() => {
                        void handlePickImage();
                      }}
                      style={({ pressed }) => [
                        styles.inlineAction,
                        pressed ? styles.inlineActionPressed : null,
                        isUploading ? styles.actionDisabled : null,
                      ]}
                      disabled={isUploading}
                    >
                      <Ionicons
                        name="camera-outline"
                        size={16}
                        color={aurora.tones.blue.ink}
                      />
                      <Text style={styles.inlineActionText}>{emptyActionLabel}</Text>
                    </Pressable>
                  ) : null}
                </View>
              )}

              {isUploading ? (
                <View
                  accessible
                  accessibilityRole="progressbar"
                  accessibilityLabel="Subiendo tu foto"
                  style={styles.uploadingOverlay}
                >
                  <ActivityIndicator size="large" color="#ffffff" />
                  <Text style={styles.uploadingText}>Subiendo tu foto…</Text>
                </View>
              ) : null}
            </LinearGradient>
          </View>

          <View style={styles.footer}>
            {canEditImage ? (
              <>
                <AuroraButton
                  label="Cerrar"
                  variant="outline"
                  tone="neutral"
                  height={54}
                  onPress={handleDismiss}
                  disabled={isUploading}
                  style={styles.footerButton}
                />
                <AuroraButton
                  label="Cambiar foto"
                  icon="camera-outline"
                  height={54}
                  loading={isUploading}
                  onPress={() => {
                    void handlePickImage();
                  }}
                  style={styles.footerButtonWide}
                />
              </>
            ) : (
              <AuroraButton
                label="Cerrar"
                variant="outline"
                tone="neutral"
                height={54}
                onPress={handleDismiss}
                disabled={isUploading}
                style={styles.footerButton}
              />
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const createStyles = (theme: AppTheme) => {
  const aurora = getAuroraTokens(theme.isDark);
  return StyleSheet.create({
    overlay: {
      ...StyleSheet.absoluteFillObject,
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xl,
    },
    backdrop: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: 'rgba(6, 12, 24, 0.55)',
    },
    card: {
      position: 'relative',
      width: '100%',
      maxHeight: '92%',
      alignSelf: 'center',
      borderRadius: 32,
      backgroundColor: aurora.surface,
      borderWidth: 1,
      borderColor: aurora.border,
      overflow: 'hidden',
      boxShadow: '0px 40px 80px -40px rgba(6, 12, 24, 0.9)',
    },
    header: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
      paddingTop: 20,
      paddingLeft: 20,
      paddingRight: 16,
    },
    headerCopy: {
      flex: 1,
      minWidth: 0,
    },
    eyebrow: {
      ...auroraFont('extrabold'),
      fontSize: 11,
      lineHeight: 15,
      letterSpacing: 1.5,
      textTransform: 'uppercase',
      color: aurora.tones.blue.ink,
    },
    title: {
      ...auroraFont('extrabold'),
      marginTop: 4,
      fontSize: 22,
      lineHeight: 26,
      letterSpacing: -0.4,
      color: aurora.text,
    },
    subtitle: {
      ...auroraFont('medium'),
      marginTop: 3,
      fontSize: 13.5,
      lineHeight: 19,
      color: aurora.muted,
    },
    stageSection: {
      paddingHorizontal: spacing.md,
      paddingTop: spacing.md,
    },
    stage: {
      width: '100%',
      borderRadius: 26,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: aurora.border,
    },
    image: {
      width: '100%',
      height: '100%',
    },
    emptyState: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.xl,
    },
    emptyIconWrap: {
      width: 64,
      height: 64,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      marginBottom: spacing.md,
    },
    emptyTitle: {
      ...auroraFont('extrabold'),
      fontSize: 16,
      lineHeight: 21,
      color: aurora.text,
      textAlign: 'center',
    },
    emptyText: {
      ...auroraFont('medium'),
      marginTop: 4,
      fontSize: 13.5,
      lineHeight: 20,
      color: aurora.muted,
      textAlign: 'center',
      maxWidth: 250,
    },
    inlineAction: {
      marginTop: spacing.md,
      height: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingHorizontal: spacing.md,
      borderRadius: 14,
      backgroundColor: aurora.surface,
      borderWidth: 1,
      borderColor: aurora.tones.blue.line,
    },
    inlineActionPressed: {
      opacity: 0.8,
      transform: [{ scale: 0.97 }],
    },
    inlineActionText: {
      ...auroraFont('extrabold'),
      fontSize: 14,
      lineHeight: 19,
      color: aurora.tones.blue.ink,
    },
    uploadingOverlay: {
      ...StyleSheet.absoluteFillObject,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 12,
      backgroundColor: 'rgba(6, 12, 24, 0.45)',
    },
    uploadingText: {
      ...auroraFont('extrabold'),
      fontSize: 14,
      lineHeight: 19,
      color: '#ffffff',
    },
    footer: {
      flexDirection: 'row',
      gap: 10,
      paddingHorizontal: spacing.md,
      paddingTop: spacing.md,
      paddingBottom: spacing.md,
    },
    footerButton: {
      flex: 1,
    },
    footerButtonWide: {
      flex: 1.4,
    },
    actionDisabled: {
      opacity: 0.58,
    },
  });
};

export default ProfileImagePreviewModal;
