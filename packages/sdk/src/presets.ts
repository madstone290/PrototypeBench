import { defaultsOf, type FieldMap, type SelectField, type Values } from './protocol';

/** A combination of values people look at often, offered as one choice. */
export interface PresetDef {
  id: string;
  label: string;
  /** Values of this screen; the ones left out go to their defaults. */
  state?: Values;
  /** App-wide values that have to change along with it. */
  global?: Values;
}

/** The value that holds the chosen preset on a screen that declares `presets`. */
export const PRESET_KEY = 'preset';
/** What it says when the values match no preset. Shown, never chosen. */
export const CUSTOM_PRESET = '@custom';

/** The presets of one screen, worked out once. */
export class ScreenPresets {
  private readonly defaults: Values;

  constructor(
    private readonly presets: PresetDef[],
    fields: FieldMap,
  ) {
    this.defaults = defaultsOf(fields);
  }

  get(id: unknown): PresetDef | undefined {
    return this.presets.find((p) => p.id === id);
  }

  /** Every value of the screen with this preset chosen. */
  valuesOf(preset: PresetDef): Values {
    return { [PRESET_KEY]: preset.id, ...structuredClone({ ...this.defaults, ...preset.state }) };
  }

  /**
   * The preset these values amount to. Only the screen's own values decide;
   * between presets that share them, `chosen` wins, then one whose app-wide
   * values hold too, then the first.
   */
  detect(values: Values, global: Values, chosen?: unknown): string {
    const matches = this.presets.filter((p) => holds({ ...this.defaults, ...p.state }, values));
    const best = matches.find((p) => p.id === chosen) ?? matches.find((p) => holds(p.global ?? {}, global)) ?? matches[0];
    return best?.id ?? CUSTOM_PRESET;
  }
}

/**
 * The fields of a screen with its presets as the first one. Untouched, the
 * screen shows the first preset, so that is what the defaults describe.
 */
export function withPresetField(screen: string, fields: FieldMap, presets: PresetDef[], global: FieldMap): FieldMap {
  if (presets.length === 0) return fields;
  const fail = (problem: string): never => {
    throw new Error(`[prototypebench] screen "${screen}" ${problem}`);
  };
  if (PRESET_KEY in fields) fail(`declares both presets and a value named "${PRESET_KEY}"`);
  const ids = new Set<string>();
  for (const preset of presets) {
    if (preset.id === CUSTOM_PRESET) fail(`has a preset named "${CUSTOM_PRESET}", which is reserved`);
    if (ids.has(preset.id)) fail(`has duplicate preset "${preset.id}"`);
    ids.add(preset.id);
    for (const key of Object.keys(preset.state ?? {})) if (!(key in fields)) fail(`preset "${preset.id}" uses unknown value "${key}"`);
    for (const key of Object.keys(preset.global ?? {})) if (!(key in global)) fail(`preset "${preset.id}" uses unknown global value "${key}"`);
  }

  const first = presets[0]!;
  const select: SelectField = {
    kind: 'select',
    label: '프리셋',
    description: '자주 보는 값 조합을 한 번에 적용해요.',
    default: first.id,
    options: [...presets.map((p) => ({ value: p.id, label: p.label })), { value: CUSTOM_PRESET, label: '직접 조합' }],
  };
  const rest = Object.entries(fields).map(([key, spec]) => [key, key in (first.state ?? {}) ? { ...spec, default: first.state![key] } : spec]);
  return { [PRESET_KEY]: select, ...(Object.fromEntries(rest) as FieldMap) };
}

function holds(expected: Values, actual: Values): boolean {
  return Object.entries(expected).every(([key, value]) => isSame(value, actual[key]));
}

export function isSame(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a === 'object' && typeof b === 'object' && a !== null && b !== null) {
    return JSON.stringify(a) === JSON.stringify(b);
  }
  return false;
}
