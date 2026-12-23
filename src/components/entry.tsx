import Link from "next/link";
import { login, signup } from "@/app/actions";
import { operator } from "@/lib/legal";
import type { PaidPlan } from "@/lib/plans";
import { ActionForm, TimezoneField } from "./form";
import { Slip } from "./ui";

export function Entry({ mode, invite = "", team, plan }: { mode: "login" | "signup"; invite?: string; team?: string; plan?: PaidPlan }) {
  const up = mode === "signup";
  const q = invite ? `?invite=${encodeURIComponent(invite)}` : "";
  return (
    <Slip stock={up ? undefined : "var(--color-paper-yellow)"}>
      <h1 className="text-4xl font-extrabold">{team ? `Join ${team}` : up ? "Start with one draft" : "Welcome back"}</h1>
      <ActionForm action={up ? signup : login} submit={up ? "Create account" : "Log in"} busy={up ? "Creating" : "Checking"} className="mt-8 space-y-5">
        <input type="hidden" name="invite" value={invite} />{plan && <input type="hidden" name="plan" value={plan} />}
        {up && <><TimezoneField /><label className="block"><span className="label">Name</span><input className="field" name="name" autoComplete="name" required maxLength={80} /></label></>}
        <label className="block"><span className="label">Email</span><input className="field" type="email" name="email" autoComplete="email" required /></label>
        <label className="block"><span className="label">Password</span><input className="field" type="password" name="password" autoComplete={up ? "new-password" : "current-password"} required minLength={up ? 10 : undefined} />{up && <span className="hint mt-1 block">At least 10 characters</span>}</label>
      </ActionForm>
      {up && operator().inForce && <p className="hint mt-5">By creating an account you accept the <Link className="link" href="/terms">terms of use</Link>. We explain here <Link className="link" href="/privacy">how we handle data</Link>.</p>}
      {!up && <p className="mt-5"><Link className="link" href="/forgot">Forgot your password?</Link></p>}
      <p className="mt-8 text-soft">{up ? <>Already have an account? <Link className="link" href={`/login${q}`}>Log in</Link></> : <>New here? <Link className="link" href={`/signup${q}`}>Create an account</Link></>}</p>
    </Slip>
  );
}
