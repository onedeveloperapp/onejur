// The pause and play of an example that changes by itself (parity SP-016): what moves for more than five seconds beside
// other content can be paused (WCAG 2.2, 2.2.2). Pressed while it runs, it pauses; once stopped, it plays the examples
// again. Rendered by the islands that change by themselves (the radar, the typing line), never alone. Its two marks are
// drawn here, so the islands carry no icon library.
import { IconButton } from "../../../ui/icon-button.tsx";

export function AutoplayButton({
  running,
  onToggle,
  pauseLabel,
  playLabel,
}: {
  running: boolean;
  onToggle: () => void;
  pauseLabel: string;
  playLabel: string;
}) {
  const label = running ? pauseLabel : playLabel;
  return (
    <IconButton label={label} title={label} onClick={onToggle}>
      <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
        {running ? (
          <path d="M3 3a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zm6 0a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1z" />
        ) : (
          <path d="M4 2.6a1 1 0 0 1 1.5-.86l8.6 5.4a1 1 0 0 1 0 1.72l-8.6 5.4A1 1 0 0 1 4 13.4z" />
        )}
      </svg>
    </IconButton>
  );
}
