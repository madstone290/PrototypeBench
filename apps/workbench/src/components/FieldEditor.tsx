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

export function FieldEditor({ id, spec, value, onChange }: Props) {
  const isDefault = JSON.stringify(value) === JSON.stringify(spec.default);
  const reset = isDefault ? null : (
    <button
      className="icon-btn small"
      onClick={() => onChange(structuredClone(spec.default))}
      aria-label={`${spec.label} 기본값으로 (${formatValue(spec.default, spec)})`}
      title={`기본값으로: ${formatValue(spec.default, spec)}`}
    >
      <Icon name="restart_alt" />
    </button>
  );

  if (spec.kind === 'boolean') {
    return (
      <div className="list-item switch-row">
        <div className="list-text">
          <span id={`${id}-label`} className="body-large">
            {spec.label}
          </span>
          {spec.description && <span className="body-small supporting">{spec.description}</span>}
        </div>
        {reset}
        <Switch id={id} labelledBy={`${id}-label`} checked={Boolean(value)} onChange={onChange} />
      </div>
    );
  }

  return (
    <div className="field">
      <Control id={id} spec={spec} value={value} onChange={onChange} trailing={reset} />
      {spec.description && <p className="body-small supporting field-supporting">{spec.description}</p>}
    </div>
  );
}

function Switch({ id, labelledBy, checked, onChange }: { id: string; labelledBy: string; checked: boolean; onChange: (v: unknown) => void }) {
  return (
    <button id={id} role="switch" aria-checked={checked} aria-labelledby={labelledBy} className="switch" onClick={() => onChange(!checked)}>
      <span className="switch-handle">{checked && <Icon name="check" />}</span>
    </button>
  );
}

/** Outlined text field frame with the M3 floating (always raised) label. */
function Outlined({ id, label, children, trailing, error }: { id: string; label: string; children: ReactNode; trailing?: ReactNode; error?: boolean }) {
  return (
    <div className={`outlined ${error ? 'error' : ''}`}>
      <label htmlFor={id} className="outlined-label body-small">
        {label}
      </label>
      {children}
      {trailing && <span className="outlined-trailing">{trailing}</span>}
    </div>
  );
}

function Control({ id, spec, value, onChange, trailing }: Props & { trailing: ReactNode }) {
  switch (spec.kind) {
    case 'boolean':
      return null;
    case 'select':
      return (
        <Outlined id={id} label={spec.label} trailing={trailing}>
          <span className="select-wrap">
            <select id={id} className="body-large" value={String(value)} onChange={(e) => onChange(e.target.value)}>
              {spec.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <Icon name="arrow_drop_down" className="select-arrow" />
          </span>
        </Outlined>
      );
    case 'number':
      return <NumberControl id={id} spec={spec} value={Number(value)} onChange={onChange} trailing={trailing} />;
    case 'text':
      return <TextControl id={id} label={spec.label} multiline={spec.multiline ?? false} value={String(value ?? '')} onChange={onChange} trailing={trailing} />;
    case 'json':
      return <JsonControl id={id} label={spec.label} value={value} onChange={onChange} trailing={trailing} />;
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

function TextControl({
  id,
  label,
  multiline,
  value,
  onChange,
  trailing,
}: {
  id: string;
  label: string;
  multiline: boolean;
  value: string;
  onChange: (v: unknown) => void;
  trailing: ReactNode;
}) {
  const [draft, setDraft, bind] = useDraft(value);
  const props = {
    id,
    className: 'body-large',
    value: draft,
    ...bind,
    onChange: (e: { target: { value: string } }) => {
      setDraft(e.target.value);
      onChange(e.target.value);
    },
  };
  return (
    <Outlined id={id} label={label} trailing={trailing}>
      {multiline ? <textarea rows={3} {...props} /> : <input type="text" {...props} />}
    </Outlined>
  );
}

function NumberControl({
  id,
  spec,
  value,
  onChange,
  trailing,
}: {
  id: string;
  spec: Extract<FieldSpec, { kind: 'number' }>;
  value: number;
  onChange: (v: unknown) => void;
  trailing: ReactNode;
}) {
  const [draft, setDraft, bind] = useDraft(String(value));
  const step = spec.step ?? 1;
  const clamp = (n: number) => Math.min(spec.max ?? Infinity, Math.max(spec.min ?? -Infinity, n));
  const nudge = (delta: number) => onChange(clamp(value + delta));
  return (
    <Outlined
      id={id}
      label={spec.label}
      trailing={
        <>
          {trailing}
          <button className="icon-btn small" onClick={() => nudge(-step)} aria-label={`${spec.label} 줄이기`} disabled={spec.min !== undefined && value <= spec.min}>
            <Icon name="remove" />
          </button>
          <button className="icon-btn small" onClick={() => nudge(step)} aria-label={`${spec.label} 늘리기`} disabled={spec.max !== undefined && value >= spec.max}>
            <Icon name="add" />
          </button>
        </>
      }
    >
      <input
        id={id}
        className="body-large"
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
    </Outlined>
  );
}

function JsonControl({ id, label, value, onChange, trailing }: { id: string; label: string; value: unknown; onChange: (v: unknown) => void; trailing: ReactNode }) {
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

  return (
    <>
      <Outlined id={id} label={`${label} (JSON)`} trailing={trailing} error={error !== null}>
        <textarea
          id={id}
          className="mono"
          rows={Math.min(10, Math.max(3, draft.split('\n').length))}
          spellCheck={false}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) apply();
          }}
          aria-invalid={error !== null}
          aria-describedby={error ? `${id}-error` : undefined}
        />
      </Outlined>
      {error && (
        <p id={`${id}-error`} className="body-small field-error">
          JSON 오류: {error}
        </p>
      )}
      {dirty && (
        <div className="json-actions">
          <button className="btn text" onClick={() => setDraft(pretty)}>
            취소
          </button>
          <button className="btn tonal" onClick={apply} title="Ctrl+Enter">
            적용
          </button>
        </div>
      )}
    </>
  );
}
