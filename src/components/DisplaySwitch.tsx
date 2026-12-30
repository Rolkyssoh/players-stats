import type { Display } from "../values";

interface Props {
  display: Display;
  onChange: (display: Display) => void;
}

export function DisplaySwitch({ display, onChange }: Props) {
  return (
    <fieldset className="switch">
      <legend>Afficher les volumes</legend>
      {(["per90", "total"] as const).map((d) => (
        <label key={d}>
          <input
            type="radio"
            name="display"
            checked={display === d}
            onChange={() => onChange(d)}
          />
          <span>{d === "per90" ? "Par 90 min" : "En total"}</span>
        </label>
      ))}
    </fieldset>
  );
}
