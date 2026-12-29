interface Props {
  title: string;
  text?: string;
}

// Used for empty, loading and error messages, on light pages and in the dark reel area.
export function Message({ title, text }: Props) {
  return (
    <div role="status" className="max-w-md py-1">
      <p className="text-base font-normal opacity-75">{title}</p>
      {text && <p className="mt-1 text-sm opacity-65">{text}</p>}
    </div>
  );
}
