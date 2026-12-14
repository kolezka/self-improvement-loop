import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// A caller that reads `sil ... --json` through a pipe must get every byte. On Linux, Bun
// drops output still queued on the pipe when process.exit runs (64 KiB reached the reader).
const BYTES = 300_000;
const MAIN = join(import.meta.dir, "..", "src", "main.ts");
const dir = mkdtempSync(join(tmpdir(), "sil-stdio-"));

afterAll(() => rmSync(dir, { recursive: true, force: true }));

function script(name: string, flush: boolean): string {
  const path = join(dir, name);
  writeFileSync(
    path,
    [
      `import { endStdio } from ${JSON.stringify(MAIN)};`,
      `process.stdout.write(JSON.stringify({ s: "x".repeat(${BYTES}) }) + "\\n");`,
      `process.stderr.write("e".repeat(${BYTES}) + "\\n");`,
      flush ? "await endStdio();" : "",
      "process.exit(3);",
    ].join("\n"),
  );
  return path;
}

// Real OS pipes whose readers start 0.3 s late, as a busy parent would. Bun.spawn's own pipes
// are drained eagerly by the parent and never show the loss.
async function runSlowReader(path: string) {
  const out = join(dir, "out"), err = join(dir, "err");
  const sh = `("$0" "$1" 2> >(sleep 0.3; cat > "$3")) | (sleep 0.3; cat > "$2"); c=\${PIPESTATUS[0]}; wait; exit $c`;
  const proc = Bun.spawn(["bash", "-c", sh, process.execPath, path, out, err]);
  const code = await proc.exited;
  await Bun.sleep(400); // the stderr reader runs in a process substitution bash does not wait for
  return { out: await Bun.file(out).text(), err: await Bun.file(err).text(), code };
}

describe("CLI output survives a slow pipe reader", () => {
  test("endStdio delivers all of stdout and stderr before exit, and the exit code is kept", async () => {
    const r = await runSlowReader(script("flushed.ts", true));
    expect(r.code).toBe(3);
    expect(r.out.length).toBe(BYTES + 9);
    expect(JSON.parse(r.out).s.length).toBe(BYTES);
    expect(r.err.length).toBe(BYTES + 1);
  });

  // Control: proves the harness sees the loss, so the test above is not vacuous where Bun drops it.
  test.if(process.platform === "linux")("without endStdio the same reader loses output", async () => {
    const r = await runSlowReader(script("unflushed.ts", false));
    expect(r.out.length).toBeLessThan(BYTES + 9);
  });

  test("the CLI entry waits for endStdio before process.exit", async () => {
    const src = await Bun.file(MAIN).text();
    expect(src).toMatch(/await run\(process\.argv\.slice\(2\)\);\s*await endStdio\(\);\s*process\.exit\(code\);/);
  });
});
