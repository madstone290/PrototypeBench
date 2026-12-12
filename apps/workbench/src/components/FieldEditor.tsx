import { useEffect, useRef, useState } from 'react';
import type { FieldSpec } from '@prototypebench/sdk';
import { formatValue } from '../describe';

interface Props {
  id: string;
  spec: FieldSpec;
  value: unknown;
  onChange: (value: unknown) => void;
}

export function FieldEditor({ id, spec, value, onChange }: Props) {
  const isDefault = JSON.stringify(value) === JSON.stringify(spec.default);
  return (
    <div className="field">
      <div className="field-head">
        <label htmlFor={id}>{spec.label}</label>
        {!isDefault && (
          <button className="link" onClick={() => onChange(structuredClone(spec.default))} title={`기본값: ${formatValue(spec.default, spec)}`}>
            기본값
          </button>
        )}
      </div>
      <Control id={id} spec={spec} value={value} onChange={onChange} />
      {spec.description && <p className="field-desc">{spec.description}</p>}
    </div>
  );
}

function Control({ id, spec, value, onChange }: Props) {
  switch (spec.kind) {
    case 'boolean':
      return (
        <label className="switch">
          <input id={id} type="checkbox" role="switch" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />
          <span className="track" aria-hidden />
          <span className="switch-label">{value ? '켜짐' : '꺼짐'}</span>
        </label>
      );
    case 'select':
      return (
        <select id={id} value={String(value)} onChange={(e) => onChange(e.target.value)}>
          {spec.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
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
    <div className="number">
      <button onClick={() => nudge(-step)} aria-label="줄이기" disabled={spec.min !== undefined && value <= spec.min}>
        −
      </button>
      <input
        id={id}
        type="number"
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
      <button onClick={() => nudge(step)} aria-label="늘리기" disabled={spec.max !== undefined && value >= spec.max}>
        +
      </button>
    </div>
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

  return (
    <div className="json">
      <textarea
        id={id}
        rows={Math.min(10, Math.max(3, draft.split('\n').length))}
        spellCheck={false}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) apply();
        }}
        aria-invalid={error !== null}
      />
      {error && <p className="field-error">JSON 오류: {error}</p>}
      {dirty && (
        <div className="json-actions">
          <button className="primary small" onClick={apply}>
            적용 <kbd>Ctrl+Enter</kbd>
          </button>
          <button className="small" onClick={() => setDraft(pretty)}>
            취소
          </button>
        </div>
      )}
    </div>
  );
}
