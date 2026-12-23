"use client";
import { Check, Copy } from "lucide-react";
import { useState, useTransition } from "react";
import type { Result } from "@/app/actions";

/** Keeps what the person typed when the server says no. */
export function ActionForm({ action, submit, children, className = "", button = "btn btn-main", clear = false, busy = "Saving", confirm }: {
  action: (f: FormData) => Promise<Result<unknown>>; submit: React.ReactNode; children?: React.ReactNode; className?: string; button?: string; clear?: boolean; busy?: string; confirm?: string;
}) {
  const [pending, start] = useTransition();
  const [r, setR] = useState<Result<unknown>>({});
  const [asked, setAsked] = useState(false);
  return (
    <form className={className} onSubmit={(e) => {
      e.preventDefault();
      if (confirm && !asked) return setAsked(true);
      const form = e.currentTarget, data = new FormData(form);
      setAsked(false);
      start(async () => {
        const out = await action(data).catch((): Result => ({ error: "No connection. Check your internet and try again." }));
        setR(out ?? {});
        if (clear && !out?.error) form.reset();
      });
    }}>
      {children}
      <div className="flex flex-wrap items-center gap-2">
        <button className={button} disabled={pending}>{pending ? `${busy}…` : asked ? confirm : submit}</button>
        {asked && <button type="button" className="btn btn-quiet" onClick={() => setAsked(false)}>Keep it</button>}
        <Note r={r} />
      </div>
    </form>
  );
}

export function Note({ r }: { r: Result<unknown> }) {
  return (
    <span aria-live="polite" className="min-w-0 empty:absolute">
      {r.error && <span className="text-sm font-medium text-red">{r.error}</span>}
      {!r.error && r.ok && <span className="text-sm font-medium text-ink">{r.ok}</span>}
    </span>
  );
}

export function CopyButton({ text, label = "Copy", className = "btn btn-plain" }: { text: string; label?: string; className?: string }) {
  const [state, set] = useState<"idle" | "done" | "failed">("idle");
  return (
    <button type="button" className={className} onClick={async () => {
      try { await navigator.clipboard.writeText(text); set("done"); } catch { set("failed"); }
      setTimeout(() => set("idle"), 2500);
    }}>
      {state === "done" ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />}
      <span aria-live="polite">{state === "done" ? "Copied" : state === "failed" ? "Copy blocked, select it by hand" : label}</span>
    </button>
  );
}

export function TimezoneField() {
  return <input type="hidden" name="timezone" ref={(el) => { if (el) el.value = Intl.DateTimeFormat().resolvedOptions().timeZone; }} />;
}

export function InviteForm({ action }: { action: (f: FormData) => Promise<Result<string>> }) {
  const [link, setLink] = useState("");
  return (
    <div className="space-y-3">
      <ActionForm submit="Create invite link" busy="Creating" className="flex flex-wrap items-end gap-3" action={async (f) => { const r = await action(f); setLink(r.data ?? ""); return r; }}>
        <label className="block"><span className="label">Role</span>
          <select name="role" className="field"><option value="editor">Editor: writes and schedules</option><option value="client">Client: reads and approves</option></select>
        </label>
      </ActionForm>
      {link && (
        <div className="flex flex-wrap items-center gap-2">
          <input readOnly value={link} aria-label="Invite link" className="field max-w-md" onFocus={(e) => e.currentTarget.select()} />
          <CopyButton text={link} />
          <p className="hint w-full">Works once, for 7 days. Send it to one person.</p>
        </div>
      )}
    </div>
  );
}
