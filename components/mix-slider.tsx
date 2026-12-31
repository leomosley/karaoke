import { useState } from "preact/hooks";

export function MixSlider({
  label,
  value,
  onChange,
}: {
  readonly label: string;
  readonly value: number;
  readonly onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState(value);

  return (
    <label className="flex flex-1 flex-col gap-2">
      {label}
      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={draft}
        onInput={(event) => {
          setDraft(event.currentTarget.valueAsNumber);
          onChange(event.currentTarget.valueAsNumber);
        }}
        className="h-8 w-full accent-wipe"
      />
    </label>
  );
}
