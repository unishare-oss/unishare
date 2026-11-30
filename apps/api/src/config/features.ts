/**
 * Every feature that can be switched off, in one place.
 *
 * Each flag is read from its own environment variable and falls back to `default`, so an unset
 * variable keeps today's behaviour. `public` flags are sent to the browser by `GET /api/config`,
 * so the web hides what is off instead of letting a student hit an error.
 *
 * Adding a flag: add it here, check it with `FeaturesService.isEnabled` or `@RequireFeature`, and
 * document its variable in `.env.example` (a spec fails until you do).
 */
export const FEATURES = {
  decks: {
    env: 'FEATURE_DECKS',
    default: true,
    public: true,
    description: 'Slide decks generated from a prompt (Presenton).',
  },
  deckWebSearch: {
    env: 'FEATURE_DECK_WEB_SEARCH',
    default: true,
    public: true,
    description: 'The "Search the web" option on a new deck. Off: decks never search.',
  },
  aiChat: {
    env: 'FEATURE_AI_CHAT',
    default: true,
    public: true,
    description: "A post's AI chat, its suggested questions and its practice quiz.",
  },
  linkPreviews: {
    env: 'FEATURE_LINK_PREVIEWS',
    default: true,
    public: true,
    description: 'Preview cards for links in posts and chat, fetched by the server.',
  },
  examReminders: {
    env: 'FEATURE_EXAM_REMINDERS',
    default: true,
    public: false,
    description: 'Exam reminder notifications, two weeks and two days before.',
  },
  assistantWebSearch: {
    env: 'FEATURE_ASSISTANT_WEB_SEARCH',
    // Off unless a deployment opts in: each search is billed ($14 per 1,000 after Google's free tier).
    default: false,
    public: false,
    description: 'Lets Noto, the Assistant, search the web with Google Search.',
  },
  mcp: {
    // Kept on its original variable so existing deployments do not change.
    env: 'MCP_ENABLED',
    default: false,
    public: true,
    description: 'The MCP endpoint and its OAuth sign-in, for AI assistants.',
  },
} as const satisfies Record<string, FeatureDefinition>

export interface FeatureDefinition {
  env: string
  default: boolean
  public: boolean
  description: string
}

export type Feature = keyof typeof FEATURES
export type FeatureStates = Record<Feature, boolean>

export const FEATURE_NAMES = Object.keys(FEATURES) as Feature[]

const TRUE = new Set(['true', '1', 'yes', 'on'])
const FALSE = new Set(['false', '0', 'no', 'off'])

/**
 * A flag's value from an environment, or its default when unset or blank. Throws on anything
 * that is not clearly on or off, so `FEATURE_DECKS=flase` stops the API instead of guessing.
 */
export function readFeature(env: Record<string, string | undefined>, feature: Feature): boolean {
  const { env: key, default: fallback } = FEATURES[feature]
  const raw = env[key]?.trim().toLowerCase()
  if (!raw) return fallback
  if (TRUE.has(raw)) return true
  if (FALSE.has(raw)) return false
  // The value is left out of the message, as for every other variable.
  throw new Error(`${key} must be true or false (also 1/0, yes/no, on/off)`)
}
