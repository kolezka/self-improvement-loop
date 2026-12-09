// The curriculum half of the loop: cluster, plan, route, draft, gate, stage.
//
// Submodules: git.ts (subprocess shape), artifacts.ts (paths and writers),
// lint.ts (the deterministic gate), router.ts (the type decision), prompts.ts
// (drafter and judge), plan.ts (watermarks), run.ts (one tick).

export * as git from "./git.ts";
export * as artifacts from "./artifacts.ts";
export * as prompts from "./prompts.ts";
export * as context from "./context.ts";
export { splitChildBodies, splitRulesText } from "./escalation.ts";
export { isRegularSkillFile, preservedSkillFiles, skillSplitChildProblem, skillSplitParentProblem } from "./skill-split.ts";

export {
  artifactGist,
  type ClusterSummary,
  clusterSummary,
  digestPath,
  type KnowledgeRow,
  loadSummary,
  MAX_KNOWLEDGE_ROWS,
  MAX_SUMMARY_CHARS,
  renderKnowledge,
  saveSummary,
  SUMMARY_MIN_LESSONS,
  worldKnowledge,
} from "./context.ts";

export { artifactRel, allowedPaths, artifactPrefixes, ensureRulesFile, foreignRuleTags, HOOK_KEYS, isPlaceholderBody, placeholderBody, readArtifact, removeArtifact, ruleBulletInText, rulesDiffOwnedBy, rulesProblem, stripRuleTag, writeArtifact } from "./artifacts.ts";
export { distinctSkillDrafts, distinctiveTerms, lint, lintDescriptionCap, lintGrounding, lintHook, type LintOptions, lintRule, lintSkill, MAX_DESCRIPTION, MAX_RULE_CHARS, MIN_BODY_CHARS, MIN_SHARED_TERMS, ruleBudget, SECRET_RE } from "./lint.ts";
export {
  emptyAnswer,
  GATE_TIMEOUT_MS,
  hookVerdict,
  type HookVerdict,
  MIN_QUOTE_CHARS,
  MIN_QUOTE_TERMS,
  MIN_QUOTE_WORDS,
  route,
  RouteAnswer,
  type RouteOptions,
  type RouteResult,
  splitTrigger,
  substantiveQuote,
} from "./router.ts";
export {
  type DraftOptions,
  draftMessages,
  EARLIER_EVIDENCE_CHARS,
  EARLIER_EVIDENCE_HEADER,
  earlierEvidence,
  JUDGE_RULES,
  judgeMessages,
  judgeQuestions,
  KNOWLEDGE_HEADER,
  parseDraft,
  type ParseDraftOptions,
  parseSummary,
  parseVerdict,
  RECENT_LESSONS,
  summaryMessages,
  SUMMARY_HEADER,
  verdictFromNouls,
} from "./prompts.ts";
export {
  type Cluster,
  cluster,
  draftingTexts,
  lessonTexts,
  loadLedger,
  loadPayloadCorpus,
  MAX_SAMPLED_PAYLOADS,
  plan,
  type PlanOptions,
  reflectionHeads,
  reflectionHeadsStrict,
  reflections,
  reflectionsStrict,
  scorecardByPattern,
  liveScorecards,
  scorecards,
  sourcesText,
  watermark,
  withoutSections,
  workedSections,
} from "./plan.ts";
export {
  type AliasSemanticOptions,
  type AliasSemanticReport,
  assessAliasSuggestions,
  type AssessedAliasSuggestion,
  type EvidenceExcerpt,
  type EvidenceIds,
  type GatedVerdict,
  isModelChoice,
  type ModelChoice,
  PAIR_CRITERIA,
  pairQuestion,
  type PatternEvidence,
  QUESTION_ID,
  type SemanticAssessment,
  type SemanticVerdict,
  verdictFor,
} from "./alias-semantic.ts";
export { branchName } from "./git.ts";
export { draftCaps, patternCaps, run, type RunOptions, sameArtifact, UPGRADE_TYPES } from "./run.ts";
export { type GateCorpusResult, type GateRunner, type NudgeAdapter, setNudgeAdapter } from "./deps.ts";
export {
  type GateCheck,
  type LiveCheck,
  previewArtifact,
  type PreviewResult,
  readLiveBody,
  type TypeCheck,
  verifyArtifact,
  type VerifyOffline,
  type VerifyOptions,
  type VerifyResult,
} from "./verify.ts";
// Re-exported so curriculum callers name one source of the curator's evidence set.
export { evidenceDirs, type ExtraDir } from "@sil/store";
