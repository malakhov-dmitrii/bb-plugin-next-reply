import { test } from "node:test";
import assert from "node:assert/strict";
import { clean, prompt, transcript, worthIt } from "./prompt.ts";

const ask = (text: string, extra = {}) => ({ type: "client/turn/requested", data: { initiator: "user", senderThreadId: null, input: [{ type: "text", text }], ...extra } });
const say = (text: string) => ({ type: "item/completed", data: { item: { type: "agentMessage", text } } });
const tool = { type: "item/completed", data: { item: { type: "commandExecution", command: "ls" } } };
const tag = (s: string) => `<reply>${s}</reply>`;

test("events newest first become turns oldest first; other agents and tools are told apart", () => {
  const t = transcript([say("done"), tool, ask("hello", { senderThreadId: "thr_x" }), ask("[nightly] 3 failures"), ask("fix the login")]);
  assert.deepEqual(t.map((x) => x.who), ["user", "other", "other", "agent"]);
  assert.ok(worthIt(t));
  assert.ok(!worthIt(t.slice(0, 3)), "the last word is not the agent's");
  assert.ok(!worthIt(t.slice(1)), "the user never wrote here");
});

test("a long thread keeps its newest part under the cap", () => {
  const t = transcript(Array.from({ length: 40 }, (_, i) => say(`${i} ${"x".repeat(3000)}`)));
  assert.ok(t.length < 40 && t.at(-1)!.text.startsWith("0 "));
  assert.ok(prompt(t).endsWith("### User (next message)\n"));
});

test("the reply is cleaned to the bare message", () => {
  assert.equal(clean(tag("“ship it”")), "ship it");
  assert.equal(clean(tag("User: yes, go on")), "yes, go on");
  assert.equal(clean(tag("### User (next message)\nyes")), "yes");
  assert.equal(clean(tag(" - ")), "");
  assert.equal(clean(tag("x".repeat(400))).length, 300);
  assert.equal(clean(tag("можно, но сначала тесты")), "можно, но сначала тесты");
});

test("the model's thoughts never become the user's message", () => {
  assert.equal(clean(`The user is annoyed and will push.\n\n${tag("where is the fix?")}`), "where is the fix?");
  assert.equal(clean("ship it"), "", "no tag");
  assert.equal(clean("<reply>ship it"), "", "cut off");
  assert.equal(clean("<reply>yes</reply> or maybe not </reply>"), "", "broken tags");
  assert.equal(clean(tag("The user is annoyed by the delay")), "");
  assert.equal(clean(tag("Most likely they ask for a status")), "");
  assert.equal(clean(tag("One.\n\nTwo.\n\nThree.")), "");
  assert.equal(clean(tag("the user table needs an index")), "the user table needs an index");
});
