import { useId } from "react";

export function Choice({
  label,
  options,
  chosen,
  choose,
}: {
  label: string;
  options: string[];
  chosen: number;
  choose: (index: number) => void;
}) {
  const name = useId();
  return (
    <fieldset aria-label={label} className="choice">
      {options.map((option, i) => (
        <label key={i} className="check">
          <input type="radio" name={name} checked={i === chosen} onChange={() => choose(i)} />
          {option}
        </label>
      ))}
    </fieldset>
  );
}
