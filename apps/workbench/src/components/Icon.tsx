/** A Material Symbols (outlined) glyph. Decorative: label the control, not the icon. */
export function Icon({ name, filled = false, className = '' }: { name: string; filled?: boolean; className?: string }) {
  return (
    <span className={`material-symbols-outlined icon ${filled ? 'filled' : ''} ${className}`} aria-hidden>
      {name}
    </span>
  );
}
