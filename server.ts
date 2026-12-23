// When an agent ends its turn in a thread where the user writes, Claude guesses the user's next message through the
// user's own Claude Code sign-in; the app shows it above the composer.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { defineRpcContract, type BbPluginApi } from "@get-bb/plugin-sdk";
import { z } from "zod";
import { SYSTEM, clean, prompt, transcript, worthIt } from "./prompt.ts";

const TIMEOUT_MS = 180_000;
const PAGES = 4; // 4 × 100 newest events; older talk is too far back to matter

const thread = z.object({ threadId: z.string().min(1) });
export const rpcContract = defineRpcContract({
  get: { input: thread, output: z.object({ text: z.string() }) },
});

// ponytail: in memory, so a bb restart loses the current suggestions; the next turn end makes a new one
const tips = new Map<string, string>();
const running = new Map<string, AbortController>();

function claude(model: string, input: string, signal: AbortSignal): Promise<string> {
  const cwd = mkdtempSync(join(tmpdir(), "next-reply-")); // an empty folder: no project settings, no hooks
  const env: NodeJS.ProcessEnv = { ...process.env, PATH: [process.env.PATH, join(homedir(), ".local/bin"), "/opt/homebrew/bin", "/usr/local/bin"].join(delimiter) };
  delete env.CLAUDECODE; delete env.CLAUDE_CODE_ENTRYPOINT;
  return new Promise<string>((resolve, reject) => {
    const p = spawn("claude", ["-p", "--setting-sources", "project", "--model", model, "--effort", "high", "--tools", "",
      "--no-session-persistence", "--strict-mcp-config", "--system-prompt", SYSTEM, "--output-format", "json"],
      { cwd, env, signal, timeout: TIMEOUT_MS, stdio: ["pipe", "pipe", "pipe"] });
    let out = "", err = "";
    p.stdout.on("data", (b) => (out += b));
    p.stderr.on("data", (b) => (err += b));
    p.stdin.on("error", () => {}); // claude left early: "close" says why
    p.on("error", reject);
    p.on("close", (code) => {
      try {
        const r = JSON.parse(out);
        if (code === 0 && !r.is_error && typeof r.result === "string") return resolve(r.result);
        reject(new Error(`claude exit ${code}: ${String(r.result ?? "").slice(0, 200)}`));
      } catch { reject(new Error(`claude exit ${code}: ${(err || out).slice(0, 200)}`)); }
    });
    p.stdin.end(input);
  }).finally(() => rmSync(cwd, { recursive: true, force: true }));
}

export default function plugin(bb: BbPluginApi) {
  const sdk = bb.sdk as any;
  const settings = bb.settings.define({
    model: { type: "string", label: "Claude model", default: "claude-sonnet-5-6" },
    samples: { type: "boolean", label: "Learn my style from my short messages in other threads", default: true },
  });
  const changed = (threadId: string) => bb.realtime.publish("tip", { threadId });
  const forget = (threadId: string) => {
    running.get(threadId)?.abort(); running.delete(threadId);
    if (tips.delete(threadId)) changed(threadId);
  };

  // Short messages of the user from the newest threads show the model how they write. Read at most once an hour.
  let samples: { threadId: string; text: string }[] = [], samplesAt = 0;
  async function freshSamples(skip: string): Promise<string[]> {
    if (Date.now() - samplesAt > 3_600_000) {
      samplesAt = Date.now();
      const list = await sdk.threads.list({ parentThreadId: "none", limit: 15 }).catch(() => null);
      const rows: any[] = list?.threads ?? list?.items ?? (Array.isArray(list) ? list : []);
      const got: typeof samples = [];
      for (const t of rows) {
        const page = await sdk.threads.events.list({ threadId: t.id, order: "desc", limit: 100, types: ["client/turn/requested"] }).catch(() => null);
        got.push(...transcript(page?.events ?? page?.items ?? []).filter((x) => x.who === "user" && x.text.length <= 200).slice(-6).map((x) => ({ threadId: t.id, text: x.text })));
      }
      samples = got.slice(-60);
    }
    return samples.filter((m) => m.threadId !== skip).map((m) => m.text);
  }

  async function suggest(threadId: string) {
    const ac = new AbortController();
    running.set(threadId, ac);
    const events: any[] = [];
    let before: number | string | undefined;
    for (let i = 0; i < PAGES; i++) {
      const page = await sdk.threads.events.list({ threadId, order: "desc", limit: 100, types: ["client/turn/requested", "item/completed"], ...(before == null ? {} : { beforeSeq: before }) });
      const got = page?.events ?? page?.items ?? (Array.isArray(page) ? page : []);
      events.push(...got);
      if (got.length < 100) break;
      before = got.at(-1)?.seq;
    }
    const turns = transcript(events);
    if (!worthIt(turns)) return;
    const { model, samples: learn } = await settings.get();
    const text = clean(await claude(model, prompt(turns, learn ? await freshSamples(threadId) : []), ac.signal));
    if (ac.signal.aborted || running.get(threadId) !== ac) return; // the thread moved on
    running.delete(threadId);
    if (!text) return;
    tips.set(threadId, text);
    changed(threadId);
  }

  bb.events.on("thread.active", ({ thread }) => forget(thread.id));
  bb.events.on("thread.idle", ({ thread }) => {
    if ((thread as any).parentThreadId || (thread as any).visibility === "hidden") return; // only threads the user talks in
    forget(thread.id);
    suggest(thread.id).catch((e) => { if (!String(e).includes("abort")) bb.log.warn(`suggestion for ${thread.id} failed: ${e}`); });
  });
  bb.events.on("thread.archived", ({ thread }) => forget(thread.id));
  bb.events.on("thread.deleted", ({ thread }) => forget(thread.id));

  bb.rpc.register(rpcContract, { get: ({ threadId }) => ({ text: tips.get(threadId) ?? "" }) });
}
