import { Toaster as UIToaster } from "@/components/ui/sonner";
import type { AppTheme } from "@/types/preferences.types";

export function Toaster({ theme }: { theme: AppTheme }) {
  return (
    <UIToaster
      theme={theme}
      position="top-center"
      richColors
      toastOptions={{
        classNames: {
          toast: "bg-card text-card-foreground border-border shadow-soft",
          title: "font-medium",
          description: "text-muted-foreground",
          actionButton:
            "touch-target relative bg-accent text-accent-foreground hover:bg-accent/90",
          cancelButton: "bg-muted text-muted-foreground hover:bg-muted/80",
        },
      }}
    />
  );
}
