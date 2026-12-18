import type React from 'react';
import {
  AI_ASSISTANT_UI_VALIDATORS,
  type AiAssistantKnownUiKey,
} from '../../../utils/aiAssistantParts';
import { MacroRingsCard } from './MacroRingsCard';
import { MealCard } from './MealCard';
import { NextWorkoutCard } from './NextWorkoutCard';

type CardComponent = React.ComponentType<{ props: never; summary: string }>;

/**
 * Every card the assistant can show, by "component@version": its validator
 * (from utils, so tests run without React Native) and its component. The
 * keys are what the app announces as ui_capabilities.
 */
export const AI_ASSISTANT_CARD_REGISTRY: Record<
  AiAssistantKnownUiKey,
  { validate: (value: unknown) => unknown; Component: CardComponent }
> = {
  'macro_rings@1': {
    validate: AI_ASSISTANT_UI_VALIDATORS['macro_rings@1'],
    Component: MacroRingsCard as CardComponent,
  },
  'meal_card@1': {
    validate: AI_ASSISTANT_UI_VALIDATORS['meal_card@1'],
    Component: MealCard as CardComponent,
  },
  'next_workout@1': {
    validate: AI_ASSISTANT_UI_VALIDATORS['next_workout@1'],
    Component: NextWorkoutCard as CardComponent,
  },
};
