import type {
  BooleanField,
  JsonField,
  NumberField,
  SelectField,
  SelectOption,
  TextField,
} from './protocol';

interface Common {
  description?: string;
}

/**
 * Builders for the values a screen exposes to the workbench settings panel.
 *
 * ```ts
 * state: {
 *   loading: field.boolean('로딩 중'),
 *   size: field.select('사이즈', ['S', 'M', 'L'], 'M'),
 * }
 * ```
 */
export const field = {
  boolean(label: string, defaultValue = false, opts: Common = {}): BooleanField {
    return { kind: 'boolean', label, default: defaultValue, ...opts };
  },

  select<const T extends string>(
    label: string,
    options: readonly (T | SelectOption<T>)[],
    defaultValue: NoInfer<T>,
    opts: Common = {},
  ): SelectField<T> {
    return {
      kind: 'select',
      label,
      default: defaultValue,
      options: options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o)),
      ...opts,
    };
  },

  number(
    label: string,
    defaultValue = 0,
    opts: Common & { min?: number; max?: number; step?: number } = {},
  ): NumberField {
    return { kind: 'number', label, default: defaultValue, ...opts };
  },

  text(label: string, defaultValue = '', opts: Common & { multiline?: boolean } = {}): TextField {
    return { kind: 'text', label, default: defaultValue, ...opts };
  },

  /** Any JSON value — lists and objects are edited as JSON text in the panel. */
  json<T>(label: string, defaultValue: T, opts: Common = {}): JsonField<T> {
    return { kind: 'json', label, default: defaultValue, ...opts };
  },
};
