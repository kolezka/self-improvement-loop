// A separate process for migrate-backend tests. Paths and the DSN come from
// the environment the test builds from its tmp dirs.
//   append <marker>   append one critic record through the public API; prints "ok" or the error
//   migrate-kill <n>  run the forward migration and SIGKILL itself after copy batch <n>

import { appendRecord } from "../../src/index.ts";
import { migrateBackend } from "../../src/migrate-backend.ts";

const [mode, arg] = process.argv.slice(2);

if (mode === "append") {
  try {
    appendRecord("critic", { marker: arg });
    console.log("ok");
  } catch (error) {
    console.log(`error: ${(error as Error).message}`);
    process.exit(3);
  }
} else if (mode === "migrate-kill") {
  let batches = 0;
  await migrateBackend({
    to: "postgres",
    faultForTest: (step) => {
      if (step === "copy-batch" && ++batches === Number(arg)) process.kill(process.pid, "SIGKILL");
    },
  });
  console.log("not killed");
} else {
  console.error(`unknown mode ${String(mode)}`);
  process.exit(2);
}
