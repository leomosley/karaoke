export function LyricTitle({ children, className }: { readonly children: string; readonly className: string }) {
  return (
    <h1 className={`relative w-fit font-display leading-tight ${className}`}>
      <span className="lyric text-white">{children}</span>
      <span aria-hidden className="lyric lyric-wipe absolute inset-0 text-wipe">
        {children}
      </span>
    </h1>
  );
}
