// Fake credentials for redaction tests. Each is assembled from parts so a
// secret scanner does not flag the source file; none is a live value.

const j = (...parts: string[]): string => parts.join("");

export const FAKE = {
  anthropic: j("sk-ant-", "api03-", "Zx9Qw8Er7Ty6Ui5Op4As3Df2Gh1Jk0LmNbVcXz-AAAA"),
  openai: j("sk-", "proj-", "R4nd0mF4k3K3yV4lu3F0rT3st1ngOnly0042"),
  ghp: j("gh", "p_", "Fk3T0k3nAbCdEfGhIjKlMnOpQrStUvWx0123"),
  gho: j("gh", "o_", "0Auth0T0k3nAbCdEfGhIjKlMnOpQrStUvWx45"),
  ghs: j("gh", "s_", "S3rv3rT0k3nAbCdEfGhIjKlMnOpQrStUvWx67"),
  githubPat: j("github", "_pat_", "11ABCDEFG0123456789_F4k3P4tV4lu3F0rT3st1ngOnly0123456789abcdef"),
  akia: j("AKIA", "Q3EXAMPLEF4K3ID9"),
  asia: j("ASIA", "T3MPF4K3EXAMPLE7"),
  awsSecret: j("wJalrXUtnFEMI/K7MDENG/", "bPxRfiCYF4K3SECRETKEY"),
  slack: j("xox", "b-", "1234567890-0987654321-F4k3SlackT0k3nV4lu3"),
  bearer: j("eF4k3", "BearerT0k3n0123456789xyz"),
  basic: j("dXNlcjpw", "YXNzd29yZDEyMw=="),
  pemBody: j("b3BlbnNzaC1rZXktdjEAAAAABG5vbmUAAAAEbm9uZQAAAAAAAAABAAAAMwAAAAtzc2gtZW", "QyNTUxOQAAACDF4K3F4K3"),
  litellm: j("sk-", "litellm-", "F4k3L1t3llmK3yV4lu30123"),
  ghTokenEnv: j("F4k3Exp0rt", "edT0k3nV4lu3"),
  yamlKey: j("y4mlF4k3", "Ap1K3yV4lu3x"),
  dbPassword: j("Pg", "F4k3Passw0rd99"),
  jwt: j("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9", ".", "eyJzdWIiOiJmYWtlLXVzZXIiLCJpYXQiOjE3MDB9", ".", "F4k3S1gn4tur3V4lu3abcDEF012"),
  urlPassword: j("Us3rF4k3", "Pa55w0rd"),
} as const;

/** One block of session text carrying every fake credential shape. */
export const SECRET_BLOB = [
  `Anthropic key ${FAKE.anthropic} and OpenAI key ${FAKE.openai}`,
  `gh tokens ${FAKE.ghp} ${FAKE.gho} ${FAKE.ghs} ${FAKE.githubPat}`,
  `AWS ids ${FAKE.akia} ${FAKE.asia}`,
  `aws_secret_access_key = ${FAKE.awsSecret}`,
  `slack ${FAKE.slack}`,
  `curl -H "Authorization: Bearer ${FAKE.bearer}" https://api.example.com`,
  `Authorization: Basic ${FAKE.basic}`,
  "-----BEGIN OPENSSH PRIVATE KEY-----",
  FAKE.pemBody,
  "AAAAC3NzaC1lZDI1NTE5AAAAIF4K3",
  "-----END OPENSSH PRIVATE KEY-----",
  `LITELLM_API_KEY=${FAKE.litellm}`,
  `export GH_TOKEN="${FAKE.ghTokenEnv}"`,
  `api_key: ${FAKE.yamlKey}`,
  `DB_PASSWORD='${FAKE.dbPassword}'`,
  `jwt ${FAKE.jwt}`,
  `postgres://admin:${FAKE.urlPassword}@db.example.com:5432/app`,
].join("\n");

/** Ordinary prose and identifiers that must survive redaction untouched. */
export const SAFE_BLOB = [
  "const tokenizer = new Tokenizer(); passwordField: string; secretSanta = true;",
  "commit 4a8ba1c0e9f3b2d1c4a5e6f7a8b9c0d1e2f3a4b5 and run 123e4567-e89b-12d3-a456-426614174000",
  "token: TokenResponse; const token = getToken(); max_tokens: 4000; TOKEN=$GH_TOKEN",
  "the bearer of bad news; Authorization: required; sk-learn-model-selection",
  "https://example.com/docs#token and git@github.com:org/repo.git",
].join("\n");

export const ALL_FAKE_VALUES: readonly string[] = Object.values(FAKE);
