import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { FieldSpec } from '@prototypebench/sdk';
import { formatValue } from '../describe';
import { Icon } from './Icon';

interface Props {
  id: string;
  spec: FieldSpec;
  value: unknown;
  onChange: (value: unknown) => void;
}

/** One row of the property table: name (and description) on the left, control on the right. */
export function FieldEditor({ id, spec, value, onChange }: Props) {
  const isDefault = JSON.stringify(value) === JSON.stringify(spec.default);
  const stacked = spec.kind === 'json' || (spec.kind === 'text' && spec.multiline);
  const reset = (
    <button
      className="icon-btn small reset"
      onClick={() => onChange(structuredClone(spec.default))}
      aria-label={`${spec.label} 기본값으로 (${formatValue(spec.default, spec)})`}
      title={`기본값으로: ${formatValue(spec.default, spec)}`}
      hidden={isDefault}
    >
      <Icon name="reset" size={13} />
    </button>
  );

  return (
    <div className={`prop ${stacked ? 'stacked' : ''} ${isDefault ? '' : 'changed'}`}>
      <label className="prop-name" htmlFor={id} id={`${id}-label`}>
        {spec.label}
      </label>
      <div className="prop-control">
        <Control id={id} spec={spec} value={value} onChange={onChange} />
        {reset}
      </div>
      {spec.description && <p className="prop-desc">{spec.description}</p>}
    </div>
  );
}

function Control({ id, spec, value, onChange }: Props) {
  switch (spec.kind) {
    case 'boolean':
      return (
        <button id={id} role="switch" aria-checked={Boolean(value)} aria-labelledby={`${id}-label`} className="switch" onClick={() => onChange(!value)}>
          <span className="switch-knob" />
        </button>
      );
    case 'select':
      return (
        <span className="select">
          <select id={id} value={String(value)} onChange={(e) => onChange(e.target.value)}>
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
      return <NumberControl id={id} spec={spec} value={Number(value)} onChange={onChange} />;
    case 'text':
      return <TextControl id={id} multiline={spec.multiline ?? false} value={String(value ?? '')} onChange={onChange} />;
    case 'json':
      return <JsonControl id={id} value={value} onChange={onChange} />;
  }
}

/**
 * Keeps a local draft so the caret does not jump while the value makes its
 * round trip through the prototype; outside changes win when not editing.
 */
function useDraft<T>(value: T) {
  const [draft, setDraft] = useState(value);
  const editing = useRef(false);
  useEffect(() => {
    if (!editing.current) setDraft(value);
  }, [value]);
  const bind = {
    onFocus: () => (editing.current = true),
    onBlur: () => {
      editing.current = false;
      setDraft(value);
    },
  };
  return [draft, setDraft, bind] as const;
}

function TextControl({ id, multiline, value, onChange }: { id: string; multiline: boolean; value: string; onChange: (v: unknown) => void }) {
  const [draft, setDraft, bind] = useDraft(value);
  const props = {
    id,
    className: 'input',
    value: draft,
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
  onChange,
}: {
  id: string;
  spec: Extract<FieldSpec, { kind: 'number' }>;
  value: number;
  onChange: (v: unknown) => void;
}) {
  const [draft, setDraft, bind] = useDraft(String(value));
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
        {...bind}
        onChange={(e) => {
          setDraft(e.target.value);
          const n = Number(e.target.value);
          if (e.target.value !== '' && Number.isFinite(n)) onChange(clamp(n));
        }}
      />
      <button onClick={() => nudge(-step)} aria-label={`${spec.label} 줄이기`} disabled={spec.min !== undefined && value <= spec.min}>
        <Icon name="minus" size={12} />
      </button>
      <button onClick={() => nudge(step)} aria-label={`${spec.label} 늘리기`} disabled={spec.max !== undefined && value >= spec.max}>
        <Icon name="plus" size={12} />
      </button>
    </span>
  );
}

function JsonControl({ id, value, onChange }: { id: string; value: unknown; onChange: (v: unknown) => void }) {
  const pretty = JSON.stringify(value, null, 2);
  const [draft, setDraft] = useState(pretty);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setDraft(pretty);
    setError(null);
  }, [pretty]);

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
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {footer}
    </span>
  );
}
