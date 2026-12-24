import { useId, type ComponentProps, type FC } from "react";

import { Input } from "@/components/ui/input";

export const ErrorText: FC<{ id?: string; children: string }> = ({
  id,
  children,
}) => (
  <p id={id} role="alert" className="text-ui-sm text-destructive">
    {children}
  </p>
);

export const FormField: FC<
  ComponentProps<typeof Input> & { label: string; error?: string | null }
> = ({ label, error, ...props }) => {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-ui-sm font-semibold text-foreground">
        {label}
      </label>
      <Input
        id={id}
        required
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        {...props}
      />
      {error && <ErrorText id={errorId}>{error}</ErrorText>}
    </div>
  );
};
