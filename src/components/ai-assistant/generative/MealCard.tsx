import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { auroraFont, auroraType, useAurora } from '../../../theme/aurora';
import { getTodayDateKey } from '../../../utils/date';
import { describeAiAssistantCardDate } from '../../../utils/aiAssistantParts';
import { buildDietRecipeDetailRoute } from '../../../utils/dietRecipeRoute';
import type { MealCardPropsV1 } from '../../../types/aiAssistantUi';
import { AiAssistantCardShell } from './AiAssistantCardShell';

type Props = { props: MealCardPropsV1; summary: string };

const MAX_VISIBLE_ITEMS = 8;

/** meal_card@1: one meal with its foods and portions; recipes open their screen. */
export const MealCard: React.FC<Props> = ({ props, summary }) => {
  const aurora = useAurora();
  const visible = props.items.slice(0, MAX_VISIBLE_ITEMS);
  const hidden = props.items.length - visible.length;
  const kcal = props.nutrients.calories_kcal;

  const openRecipe = (recipeId: number) =>
    router.push(
      buildDietRecipeDetailRoute(recipeId, {
        menuId: props.menu_id,
        assignedDate: props.date,
        mealId: props.meal_id === null ? null : String(props.meal_id),
      }),
    );

  return (
    <AiAssistantCardShell
      title={`Comida ${props.meal_number} de ${props.meal_count}`}
      dateLabel={describeAiAssistantCardDate(props.date, getTodayDateKey())}
      accessibilityLabel={summary}
      accessibilityHint="Abre tu dieta"
      onPress={() => router.push('/(tabs)/diet')}
    >
      <View style={styles.titleRow}>
        <Text style={[auroraType.headline, { color: aurora.text, flex: 1 }]} numberOfLines={2}>
          {props.meal_name}
        </Text>
        {kcal === null ? null : (
          <Text style={[styles.kcal, { color: aurora.tones.amber.ink }]}>
            {Math.round(kcal)} kcal
          </Text>
        )}
      </View>
      {visible.length ? (
        <View style={styles.items}>
          {visible.map((item, index) => (
            <View key={`${item.name}-${index}`} style={styles.item}>
              <Text style={[styles.itemName, { color: aurora.text }]} numberOfLines={1}>
                {item.name}
              </Text>
              {item.portion ? (
                <Text style={[styles.portion, { color: aurora.muted }]} numberOfLines={1}>
                  {item.portion}
                </Text>
              ) : null}
            </View>
          ))}
          {hidden > 0 ? (
            <Text style={[styles.portion, { color: aurora.muted }]}>
              y {hidden} {hidden === 1 ? 'alimento más' : 'alimentos más'}
            </Text>
          ) : null}
        </View>
      ) : (
        <Text style={[styles.portion, { color: aurora.muted }]}>Esta comida no tiene alimentos.</Text>
      )}
      {props.recipes.map((recipe) => (
        <Pressable
          key={recipe.id}
          onPress={() => openRecipe(recipe.id)}
          accessibilityRole="button"
          accessibilityLabel={`Abrir receta ${recipe.title}`}
          style={({ pressed }) => [
            styles.recipe,
            { backgroundColor: aurora.tones.emerald.soft },
            pressed ? styles.pressed : null,
          ]}
        >
          <Ionicons name="restaurant-outline" size={14} color={aurora.tones.emerald.ink} />
          <Text
            style={[styles.recipeText, { color: aurora.tones.emerald.ink }]}
            numberOfLines={1}
          >
            {recipe.title}
          </Text>
          <Ionicons name="chevron-forward" size={14} color={aurora.tones.emerald.ink} />
        </Pressable>
      ))}
    </AiAssistantCardShell>
  );
};

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  kcal: { ...auroraFont('bold'), fontSize: 13, fontVariant: ['tabular-nums'] },
  items: { gap: 6 },
  item: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  itemName: { ...auroraFont('medium'), fontSize: 14, flexShrink: 1 },
  portion: { ...auroraFont('medium'), fontSize: 13 },
  recipe: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  recipeText: { ...auroraFont('semibold'), fontSize: 13, flex: 1 },
  pressed: { opacity: 0.8 },
});
