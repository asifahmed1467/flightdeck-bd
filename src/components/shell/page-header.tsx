/** The heading block every tab starts with. */
export function PageHeader({ title, intro }: { title: string; intro: string }) {
  return (
    <header className="flex flex-col gap-3">
      <h1 className="text-display font-semibold text-ink">{title}</h1>
      <span aria-hidden="true" className="stitch-line block w-24 text-thread" />
      <p className="max-w-2xl text-ink-muted">{intro}</p>
    </header>
  );
}
