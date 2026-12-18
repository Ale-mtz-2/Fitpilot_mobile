import type {
  AiAssistantMealItemV1,
  AiAssistantNutrientsV1,
  AiAssistantPart,
  AiAssistantUiPart,
  MacroRingsPropsV1,
  MealCardPropsV1,
  NextWorkoutPropsV1,
} from '../types/aiAssistantUi';

/**
 * Hand-written guards for the assistant's cards, as for the rest of the
 * stored history. A card whose props do not pass is dropped and the text
 * still shows: a bad card never breaks the conversation.
 */

type Loose = Record<string, unknown>;

const isObject = (value: unknown): value is Loose =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_TEXT = 200;
const MAX_ITEMS = 40;

const text = (value: unknown, max = MAX_TEXT): string | null =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;

const textOrNull = (value: unknown): string | null | undefined =>
  value === null || value === undefined ? null : (text(value) ?? undefined);

const finiteOrNull = (value: unknown): number | null | undefined => {
  if (value === null || value === undefined) return null;
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
};

const wholeNumber = (value: unknown, min = 0): number | null =>
  typeof value === 'number' && Number.isInteger(value) && value >= min ? value : null;

/** A positive id, null when absent, undefined when malformed. */
const optionalId = (value: unknown): number | null | undefined => {
  if (value === null || value === undefined) return null;
  return wholeNumber(value, 1) ?? undefined;
};

const dateKey = (value: unknown): string | null =>
  typeof value === 'string' && DATE_KEY.test(value) ? value : null;

const nutrients = (value: unknown): AiAssistantNutrientsV1 | null => {
  if (!isObject(value)) return null;
  const result = {
    calories_kcal: finiteOrNull(value.calories_kcal),
    protein_g: finiteOrNull(value.protein_g),
    carbs_g: finiteOrNull(value.carbs_g),
    fat_g: finiteOrNull(value.fat_g),
  };
  return Object.values(result).some((entry) => entry === undefined)
    ? null
    : (result as AiAssistantNutrientsV1);
};

export const validateMacroRingsV1 = (value: unknown): MacroRingsPropsV1 | null => {
  if (!isObject(value)) return null;
  const date = dateKey(value.date);
  const menuTitle = textOrNull(value.menu_title);
  const plan = nutrients(value.plan);
  const target = nutrients(value.target);
  if (!date || menuTitle === undefined || !plan || !target) return null;
  return { date, menu_title: menuTitle, plan, target };
};

const mealItem = (value: unknown): AiAssistantMealItemV1 | null => {
  if (!isObject(value)) return null;
  const name = text(value.name);
  const portion = textOrNull(value.portion);
  const recipeId =
    value.recipe_id === null || value.recipe_id === undefined
      ? null
      : wholeNumber(value.recipe_id, 1);
  if (!name || portion === undefined) return null;
  if (recipeId === null && value.recipe_id !== null && value.recipe_id !== undefined) {
    return null;
  }
  return { name, portion, recipe_id: recipeId };
};

export const validateMealCardV1 = (value: unknown): MealCardPropsV1 | null => {
  if (!isObject(value)) return null;
  const date = dateKey(value.date);
  const menuTitle = textOrNull(value.menu_title);
  const mealName = text(value.meal_name);
  const mealNumber = wholeNumber(value.meal_number, 1);
  const mealCount = wholeNumber(value.meal_count, 1);
  const mealNutrients = nutrients(value.nutrients);
  const menuId = optionalId(value.menu_id);
  const mealId = optionalId(value.meal_id);
  if (
    menuId === undefined ||
    mealId === undefined ||
    !date ||
    menuTitle === undefined ||
    !mealName ||
    mealNumber === null ||
    mealCount === null ||
    !mealNutrients ||
    !Array.isArray(value.items) ||
    !Array.isArray(value.recipes)
  ) {
    return null;
  }
  const items = value.items.slice(0, MAX_ITEMS).map(mealItem);
  if (items.some((item) => item === null)) return null;
  const recipes: MealCardPropsV1['recipes'] = [];
  for (const recipe of value.recipes.slice(0, MAX_ITEMS)) {
    const id = isObject(recipe) ? wholeNumber(recipe.id, 1) : null;
    const title = isObject(recipe) ? text(recipe.title) : null;
    if (id === null || !title) return null;
    recipes.push({ id, title });
  }
  return {
    date,
    menu_id: menuId,
    meal_id: mealId,
    menu_title: menuTitle,
    meal_name: mealName,
    meal_number: mealNumber,
    meal_count: mealCount,
    nutrients: mealNutrients,
    items: items as AiAssistantMealItemV1[],
    recipes,
  };
};

const SESSION_STATUSES = ['pending', 'in_progress', 'abandoned'] as const;

export const validateNextWorkoutV1 = (value: unknown): NextWorkoutPropsV1 | null => {
  if (!isObject(value)) return null;
  const name = text(value.name);
  const programName = textOrNull(value.program_name);
  const focus = textOrNull(value.focus);
  const scheduled =
    value.scheduled_date === null || value.scheduled_date === undefined
      ? null
      : dateKey(value.scheduled_date);
  const daysLate = wholeNumber(value.days_late);
  const status = SESSION_STATUSES.find((entry) => entry === value.status);
  const exerciseCount =
    value.exercise_count === null || value.exercise_count === undefined
      ? null
      : wholeNumber(value.exercise_count);
  const totalSets =
    value.total_sets === null || value.total_sets === undefined
      ? null
      : wholeNumber(value.total_sets);
  const completed = wholeNumber(value.completed_sessions);
  const total = wholeNumber(value.total_sessions);
  if (
    !name ||
    programName === undefined ||
    focus === undefined ||
    (scheduled === null && value.scheduled_date != null) ||
    daysLate === null ||
    !status ||
    (exerciseCount === null && value.exercise_count != null) ||
    (totalSets === null && value.total_sets != null) ||
    completed === null ||
    total === null
  ) {
    return null;
  }
  return {
    program_name: programName,
    name,
    focus,
    scheduled_date: scheduled,
    days_late: daysLate,
    status,
    exercise_count: exerciseCount,
    total_sets: totalSets,
    completed_sessions: completed,
    total_sessions: total,
  };
};

/**
 * Every card this app can draw, by "component@version". It is also what the
 * app announces to the backend as ui_capabilities.
 */
export const AI_ASSISTANT_UI_VALIDATORS = {
  'macro_rings@1': validateMacroRingsV1,
  'meal_card@1': validateMealCardV1,
  'next_workout@1': validateNextWorkoutV1,
} as const;

export type AiAssistantKnownUiKey = keyof typeof AI_ASSISTANT_UI_VALIDATORS;

export const AI_ASSISTANT_UI_CAPABILITIES = Object.keys(
  AI_ASSISTANT_UI_VALIDATORS,
) as AiAssistantKnownUiKey[];

export const aiAssistantUiKey = (part: Pick<AiAssistantUiPart, 'component' | 'version'>) =>
  `${part.component}@${part.version}`;

const isKnownKey = (key: string): key is AiAssistantKnownUiKey =>
  Object.prototype.hasOwnProperty.call(AI_ASSISTANT_UI_VALIDATORS, key);

/** A card or text part as received or stored; null when unknown or malformed. */
export const sanitizeAiAssistantPart = (value: unknown): AiAssistantPart | null => {
  if (!isObject(value)) return null;
  if (value.type === 'text') {
    return typeof value.text === 'string' ? { type: 'text', text: value.text } : null;
  }
  if (value.type !== 'ui') return null;
  const id = text(value.id, 40);
  const summary = text(value.summary);
  if (!id || !summary || typeof value.component !== 'string') return null;
  if (typeof value.version !== 'number') return null;
  const key = `${value.component}@${value.version}`;
  if (!isKnownKey(key)) return null;
  const props = AI_ASSISTANT_UI_VALIDATORS[key](value.props);
  if (!props) return null;
  return {
    type: 'ui',
    id,
    component: value.component,
    version: value.version,
    props,
    summary,
  } as AiAssistantUiPart;
};

/** Undefined when there were no parts, so old messages stay as they were. */
export const sanitizeAiAssistantParts = (value: unknown): AiAssistantPart[] | undefined => {
  if (!Array.isArray(value)) return undefined;
  const parts = value
    .map(sanitizeAiAssistantPart)
    .filter((part): part is AiAssistantPart => part !== null);
  return parts.length ? parts : undefined;
};

export const getAiAssistantCards = (
  parts: readonly AiAssistantPart[] | null | undefined,
): AiAssistantUiPart[] =>
  (parts ?? []).filter((part): part is AiAssistantUiPart => part.type === 'ui');

const CARD_LINE = /^\[Tarjeta: [^\n]*\]$/;

/**
 * The answer as the client reads it: without the "[Tarjeta: …]" lines the
 * backend adds so the model remembers which cards it showed.
 */
export const stripAiAssistantCardLines = (content: string): string => {
  if (!content.includes('[Tarjeta: ')) return content;
  return content
    .split('\n')
    .filter((line) => !CARD_LINE.test(line.trim()))
    .join('\n')
    .replace(/^\s*\n/, '')
    .trim();
};

/** Places a card that arrived during the stream at its position. */
export const insertAiAssistantStreamedCard = (
  parts: readonly AiAssistantPart[] | undefined,
  card: AiAssistantUiPart,
  index: number,
): AiAssistantPart[] => {
  const cards = getAiAssistantCards(parts).filter((part) => part.id !== card.id);
  const position = Math.max(0, Math.min(index, cards.length));
  cards.splice(position, 0, card);
  return cards;
};

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** The date a card's data belongs to, as the card shows it: "Hoy", "Ayer" or "15 dic". */
export const describeAiAssistantCardDate = (date: string, today: string): string => {
  if (!DATE_KEY.test(date)) return '';
  const toUtc = (key: string) => Date.UTC(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8, 10));
  if (DATE_KEY.test(today)) {
    const offset = Math.round((toUtc(date) - toUtc(today)) / 86_400_000);
    if (offset === 0) return 'Hoy';
    if (offset === -1) return 'Ayer';
    if (offset === 1) return 'Mañana';
  }
  return `${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;
};

/** Share of a target, 0–1, or null when there is no target to measure against. */
export const aiAssistantTargetProgress = (
  value: number | null,
  target: number | null,
): number | null => {
  if (value === null || target === null || target <= 0) return null;
  return Math.max(0, Math.min(1, value / target));
};
