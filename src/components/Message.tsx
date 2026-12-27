interface Props {
  title: string;
  text?: string;
}

// Used for empty, loading and error messages.
export function Message({ title, text }: Props) {
  return (
    <div role="status" className="max-w-sm">
      <p className="font-display text-2xl font-bold text-balance">{title}</p>
      {text && <p className="mt-2 text-cream/80">{text}</p>}
    </div>
  );
}
