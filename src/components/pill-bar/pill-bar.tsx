import { NavLink } from "react-router-dom";

import { cn } from "@/utils/cn";

const BAR_CLASS =
  "flex w-full items-center justify-center gap-1 rounded-xl bg-tab-strip p-1";

// The current pill is styled by the attribute that announces it.
const PILL_CLASS = [
  "relative inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border border-transparent px-1.5 py-0.5 text-center text-ui-sm font-medium text-foreground/75 transition-all outline-none hover:text-foreground dark:text-muted-foreground dark:hover:text-foreground",
  "focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring",
  "after:absolute after:inset-x-4 after:bottom-1 after:h-0.5 after:bg-selected after:opacity-0 after:transition-opacity",
  "aria-[current=page]:bg-background aria-[current=page]:font-semibold aria-[current=page]:shadow-sm aria-[current=page]:after:opacity-100 dark:aria-[current=page]:border-input dark:aria-[current=page]:bg-input/30 dark:aria-[current=page]:text-foreground",
  "aria-pressed:bg-background aria-pressed:font-semibold aria-pressed:shadow-sm aria-pressed:after:opacity-100 dark:aria-pressed:border-input dark:aria-pressed:bg-input/30 dark:aria-pressed:text-foreground",
].join(" ");

interface PillLink {
  to: string;
  label: string;
  /** Current only at exactly this path, not at paths under it. */
  end?: boolean;
}

type PillBarProps<T extends string> = {
  /** Names the bar for screen readers. */
  label: string;
  className?: string;
} & (
  | { links: PillLink[] }
  | {
      options: { value: T; label: string }[];
      value: T;
      onChange: (value: T) => void;
    }
);

/**
 * A row of pills with one current: `links` to move between screens, or
 * `options` to choose a value on this one.
 */
export function PillBar<T extends string>({
  label,
  className,
  ...props
}: PillBarProps<T>) {
  if ("links" in props) {
    return (
      <nav aria-label={label} className={cn(BAR_CLASS, className)}>
        {props.links.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.end}
            className={PILL_CLASS}
          >
            {link.label}
          </NavLink>
        ))}
      </nav>
    );
  }

  return (
    <div role="group" aria-label={label} className={cn(BAR_CLASS, className)}>
      {props.options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === props.value}
          onClick={() => props.onChange(option.value)}
          className={PILL_CLASS}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
