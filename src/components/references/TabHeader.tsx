interface Props {
  description: string;
  actionLabel: string;
  onAction: () => void;
}

export function TabHeader({ description, actionLabel, onAction }: Props) {
  return (
    <div className="tab-header">
      <p>{description}</p>
      <button type="button" className="button primary" onClick={onAction}>
        {actionLabel}
      </button>
    </div>
  );
}
