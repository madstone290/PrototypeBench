import { flattenScreens, type FieldSpec, type Manifest, type ManifestScreen } from '@prototypebench/sdk';
import type { HistoryEvent } from './session';
import type { IconName } from './components/Icon';

const pad = (n: number) => String(n).padStart(2, '0');
/** HH:MM:SS */
export function clock(t: number): string {
  const d = new Date(t);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function screenMap(manifest: Manifest): Map<string, ManifestScreen> {
  return new Map(flattenScreens(manifest.tree).map((s) => [s.id, s]));
}

export function formatValue(value: unknown, spec?: FieldSpec): string {
  if (spec?.kind === 'boolean') return value ? '켜짐' : '꺼짐';
  if (spec?.kind === 'select') return spec.options.find((o) => o.value === value)?.label ?? String(value);
  if (typeof value === 'string') return value === '' ? '(빈 값)' : `"${value}"`;
  const json = JSON.stringify(value);
  return json.length > 48 ? `${json.slice(0, 47)}…` : json;
}

export interface Described {
  tag: string;
  icon: IconName;
  tone: 'nav' | 'jump' | 'state' | 'action' | 'system';
  text: string;
  via?: '앱' | '패널';
}

export function describeEvent(event: HistoryEvent, manifest: Manifest): Described {
  const screens = screenMap(manifest);
  const title = (id: string | null | undefined) => (id ? (screens.get(id)?.title ?? id) : '—');
  const via = (v: 'app' | 'workbench') => (v === 'app' ? '앱' : '패널');

  switch (event.kind) {
    case 'connect':
      return { tag: '연결', icon: 'link', tone: 'system', text: `${manifest.app.name}에 연결됨` };
    case 'reload':
      return { tag: '새로고침', icon: 'reload', tone: 'system', text: '프로토타입 페이지를 다시 불러옴' };
    case 'action':
      return { tag: '클릭', icon: 'click', tone: 'action', text: event.label, via: '앱' };
    case 'navigate':
      return event.jump
        ? { tag: '바로 진입', icon: 'jump', tone: 'jump', text: title(event.screen), via: '패널' }
        : {
            tag: '이동',
            icon: 'arrow-right',
            tone: 'nav',
            text: event.from ? `${title(event.from)} → ${title(event.screen)}` : title(event.screen),
            via: via(event.via),
          };
    case 'state': {
      const spec = event.scope === 'global' ? manifest.global[event.key] : screens.get(event.screen ?? '')?.fields[event.key];
      const where = event.scope === 'global' ? '앱 전체' : title(event.screen);
      return {
        tag: '값 변경',
        icon: 'controls',
        tone: 'state',
        text: `${where} · ${spec?.label ?? event.key} = ${formatValue(event.value, spec)}`,
        via: via(event.via),
      };
    }
    case 'screen-reset':
      return { tag: '초기화', icon: 'reset', tone: 'system', text: `${title(event.screen)} 값을 기본값으로`, via: '패널' };
    case 'restore':
      return {
        tag: '되돌림',
        icon: 'undo',
        tone: 'system',
        text: event.target ? `${clock(event.target.time)} 지점(${title(event.target.screen)})으로 되돌아감` : '이전 지점으로 되돌아감',
        via: '패널',
      };
    case 'restart':
      return { tag: '재시작', icon: 'restart', tone: 'system', text: `진입점(${title(manifest.entry)})부터 다시 시작`, via: '패널' };
  }
}
