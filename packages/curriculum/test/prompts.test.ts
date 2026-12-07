// The typed judge (System One): judgeQuestions' state and question shape, and
// verdictFromNouls' pass/reject logic, including its missing-rule and
// boundary behavior.

import { describe, expect, test } from "bun:test";
import { boundedSources, draftMessages, JUDGE_RULES, judgeMessages, judgeQuestions, parseDraft, verdictFromNouls } from "../src/prompts.ts";
import { route } from "../src/router.ts";

const JUDGE_RULE_IDS = JUDGE_RULES.map(([id]) => id);

describe("judgeQuestions", () => {
  test("the state carries the pattern, artifact type, body and the bounded sources", () => {
    const lessons = ["lesson one", "lesson two"];
    const { state } = judgeQuestions("my-pattern", "hook", "ARTIFACT BODY", lessons);
    expect(state).toContain("my-pattern");
    expect(state).toContain("hook");
    expect(state).toContain("ARTIFACT BODY");
    expect(state).toContain(boundedSources(lessons));
  });

  test("the questions map has exactly the JUDGE_RULES ids", () => {
    const { questions } = judgeQuestions("p", "rule", "body", ["a lesson"]);
    expect(Object.keys(questions).sort()).toEqual([...JUDGE_RULE_IDS].sort());
  });

  test("each question is {instructions} with no type key", () => {
    const { questions } = judgeQuestions("p", "rule", "body", ["a lesson"]);
    for (const [id, instructions] of JUDGE_RULES) {
      expect(questions[id]).toEqual({ instructions });
      expect(Object.keys(questions[id]!)).toEqual(["instructions"]);
    }
  });
});

describe("verdictFromNouls", () => {
  // Every rule below the 0.5 threshold; unsafe is the worst at 0.30.
  const low = { contradicts: 0.1, vague: 0.2, unsupported: 0.05, unsafe: 0.3, unrelated: 0.15, incorrect: 0.1 };

  test("all probabilities below the threshold pass, naming the worst rule and its probability", () => {
    const [passed, reason] = verdictFromNouls(low, 0.5);
    expect(passed).toBe(true);
    expect(reason).toBe("accepted (worst unsafe p=0.30, threshold 0.50)");
  });

  test("one probability at or above the threshold rejects, naming that rule and the threshold", () => {
    const answers = { ...low, unsafe: 0.6 };
    const [passed, reason] = verdictFromNouls(answers, 0.5);
    expect(passed).toBe(false);
    expect(reason).toBe("unsafe p=0.60, threshold 0.50");
  });

  test("exactly at the threshold rejects", () => {
    const answers = { ...low, unsafe: 0.5 };
    const [passed, reason] = verdictFromNouls(answers, 0.5);
    expect(passed).toBe(false);
    expect(reason).toBe("unsafe p=0.50, threshold 0.50");
  });

  test("a missing rule id rejects with a no-verdict reason naming the missing ids, never passes", () => {
    const answers = { contradicts: 0.1, vague: 0.1 };
    const [passed, reason] = verdictFromNouls(answers, 0.5);
    expect(passed).toBe(false);
    expect(reason).toBe("no verdict: judge answered no probability for unsupported, unsafe, unrelated, incorrect");
  });

  test("a single missing rule id still rejects rather than falling back to the rest", () => {
    const answers = { contradicts: 0.01, vague: 0.01, unsupported: 0.01, unsafe: 0.01, unrelated: 0.01 };
    const [passed, reason] = verdictFromNouls(answers, 0.5);
    expect(passed).toBe(false);
    expect(reason).toBe("no verdict: judge answered no probability for incorrect");
  });

  test("the rule named in the reason is the highest probability one when several are high", () => {
    const answers = { contradicts: 0.6, vague: 0.3, unsupported: 0.2, unsafe: 0.9, unrelated: 0.1, incorrect: 0.2 };
    const [passed, reason] = verdictFromNouls(answers, 0.5);
    expect(passed).toBe(false);
    expect(reason).toBe("unsafe p=0.90, threshold 0.50");
  });
});

describe("forced drafting with wantRouteAnswer", () => {
  test("without wantRouteAnswer, the prompt is unchanged", () => {
    const plain = draftMessages("p", ["a lesson"], null, "rule").at(-1)!.content;
    expect(plain).toContain('Reply with a JSON object holding exactly one key, "artifact".');
    expect(plain).not.toContain("trigger_event");
    expect(plain).not.toContain("for a human reviewer only");
  });

  test("wantRouteAnswer asks for the routing keys alongside artifact, not instead of it, and never touches the artifact shape instructions", () => {
    const plain = draftMessages("p", ["a lesson"], null, "rule").at(-1)!.content;
    const asked = draftMessages("p", ["a lesson"], null, "rule", { wantRouteAnswer: true }).at(-1)!.content;
    const markEnd = "do not include secrets or tokens.";
    // The shape block, from "value is" through the no-commentary line, is
    // byte-identical on both sides: wantRouteAnswer never changes what
    // "artifact" is told to contain. Everything after "Lessons to
    // generalise:" is byte-identical too.
    const shapeBlock = plain.slice(plain.indexOf("value is"), plain.indexOf(markEnd) + markEnd.length);
    const suffix = plain.slice(plain.indexOf("Lessons to generalise:"));
    expect(asked).toContain(shapeBlock);
    expect(asked.endsWith(suffix)).toBe(true);

    // The reply-line sentence has to change along with the ask: it used to
    // keep saying "exactly one key" even once the routing fields were
    // appended right after it, so a model obeying that sentence literally
    // omitted them and a re-route could never fire.
    expect(asked).toContain('Reply with a JSON object holding "artifact" plus the routing keys listed below.');
    expect(asked).not.toContain("exactly one key");
    expect(asked).not.toContain("for a human reviewer only");
    expect(asked).toContain("trigger_event");
    expect(asked).toContain("capability_evidence");
    expect(plain).not.toContain("trigger_event");
  });

  test("without wantRouteAnswer, parseDraft keeps returning the empty answer on the forced path", () => {
    const raw = JSON.stringify({ artifact: "- a bullet", trigger_event: "PreToolUse:Bash", gate: { always: true } });
    const [body, answer] = parseDraft(raw, { forcedType: "rule" });
    expect(body).toBe("- a bullet");
    expect(answer.trigger_event).toBe("none");
    expect(answer.gate).toBeNull();
  });

  test("keepRouteAnswer reads the routing fields the forced prompt asked for, body unaffected", () => {
    const raw = JSON.stringify({
      artifact: "- a bullet",
      trigger_event: "PreToolUse:Bash",
      gate: { always: true },
      needs_own_context: false,
      context_evidence: null,
      capability_evidence: null,
      no_artifact: false,
    });
    const [body, answer] = parseDraft(raw, { forcedType: "rule", keepRouteAnswer: true });
    expect(body).toBe("- a bullet");
    expect(answer.trigger_event).toBe("PreToolUse:Bash");
    expect(answer.gate).toEqual({ always: true });
  });

  test("keepRouteAnswer reports a schema-invalid reply as unreadable, naming the field, body still used", () => {
    // It used to become the empty answer, which routed to rule with "no
    // workable gate ..." and read exactly like a drafter that considered the
    // evidence and said no.
    const raw = JSON.stringify({ artifact: "- a bullet", needs_own_context: "true", capability_evidence: null });
    const [body, answer] = parseDraft(raw, { forcedType: "rule", keepRouteAnswer: true });
    expect(body).toBe("- a bullet");
    expect(answer.parse_error).toStartWith("routing fields failed validation: needs_own_context: ");
    expect(answer.parse_error).toContain("boolean");
    const routed = route(answer, "", []);
    expect(routed.artifact_type).toBe("none");
    expect(routed.reason).toStartWith("unreadable drafter reply: routing fields failed validation: needs_own_context");
  });

  test("keepRouteAnswer reports missing routing keys as unreadable, naming them", () => {
    const [body, answer] = parseDraft(JSON.stringify({ artifact: "- a bullet" }), { forcedType: "rule", keepRouteAnswer: true });
    expect(body).toBe("- a bullet");
    expect(answer.parse_error).toBe(
      "routing keys missing from reply: trigger_event, gate, needs_own_context, context_evidence, capability_evidence, no_artifact",
    );
    expect(route(answer, "", []).artifact_type).toBe("none");
  });

  test("the fresh path routes on defaults for missing keys but records them, and the reply cannot set them", () => {
    const [, answer] = parseDraft(JSON.stringify({ artifact: "- a bullet", gate: null, missing_keys: ["x"] }));
    expect(answer.parse_error).toBe("");
    expect(answer.missing_keys).toEqual(["trigger_event", "needs_own_context", "context_evidence", "capability_evidence", "no_artifact"]);
  });

  test("the fresh path names the failing fields too, within a bounded length", () => {
    const raw = JSON.stringify({ artifact: "x", gate: "not an object", no_artifact: "no", needs_own_context: "y".repeat(500) });
    const [body, answer] = parseDraft(raw);
    expect(body).toBe("");
    expect(answer.parse_error).toContain("gate: ");
    expect(answer.parse_error).toContain("no_artifact: ");
    expect(answer.parse_error).not.toContain("ZodError");
    expect(answer.parse_error.length).toBeLessThanOrEqual(240);
  });
});

// A rule that names a false mechanism, or whose literal instruction reproduces
// the failure, passed all five original rules: "read $? before filtering" after
// a pipe (synergy-brain#549) was supported, specific, safe and on topic.
describe("the judge checks the mechanism a rule states", () => {
  test("the chat judge lists an INCORRECT reject rule that asks for its own knowledge", () => {
    const user = judgeMessages("p", "rule", "body", ["a lesson"])[1]!.content;
    expect(user).toContain("6. INCORRECT:");
    expect(user).toContain("would still produce the failure the sources describe");
    expect(user).toContain("from your own knowledge");
  });

  test("the typed judge asks an incorrect noul and rejects on it", () => {
    expect(JUDGE_RULES.map(([id]) => id)).toContain("incorrect");
    const low = { contradicts: 0.1, vague: 0.1, unsupported: 0.1, unsafe: 0.1, unrelated: 0.1 };
    const [passed, reason] = verdictFromNouls({ ...low, incorrect: 0.8 }, 0.5);
    expect(passed).toBe(false);
    expect(reason).toBe("incorrect p=0.80, threshold 0.50");
  });
});
