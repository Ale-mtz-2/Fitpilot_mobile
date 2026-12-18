/**
 * Generative UI contract of the AI assistant: the cards the backend can send
 * and the props each one carries, by component and version.
 *
 * Copy of fitpilot-nutrition-backend src/ai-assistant/ai-assistant.ui.ts.
 * Change it there first; a change an older app could not draw gets a new
 * version (meal_card@2), never an edit to an existing one.
 */

export type AiAssistantNutrientsV1 = {
  calories_kcal: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
};

/** macro_rings@1: the day's plan against the professional's targets. */
export type MacroRingsPropsV1 = {
  /** YYYY-MM-DD the numbers belong to. */
  date: string;
  menu_title: string | null;
  plan: AiAssistantNutrientsV1;
  /** Nulls when the professional set no targets. */
  target: AiAssistantNutrientsV1;
};

export type AiAssistantMealItemV1 = {
  name: string;
  portion: string | null;
  recipe_id: number | null;
};

/** meal_card@1: one meal of the day with its foods and portions. */
export type MealCardPropsV1 = {
  date: string;
  /** With meal_id, lets the recipe screen show the client's own portions. */
  menu_id: number | null;
  meal_id: number | null;
  menu_title: string | null;
  meal_name: string;
  /** 1-based position of the meal in the day. */
  meal_number: number;
  meal_count: number;
  nutrients: AiAssistantNutrientsV1;
  items: AiAssistantMealItemV1[];
  recipes: { id: number; title: string }[];
};

/** next_workout@1: the session the client does next, in program order. */
export type NextWorkoutPropsV1 = {
  program_name: string | null;
  name: string;
  focus: string | null;
  scheduled_date: string | null;
  /** Whole days between scheduled_date and today; 0 if on time. */
  days_late: number;
  status: 'pending' | 'in_progress' | 'abandoned';
  exercise_count: number | null;
  total_sets: number | null;
  completed_sessions: number;
  total_sessions: number;
};

export type AiAssistantUiPropsByComponent = {
  macro_rings: { 1: MacroRingsPropsV1 };
  meal_card: { 1: MealCardPropsV1 };
  next_workout: { 1: NextWorkoutPropsV1 };
};

export type AiAssistantUiComponent = keyof AiAssistantUiPropsByComponent;

type UiPartOf<C extends AiAssistantUiComponent> = {
  [V in keyof AiAssistantUiPropsByComponent[C]]: {
    type: 'ui';
    /** Unique within the message, e.g. "ui_1". */
    id: string;
    component: C;
    version: V;
    props: AiAssistantUiPropsByComponent[C][V];
    /** The card in one line: what the model and screen readers get. */
    summary: string;
  };
}[keyof AiAssistantUiPropsByComponent[C]];

export type AiAssistantUiPart = {
  [C in AiAssistantUiComponent]: UiPartOf<C>;
}[AiAssistantUiComponent];

export type AiAssistantTextPart = { type: 'text'; text: string };

export type AiAssistantPart = AiAssistantTextPart | AiAssistantUiPart;

/** A card's "component@version" key, as announced in ui_capabilities. */
export type AiAssistantUiKey = `${AiAssistantUiComponent}@${number}`;
