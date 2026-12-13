// The SQLite backend: STATE/loop-state.sqlite through the modules that
// implemented statedb before backends existed. Nothing here changes what
// they do; this only names them as one StateBackend.

import { readAliases, replaceAliases } from "./aliases.ts";
import type { StateBackend } from "./backend.ts";
import { readDoc, saveDoc } from "./docs.ts";
import { ensureImported, importAll } from "./import.ts";
import { closeState } from "./open.ts";
import { readReflectionIndex, updateReflectionIndex } from "./reflection-index.ts";
import { deleteRecordIds, nudgeFireTrimCandidates, streamWorlds, trimStream, usageCompactionCandidates } from "./retention.ts";
import { dropQuarantine, exportLegacy, listQuarantine, migrateLegacy, stateStatus } from "./status.ts";
import { appendRecord, countQuarantined, exportJsonl, readRecords, readRowsAfter, replaceStream } from "./streams.ts";

export const sqliteBackend: StateBackend = {
  appendRecord,
  readRecords,
  readRowsAfter,
  countQuarantined,
  exportJsonl,
  replaceStream,
  readDoc,
  saveDoc,
  readAliases,
  replaceAliases,
  readReflectionIndex,
  updateReflectionIndex,
  usageCompactionCandidates,
  nudgeFireTrimCandidates,
  deleteRecordIds,
  trimStream,
  streamWorlds,
  ensureImported,
  importAll,
  stateStatus,
  listQuarantine,
  dropQuarantine,
  exportLegacy,
  migrateLegacy,
  close: closeState,
};
