// The suggestion as a line above the thread's composer. Space in the empty box (or a click) puts it in.
import { useCallback, useEffect, useRef, useState } from "react";
import { definePluginApp, useComposer, useRealtime, useRpc } from "@get-bb/plugin-sdk/app";
import type { rpcContract } from "./server";

const MARK = "data-next-reply";

// The focused editor is this composer's: the nearest ancestor of the line that holds the focus holds no other line
// (two split panes each have their own line and composer).
function mine(line: HTMLElement | null): boolean {
  const a = document.activeElement as HTMLElement | null;
  if (!line || !a || !(a.isContentEditable || a.tagName === "TEXTAREA")) return false;
  for (let p = line.parentElement, i = 0; p && i < 12; p = p.parentElement, i++)
    if (p.contains(a)) return p.querySelectorAll(`[${MARK}]`).length === 1;
  return false;
}

function NextReply() {
  const composer = useComposer();
  const threadId = composer.scope.kind === "thread" ? composer.scope.threadId : null;
  const rpc = useRpc<typeof rpcContract>();
  const [tip, setTip] = useState("");
  const line = useRef<HTMLDivElement>(null);
  const load = useCallback(() => {
    if (threadId) rpc.call("get", { threadId }).then((r) => setTip(r.text), () => setTip(""));
  }, [rpc, threadId]);
  useEffect(load, [load]);
  useRealtime("tip", (p) => { if ((p as { threadId?: string } | null)?.threadId === threadId) load(); });

  const show = !!tip && composer.isEmpty && !composer.isRunning;
  const put = useCallback(() => composer.replace({ text: tip, mentions: [] }), [composer, tip]);
  useEffect(() => {
    if (!show) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== " " || e.repeat || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (!composer.isEmpty || !mine(line.current)) return;
      e.preventDefault(); e.stopPropagation();
      put();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [show, composer, put]);

  if (!show) return null;
  return (
    <div {...{ [MARK]: "" }} ref={line} onClick={put} title="Put it in the message box"
      style={{ display: "flex", gap: 8, alignItems: "baseline", padding: "4px 10px", cursor: "pointer", fontSize: 13, color: "var(--muted-foreground)" }}>
      <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>💡 {tip}</span>
      <span style={{ flexShrink: 0, fontSize: 11, opacity: 0.7 }}>Space to insert</span>
    </div>
  );
}

export default definePluginApp((app) => {
  app.composer.customize({ id: "next-reply", scopes: ["thread"], banners: [{ id: "next-reply", chrome: "bare", component: NextReply }] });
});
