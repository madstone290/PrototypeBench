import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { FieldSpec } from '@prototypebench/sdk';
import { formatValue } from '../describe';
import { FOCUS_SETTLE_MS } from '../focusGuard';
import { Icon } from './Icon';

interface Props {
  id: string;
  spec: FieldSpec;
  value: unknown;
  /** The prototype's current state makes this value pointless; a string says why. */
  disabled?: boolean | string;
  onChange: (value: unknown) => void;
}

interface ControlProps extends Omit<Props, 'disabled'> {
  disabled: boolean;
  /** Id of the text saying why the control is disabled. */
  describedBy?: string;
}

/** One row of the property table: name (and description) on the left, control on the right. */
export function FieldEditor({ id, spec, value, disabled, onChange }: Props) {
  const isDisabled = Boolean(disabled);
  const reason = typeof disabled === 'string' && disabled ? disabled : null;
  const reasonId = reason ? `${id}-reason` : undefined;
  const isDefault = JSON.stringify(value) === JSON.stringify(spec.default);
  const stacked = spec.kind === 'json' || (spec.kind === 'text' && spec.multiline);
  const reset = (
    <button
      className="icon-btn small reset"
      onClick={() => onChange(structuredClone(spec.default))}
      aria-label={`${spec.label} 기본값으로 (${formatValue(spec.default, spec)})`}
      title={`기본값으로: ${formatValue(spec.default, spec)}`}
      hidden={isDefault}
      disabled={isDisabled}
    >
      <Icon name="reset" size={13} />
    </button>
  );

  return (
    <div className={`prop ${stacked ? 'stacked' : ''} ${isDefault ? '' : 'changed'} ${isDisabled ? 'disabled' : ''}`}>
      <label className="prop-name" htmlFor={id} id={`${id}-label`}>
        {spec.label}
      </label>
      <div className="prop-control">
        <Control id={id} spec={spec} value={value} disabled={isDisabled} describedBy={reasonId} onChange={onChange} />
        {reset}
      </div>
      {reason && (
        <p id={reasonId} className="prop-reason">
          <Icon name="lock" size={12} />
          <span>{reason}</span>
        </p>
      )}
      {spec.description && <p className="prop-desc">{spec.description}</p>}
    </div>
  );
}

function Control({ id, spec, value, disabled, describedBy, onChange }: ControlProps) {
  const common = { id, disabled, describedBy, onChange };
  switch (spec.kind) {
    case 'boolean':
      return (
        <button
          id={id}
          role="switch"
          aria-checked={Boolean(value)}
          aria-labelledby={`${id}-label`}
          aria-describedby={describedBy}
          className="switch"
          disabled={disabled}
          onClick={() => onChange(!value)}
        >
          <span className="switch-knob" />
        </button>
      );
    case 'select':
      return (
        <span className="select">
          <select id={id} value={String(value)} disabled={disabled} aria-describedby={describedBy} onChange={(e) => onChange(e.target.value)}>
            {spec.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <Icon name="chevron-down" size={14} />
        </span>
      );
    case 'number':
      return <NumberControl {...common} spec={spec} value={Number(value)} />;
    case 'text':
      return <TextControl {...common} multiline={spec.multiline ?? false} value={String(value ?? '')} />;
    case 'json':
      return <JsonControl {...common} value={value} />;
  }
}

type CommonProps = Pick<ControlProps, 'id' | 'disabled' | 'describedBy' | 'onChange'>;

/**
 * Keeps a local draft so the caret does not jump while the value makes its
 * round trip through the prototype; outside changes win when not editing.
 * A field that gets disabled while it has focus drops its draft (browsers do
 * not send blur then). Leaving puts the field back to the real value, but only
 * once the focus has settled: a prototype that grabs the focus for a moment
 * must not cost the letter just typed.
 */
function useDraft<T>(value: T, disabled: boolean) {
  const [draft, setDraft] = useState(value);
  const editing = useRef(false);
  const latest = useRef(value);
  latest.current = value;
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (disabled) editing.current = false;
    if (!editing.current) setDraft(value);
  }, [value, disabled]);
  const bind = {
    onFocus: () => {
      window.clearTimeout(timer.current);
      editing.current = true;
    },
    onBlur: () => {
      timer.current = window.setTimeout(() => {
        editing.current = false;
        setDraft(latest.current);
      }, FOCUS_SETTLE_MS);
    },
  };
  return [draft, setDraft, bind] as const;
}

function TextControl({ id, multiline, value, disabled, describedBy, onChange }: CommonProps & { multiline: boolean; value: string }) {
  const [draft, setDraft, bind] = useDraft(value, disabled);
  const props = {
    id,
    className: 'input',
    value: draft,
    disabled,
    'aria-describedby': describedBy,
    ...bind,
    onChange: (e: { target: { value: string } }) => {
      setDraft(e.target.value);
      onChange(e.target.value);
    },
  };
  return multiline ? <textarea rows={3} {...props} /> : <input type="text" {...props} />;
}

function NumberControl({
  id,
  spec,
  value,
  disabled,
  describedBy,
  onChange,
}: CommonProps & { spec: Extract<FieldSpec, { kind: 'number' }>; value: number }) {
  const [draft, setDraft, bind] = useDraft(String(value), disabled);
  const step = spec.step ?? 1;
  const clamp = (n: number) => Math.min(spec.max ?? Infinity, Math.max(spec.min ?? -Infinity, n));
  const nudge = (delta: number) => onChange(clamp(value + delta));
  return (
    <span className="number">
      <input
        id={id}
        className="input"
        type="number"
        inputMode="numeric"
        value={draft}
        min={spec.min}
        max={spec.max}
        step={step}
        disabled={disabled}
        aria-describedby={describedBy}
        {...bind}
        onChange={(e) => {
          setDraft(e.target.value);
          const n = Number(e.target.value);
          if (e.target.value !== '' && Number.isFinite(n)) onChange(clamp(n));
        }}
      />
      <button onClick={() => nudge(-step)} aria-label={`${spec.label} 줄이기`} disabled={disabled || (spec.min !== undefined && value <= spec.min)}>
        <Icon name="minus" size={12} />
      </button>
      <button onClick={() => nudge(step)} aria-label={`${spec.label} 늘리기`} disabled={disabled || (spec.max !== undefined && value >= spec.max)}>
        <Icon name="plus" size={12} />
      </button>
    </span>
  );
}

function JsonControl({ id, value, disabled, describedBy, onChange }: CommonProps & { value: unknown }) {
  const pretty = JSON.stringify(value, null, 2);
  const [draft, setDraft] = useState(pretty);
  const [error, setError] = useState<string | null>(null);
  // Outside changes, and the field getting disabled, drop an unapplied draft.
  useEffect(() => {
    setDraft(pretty);
    setError(null);
  }, [pretty, disabled]);

  const dirty = draft !== pretty;
  const apply = () => {
    try {
      onChange(JSON.parse(draft));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  let footer: ReactNode = null;
  if (error || dirty) {
    footer = (
      <div className="json-foot">
        {error ? (
          <span id={`${id}-error`} className="json-error">
            {error}
          </span>
        ) : (
          <span className="json-hint">칸을 벗어나거나 Ctrl+Enter로 적용</span>
        )}
        <button className="btn small ghost" onClick={() => setDraft(pretty)}>
          취소
        </button>
        <button className="btn small primary" onClick={apply}>
          적용
        </button>
      </div>
    );
  }

  return (
    <span className="json">
      <textarea
        id={id}
        className="input mono"
        rows={Math.min(10, Math.max(2, draft.split('\n').length))}
        spellCheck={false}
        value={draft}
        disabled={disabled}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) apply();
        }}
        onBlur={(e) => {
          // Leaving the field applies it, unless the person is pressing 취소/적용.
          const to = e.relatedTarget as Node | null;
          if (dirty && !(to && e.currentTarget.parentElement?.contains(to))) apply();
        }}
        aria-invalid={error !== null}
        aria-describedby={error ? `${id}-error` : describedBy}
      />
      {footer}
    </span>
  );
}
