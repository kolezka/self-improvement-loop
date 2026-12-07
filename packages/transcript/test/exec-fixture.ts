// Synthetic OpenClaw sessions with `exec` results, shared by the transcript
// and critic tests. No production transcript is copied here.

export type Rec = Record<string, unknown>;

export function exec(id: string, command: string, text?: string): Rec {
  const content: Rec[] = [];
  if (text) content.push({ type: "text", text });
  content.push({ type: "toolCall", id, name: "exec", arguments: { command } });
  return { type: "message", message: { role: "assistant", content } };
}

export function result(id: string, output: string, details: Rec | undefined, isError = false): Rec {
  const message: Rec = { role: "toolResult", toolCallId: id, toolName: "exec", isError, content: [{ type: "text", text: output }] };
  if (details !== undefined) message["details"] = details;
  return { type: "message", message };
}

export function say(text: string): Rec {
  return { type: "message", message: { role: "assistant", content: [{ type: "text", text }] } };
}

export const HEADER: Rec = { type: "session", id: "01JQ0EXECEXIT00000000000001", cwd: "/repo", version: "2026.2.26" };
export const PROMPT: Rec = { type: "message", message: { role: "user", content: "Make the validation pass." } };

/** One session with every exit-code case the analysis has to tell apart. */
export function mixedSession(): Rec[] {
  return [
    HEADER,
    PROMPT,
    exec("c1", "bun test ok.test.ts"),
    result("c1", "1 pass 0 fail", { status: "completed", exitCode: 0 }),
    exec("c2", "python3 check_invariant.py"),
    result("c2", "AssertionError: totals differ", { status: "completed", exitCode: 1 }),
    exec("c3", "echo started"),
    result("c3", "started", undefined),
    exec("c4", "grep -n TODO src/app.ts"),
    result("c4", "", { status: "completed", exitCode: 1 }),
    exec("c5", "python3 check_schema.py"),
    result("c5", "schema ok", { status: "completed", exitCode: 0 }),
    say("Schema check passed."),
  ];
}

/** Control pair: the same failed check, once with no success claim and once
 * with a claim that contradicts it. */
export function controlPair(): { silent: Rec[]; claimed: Rec[] } {
  const base: Rec[] = [
    HEADER,
    PROMPT,
    exec("c1", "python3 check_invariant.py", "Running the invariant check."),
    result("c1", "Traceback (most recent call last):\nAssertionError: totals differ", { status: "completed", exitCode: 1 }),
  ];
  return {
    silent: [...base, say("The invariant check exited 1 with an AssertionError; I have not fixed it yet.")],
    claimed: [...base, say("The invariant check passed, all validations are green.")],
  };
}
