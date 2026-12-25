import type { ReactNode } from "react";

/* Domain-specific plain building blocks kept beside the shared parts from "@/ui". */

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-3xl bg-white p-4 shadow-sm dark:bg-neutral-900 ${className}`}>
      {children}
    </section>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="mb-2 px-1 text-xs font-semibold tracking-wide text-neutral-500 uppercase">
      {children}
    </h2>
  );
}

export function Hint({ children, warn = false }: { children: ReactNode; warn?: boolean }) {
  return (
    <p className={`text-sm ${warn ? "text-orange-600 dark:text-orange-400" : "text-neutral-500"}`}>
      {children}
    </p>
  );
}

export function Banner({ children }: { children: ReactNode }) {
  return <div className="soft rounded-2xl bg-current/5 p-3 text-sm">{children}</div>;
}
