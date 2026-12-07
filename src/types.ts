// The parts of a published ranking.json (format ranking/0.1, written by
// my-ai-leaderboard build) that the aggregator reads. Everything else is kept
// in the snapshot but ignored here.

export interface Contender {
  id: string;
  name?: string;
  model: string;
  snapshot?: string;
  interface: string;
  provider?: string;
  settings?: Record<string, unknown>;
}

export type Artifact =
  | { type: 'svg' | 'image' | 'video'; path: string; sha256: string; alt?: string; poster?: string; url?: string }
  | { type: 'link'; url: string; platform: string; preview?: { path: string; sha256: string; url?: string }; alt?: string; title?: string; playable?: boolean };

export interface Run {
  test: string;
  contender: string;
  attempt: number;
  status: string;
  artifacts: Artifact[];
  evidence?: { level?: string };
}

export interface Judgment {
  type: 'pair';
  test: string;
  criterion: string;
  judge: string;
  a: string;
  b: string;
  winner: 'a' | 'b' | 'tie';
  blind: boolean;
}

export interface LeaderboardRow {
  rank: number;
  contender: string;
  attempt: number;
  status: string;
  score: number;
  lo: number;
  hi: number;
  win_rate: number | null;
  comparisons: number;
}

export interface RankingJson {
  spec: string;
  generator?: string;
  generated_at?: string;
  example_data?: boolean;
  title: string;
  author: { name?: string; x?: string; github?: string; bluesky?: string; url?: string };
  license?: { data?: string; artifacts?: string };
  disclosures?: { early_access?: string[]; sponsored?: boolean; affiliation?: string | null; notes?: string };
  trust_level?: string;
  contenders: Contender[];
  criteria: Array<{ id: string; label?: string; maps_to?: string }>;
  tests: Array<{ id: string; use?: string; title: string; category: string; prompt?: string; prompt_sha256?: string; attempts: number; selection: string }>;
  runs: Run[];
  judgments: Judgment[];
  results: Array<{ test: string; criterion: string; judgments_used: number; leaderboard: LeaderboardRow[] }>;
}

/** One registry entry after fetching. */
export interface Source {
  slug: string;
  /** Base URL of the published site (ends with "/"). */
  url: string;
  sha256: string;
  fetched_at: string;
  /** The ranking's preview picture (og.png), when it has one. */
  og?: string;
  ranking: RankingJson;
}
