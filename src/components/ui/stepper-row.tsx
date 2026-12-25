import { useId } from "react";
import { NumberField } from "@base-ui/react/number-field";
import { MinusIcon, PlusIcon } from "@phosphor-icons/react";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/utils/cn";

interface StepperRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  /** Passed to Base UI's number formatter for the displayed value (e.g. `{ style: "percent" }`). */
  format?: Intl.NumberFormatOptions;
  /** Static unit text shown after the value, for cases `format` can't express (e.g. "px"). */
  suffix?: string;
  /** Dims and freezes the row — used when a parent toggle disables the setting. */
  disabled?: boolean;
  className?: string;
}

function StepperRow({
  label,
  value,
  min,
  max,
  step,
  onChange,
  format,
  suffix,
  disabled,
  className,
}: StepperRowProps) {
  // At a limit the button is only marked as disabled, because a disabled button
  // drops keyboard focus. The limits are applied below for the same reason:
  // given `min` and `max`, Base UI disables the buttons itself.
  const labelId = useId();
  const atMin = value <= min;
  const atMax = value >= max;

  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-x-4 gap-y-2 transition-opacity",
        disabled && "pointer-events-none opacity-40",
        className,
      )}
    >
      <span id={labelId} className="metadata">
        {label}
      </span>
      <NumberField.Root
        value={value}
        step={step}
        disabled={disabled}
        format={format}
        onValueChange={(next) => {
          if (next === null) return;
          const clamped = Math.min(max, Math.max(min, next));
          if (clamped !== value) onChange(clamped);
        }}
      >
        <NumberField.Group
          aria-labelledby={labelId}
          className="flex items-center gap-3"
        >
          <NumberField.Decrement
            tabIndex={0}
            aria-disabled={atMin || undefined}
            aria-label={`Decrease ${label.toLowerCase()}`}
            className={cn(
              buttonVariants({ variant: "outline", size: "icon-sm" }),
            )}
          >
            <MinusIcon className="size-3.5" weight="light" />
          </NumberField.Decrement>

          <span className="flex items-center justify-center gap-1 whitespace-nowrap">
            {/* Base UI also renders a visually-hidden native <input type="number">
                for form/validation purposes — this data-testid disambiguates
                the visible formatted field from that shadow input in tests. */}
            {/* readOnly + tabIndex -1: the value changes only via the
                +/- buttons — no typing, no pointer scrub-drag. Base UI leaves
                those out of the tab order, expecting the field to be in it,
                so they are put back. */}
            {/* w-[4ch]: fits the widest value ("100%") with tabular-nums so
                every row's +/- buttons line up; the suffix sits outside it. */}
            <NumberField.Input
              readOnly
              aria-label={label}
              tabIndex={-1}
              data-testid={`stepper-input-${label}`}
              className="w-[4ch] bg-transparent text-center text-ui tabular-nums outline-none"
            />
            {suffix && (
              <span className="text-ui text-muted-foreground">{suffix}</span>
            )}
          </span>

          <NumberField.Increment
            tabIndex={0}
            aria-disabled={atMax || undefined}
            aria-label={`Increase ${label.toLowerCase()}`}
            className={cn(
              buttonVariants({ variant: "outline", size: "icon-sm" }),
            )}
          >
            <PlusIcon className="size-3.5" weight="light" />
          </NumberField.Increment>
        </NumberField.Group>
      </NumberField.Root>
    </div>
  );
}

export { StepperRow };
