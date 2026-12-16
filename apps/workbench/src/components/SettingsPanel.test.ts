import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createBench, field, type FieldStates, type FieldUiState } from '@prototypebench/sdk';
import { SettingsPanel } from './SettingsPanel';

// One field of each kind, all away from their default so the reset buttons show.
const fields = {
  bool: field.boolean('스위치'),
  pick: field.select('선택', ['a', 'b'], 'a'),
  num: field.number('숫자', 1, { min: 0, max: 10 }),
  txt: field.text('글자'),
  json: field.json<string[]>('목록', []),
};
const changed = { bool: true, pick: 'b', num: 5, txt: 'hi', json: ['x'] };

const bench = createBench(
  { app: { name: 'T' }, entry: 'a', global: { user: field.text('사용자') }, screens: [{ id: 'a', title: 'A', state: fields }] },
  { transport: null },
);

function render(fieldStates?: FieldStates): string {
  const snapshot = { screen: 'a', global: { user: '' }, screens: { a: changed }, ...(fieldStates ? { fieldStates } : {}) };
  return renderToStaticMarkup(createElement(SettingsPanel, { manifest: bench.manifest, snapshot, send: () => {} }));
}
const every = (state: FieldUiState): FieldStates => ({ screens: { a: Object.fromEntries(Object.keys(fields).map((k) => [k, state])) } });
/** Controls of the property rows: inputs, selects, text areas and buttons. */
const controls = (html: string) => html.match(/<(input|select|textarea|button)\b[^>]*>/g)!.filter((tag) => !tag.includes('link-btn') && !tag.includes('f-global-user'));
const isDisabled = (tag: string) => / disabled=""/.test(tag);

describe('settings panel field states', () => {
  it('leaves every control usable when the prototype sends none', () => {
    const html = render();
    // 5 controls, 2 number steppers, 5 reset buttons, and the reset of the global field.
    expect(controls(html)).toHaveLength(13);
    expect(controls(html).some(isDisabled)).toBe(false);
    expect(html).not.toContain('prop-reason');
  });

  it('disables all five kinds with their buttons and shows the reason', () => {
    const html = render(every({ disabled: '로그인하세요' }));
    expect(controls(html).filter(isDisabled)).toHaveLength(12);
    expect(html.match(/class="prop-reason"/g)).toHaveLength(5);
    for (const key of Object.keys(fields)) {
      expect(html).toContain(`id="f-a-${key}-reason"`);
      expect(html).toContain(`aria-describedby="f-a-${key}-reason"`);
    }
  });

  it('disables without a reason for true, and not at all for an empty string', () => {
    const html = render(every({ disabled: true }));
    expect(controls(html).filter(isDisabled)).toHaveLength(12);
    expect(html).not.toContain('prop-reason');
    expect(controls(render(every({ disabled: '' }))).some(isDisabled)).toBe(false);
  });

  it('leaves hidden fields out, and the section when nothing is left in it', () => {
    const one = render({ screens: { a: { txt: { hidden: true } } } });
    expect(one).not.toContain('글자');
    expect(one).toContain('숫자');

    const none = render({ ...every({ hidden: true }), global: { user: { hidden: true } } });
    expect(none).toContain('지금 상태에서는 바꿀 수 있는 값이 없습니다.');
    expect(none).not.toContain('모두 기본값');
    expect(none).not.toContain('앱 전체');
  });
});
