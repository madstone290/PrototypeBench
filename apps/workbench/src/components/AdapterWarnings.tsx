import { Icon } from './Icon';

/** Problems in the adapter declaration or reported while running, folded by default. */
export function AdapterWarnings({ warnings }: { warnings: string[] }) {
  return (
    <details className="adapter-warnings">
      <summary>
        <Icon name="warning" size={14} />
        어댑터 경고 {warnings.length}개
      </summary>
      <ul>
        {warnings.map((w) => (
          <li key={w}>{w}</li>
        ))}
      </ul>
    </details>
  );
}
