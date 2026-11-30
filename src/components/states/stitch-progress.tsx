/**
 * Indeterminate loading line drawn as a running kantha stitch.
 * With reduced motion the stitches stay still; the label still announces.
 */
export function StitchProgress({ label, className = '' }: { label: string; className?: string }) {
  return (
    <div role="status" aria-live="polite" className={`flex flex-col items-center gap-3 ${className}`}>
      <span aria-hidden="true" className="stitch-line animate-stitch-run block h-[3px] w-40 text-thread" />
      <span className="text-small text-ink-muted">{label}</span>
    </div>
  );
}
