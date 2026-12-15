import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ProfileDetailScreen } from '../../src/components/profile/ProfileDetailScreen';
import { CareTeamSection } from '../../src/components/care-team';
import { useCareTeam } from '../../src/hooks/useCareTeam';
import { useAuthStore } from '../../src/store/authStore';
import { AuroraGlass, IconBadge } from '../../src/components/aurora';
import { useAppTheme, useThemedStyles } from '../../src/theme';
import { auroraFont, getAuroraTokens, useAurora } from '../../src/theme/aurora';
import type { AssignedProfessionalDomain } from '../../src/types';

type PlanTileProps = {
  label: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  tone: 'blue' | 'emerald';
  value: string;
};

const PlanTile = ({ label, icon, tone, value }: PlanTileProps) => {
  const aurora = useAurora();
  const styles = useThemedStyles(createStyles);
  const colors = aurora.tones[tone];

  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={styles.planTile}>
      <View style={styles.planTileLabelRow}>
        <Ionicons name={icon} size={13} color={colors.ink} />
        <Text style={[styles.planTileLabel, { color: colors.ink }]}>{label}</Text>
      </View>
      <Text numberOfLines={2} style={[styles.planTileValue, { color: aurora.text }]}>
        {value}
      </Text>
    </View>
  );
};

const firstContextPart = (contextLabel: string | null | undefined) =>
  contextLabel?.split('/')[0]?.trim() || null;

export default function ProfessionalsScreen() {
  const styles = useThemedStyles(createStyles);
  const aurora = useAurora();
  const user = useAuthStore((state) => state.user);
  const { summaries, errors, isLoading } = useCareTeam(user?.id ?? null);

  const trainingValue =
    isLoading && !summaries.training && !errors.training
      ? 'Cargando'
      : errors.training
        ? 'No disponible'
        : summaries.training?.status === 'assigned'
          ? (firstContextPart(summaries.training.contextLabel) ?? 'Seguimiento activo')
          : 'Sin asignar';
  const nutritionValue =
    isLoading && !summaries.nutrition && !errors.nutrition
      ? 'Cargando'
      : errors.nutrition
        ? 'No disponible'
        : summaries.nutrition?.status === 'assigned'
          ? (firstContextPart(summaries.nutrition.contextLabel) ?? 'Seguimiento activo')
          : 'Sin asignar';

  const handleOpenChat = () => {
    router.push('/(tabs)/chat');
  };

  const handleViewPlan = (domains: AssignedProfessionalDomain[]) => {
    router.push(domains.includes('training') ? '/(tabs)/workouts' : '/(tabs)/diet');
  };

  return (
    <ProfileDetailScreen
      backdrop="profile"
      title="Tus profesionales"
      subtitle="Ellos elaboran tus planes actuales."
    >
      <AuroraGlass elevated radius={24} padding={16}>
        <Text style={styles.plansTitle}>Planes activos</Text>
        <Text style={styles.plansText}>
          Quién lleva tu entrenamiento y tu nutrición dentro de tu plan actual.
        </Text>
        <View style={styles.planTiles}>
          <PlanTile label="Entreno" icon="barbell-outline" tone="blue" value={trainingValue} />
          <PlanTile
            label="Nutrición"
            icon="restaurant-outline"
            tone="emerald"
            value={nutritionValue}
          />
        </View>
      </AuroraGlass>

      <View style={styles.assignmentsSection}>
        <CareTeamSection
          summaries={summaries}
          errors={errors}
          isLoading={isLoading}
          variant="summary"
          title="Asignaciones actuales"
          onMessagePress={handleOpenChat}
          onViewPlanPress={handleViewPlan}
        />
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Buscar profesionales"
        onPress={() => router.push('/professionals')}
        style={({ pressed }) => [styles.searchRow, pressed ? styles.searchRowPressed : null]}
      >
        <IconBadge icon="search-outline" tone="blue" variant="soft" size={42} />
        <View style={styles.searchCopy}>
          <Text style={styles.searchTitle}>Buscar profesionales</Text>
          <Text style={styles.searchSubtitle}>
            Nutrición, entrenamiento, en línea o presencial
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={17} color={aurora.faint} />
      </Pressable>
    </ProfileDetailScreen>
  );
}

const createStyles = (theme: ReturnType<typeof useAppTheme>['theme']) => {
  const aurora = getAuroraTokens(theme.isDark);
  return StyleSheet.create({
    plansTitle: {
      ...auroraFont('extrabold'),
      fontSize: 15,
      lineHeight: 20,
      color: aurora.text,
    },
    plansText: {
      ...auroraFont('medium'),
      marginTop: 4,
      fontSize: 13,
      lineHeight: 20,
      color: aurora.muted,
    },
    planTiles: {
      flexDirection: 'row',
      gap: 8,
      marginTop: 12,
    },
    planTile: {
      flex: 1,
      minWidth: 0,
      padding: 12,
      borderRadius: 16,
      backgroundColor: aurora.surface,
    },
    planTileLabelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    planTileLabel: {
      ...auroraFont('extrabold'),
      fontSize: 11,
      lineHeight: 15,
      letterSpacing: 1.1,
      textTransform: 'uppercase',
    },
    planTileValue: {
      ...auroraFont('extrabold'),
      marginTop: 4,
      fontSize: 13.5,
      lineHeight: 18,
    },
    assignmentsSection: {
      marginTop: 24,
    },
    searchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      marginTop: 16,
      padding: 16,
      borderRadius: 22,
      backgroundColor: aurora.surface,
      borderWidth: 1,
      borderColor: aurora.border,
      boxShadow: aurora.shadow,
    },
    searchRowPressed: {
      opacity: 0.85,
      transform: [{ scale: 0.99 }],
    },
    searchCopy: {
      flex: 1,
      minWidth: 0,
    },
    searchTitle: {
      ...auroraFont('extrabold'),
      fontSize: 15,
      lineHeight: 20,
      color: aurora.text,
    },
    searchSubtitle: {
      ...auroraFont('medium'),
      marginTop: 2,
      fontSize: 12.5,
      lineHeight: 17,
      color: aurora.faint,
    },
  });
};
