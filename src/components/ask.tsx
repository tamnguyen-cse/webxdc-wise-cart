import { useState, useSyncExternalStore } from "react";

import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
  createAlertDialogController,
} from "@/components/liquid-glass/glass-dialog";

/* Every question the app asks before something that cannot be taken back: one alert, asked
   from code. Never window.confirm, which shows nothing in Delta Chat on iOS. Answers are
   written Cancel first, the main action last; the footer orders and stacks them. */

export type Answer = { value: string; label: string; main?: boolean };
type Question = { title: string; message: string; answers: Answer[]; notice?: boolean };

const controller = createAlertDialogController();
let waiting = 0;
let question: Question = { title: "", message: "", answers: [] };
const listeners = new Set<() => void>();
let queue: Promise<unknown> = Promise.resolve();

/**
 * Ask a question with up to two answers besides Cancel.
 *
 * @returns The chosen answer value, or `""` when cancelled.
 */
export function choose(
  title: string,
  message: string,
  answers: Answer[],
  notice = false,
): Promise<string> {
  waiting++;
  const turn = queue.then(async () => {
    question = { title, message, answers, notice };
    for (const l of listeners) l();
    const { returnValue } = await controller.open();
    return typeof returnValue === "string" ? returnValue : "";
  });
  queue = turn.catch(() => undefined);
  return turn.finally(() => {
    waiting--;
  });
}

/** Ask before one irreversible action; resolves `true` when confirmed. */
export async function ask(title: string, message: string, confirm: string): Promise<boolean> {
  return (await choose(title, message, [{ value: "yes", label: confirm, main: true }])) === "yes";
}

/** Show a one-button informational notice for failures the user must see. */
export async function tell(title: string, message = ""): Promise<void> {
  await choose(title, message, [{ value: "ok", label: "OK", main: true }], true);
}

/**
 * Return `true` while an alert question is open or queued so an underlying dirty sheet does not
 * treat presses on the alert as outside-dismiss attempts.
 */
export const asking = (): boolean => waiting > 0;

/** Close an open question as Cancel would (used by the messenger's Back button). */
export const cancelQuestion = (): boolean => {
  if (!controller.isOpen()) return false;
  controller.close();
  return true;
};

export function AskHost() {
  const q = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => question,
  );
  const [ctl] = useState(() => controller);
  return (
    <GlassDialog alert controller={ctl}>
      <GlassDialogContent tint={0.86} blur={18} dim={0.42}>
        <GlassDialogTitle>{q.title}</GlassDialogTitle>
        {q.message && (
          <GlassDialogDescription className="whitespace-pre-line">
            {q.message}
          </GlassDialogDescription>
        )}
        <GlassDialogFooter>
          {!q.notice && <GlassDialogClose>Cancel</GlassDialogClose>}
          {q.answers.map((a) => (
            <GlassDialogClose key={a.value} value={a.value} variant={a.main ? "solid" : "quiet"}>
              {a.label}
            </GlassDialogClose>
          ))}
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  );
}

/**
 * Confirm deleting a record: active records may be archived instead (hidden from lists and new
 * pickers while preserving history); archived records are deleted permanently.
 */
export async function confirmDelete(
  label: string,
  archived: boolean,
  detail = "",
): Promise<"delete" | "archive" | ""> {
  const more = detail ? `${detail} ` : "";
  if (archived) {
    const yes = await ask(`Delete “${label}” forever?`, `${more}You can’t undo this.`, "Delete");
    return yes ? "delete" : "";
  }
  const pick = await choose(
    `Delete “${label}”?`,
    `${more}Archive it instead to hide it from lists and new use while keeping its history. Deleting can’t be undone.`,
    [
      { value: "archive", label: "Archive" },
      { value: "delete", label: "Delete", main: true },
    ],
  );
  return pick === "delete" || pick === "archive" ? pick : "";
}
