import type { ReactNode } from "react";

import { ask, asking } from "@/components/ask";
import {
  GlassDialog,
  GlassDialogContent,
  GlassDialogFooter,
  GlassDialogTitle,
} from "@/components/liquid-glass/glass-dialog";
import { SheetBody } from "@/components/ui";

/** Ask before discarding unsaved edits in an open sheet. */
export async function confirmDiscard(): Promise<boolean> {
  return ask("Discard your changes?", "What you typed here will be lost.", "Discard");
}

/**
 * A record's view or editor: a frosted glass pane with its title, a scrolling inner body, and
 * `GlassDialogClose` actions in its footer. Escape or pressing outside asks first when `dirty`.
 */
export function Sheet({
  open,
  title,
  dirty = false,
  onClose,
  footer,
  children,
}: {
  open: boolean;
  title: ReactNode;
  dirty?: boolean;
  onClose: (value: string) => void;
  footer: ReactNode;
  children: ReactNode;
}) {
  return (
    <GlassDialog
      open={open}
      dismissible={!dirty}
      onDismissAttempt={async () => {
        if (asking()) return;
        if (await confirmDiscard()) onClose("");
      }}
      onOpenChange={(next, details) => {
        if (!next) onClose(typeof details.returnValue === "string" ? details.returnValue : "");
      }}
    >
      <GlassDialogContent tint={0.86} blur={18} dim={0.42}>
        <GlassDialogTitle className="break-words">{title}</GlassDialogTitle>
        <SheetBody>{children}</SheetBody>
        <GlassDialogFooter>{footer}</GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  );
}
