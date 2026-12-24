import type { ExtraType } from '../types.js';
import type {
  CricketProvider,
  NormalizedDelivery,
  NormalizedMatch,
  NormalizedMatchDetail,
} from './CricketProvider.js';

const DEFAULT_BASE_URL = 'https://cricket.sportmonks.com/api/v2.0';

export interface SportmonksTeam {
  id?: number;
  name?: string;
  code?: string;
}

export interface SportmonksScore {
  id?: number;
  name?: string;
  runs?: number;
  four?: boolean;
  six?: boolean;
  bye?: number;
  leg_bye?: number;
  noball?: number;
  noball_runs?: number;
  is_wicket?: boolean;
  ball?: boolean;
  out?: boolean;
}

export interface SportmonksBall {
  id: number | string;
  fixture_id?: number;
  team_id?: number;
  ball?: number | string;
  scoreboard?: string; // e.g. 'S1', 'S2'
  batsman_id?: number;
  bowler_id?: number;
  batsman?: { fullname?: string; firstname?: string; lastname?: string };
  batsmanout?: { fullname?: string };
  bowler?: { fullname?: string; firstname?: string; lastname?: string };
  score?: SportmonksScore;
}

export interface SportmonksFixture {
  id: number | string;
  type?: string;
  status?: string;
  live?: boolean;
  total_overs_played?: number;
  starting_at?: string;
  localteam_id?: number;
  visitorteam_id?: number;
  localteam?: SportmonksTeam;
  visitorteam?: SportmonksTeam;
  venue?: { name?: string; city?: string };
  runs?: Array<{ team_id?: number; inning?: number; score?: number; overs?: number }>;
  balls?: SportmonksBall[];
}

export function mapSportmonksStatus(
  status?: string,
  live?: boolean
): 'live' | 'completed' | 'upcoming' {
  const s = (status || '').toLowerCase();
  if (
    s.includes('finished') ||
    s.includes('aban') ||
    s.includes('cancl') ||
    s === 'ft' ||
    s.includes('result')
  ) {
    return 'completed';
  }
  if (
    live ||
    s.includes('innings') ||
    s.includes('live') ||
    s.includes('int.') ||
    s.includes('stump') ||
    s.includes('tea') ||
    s.includes('lunch')
  ) {
    return 'live';
  }
  return 'upcoming';
}

export function parseSportmonksOverBall(ballVal: number | string | undefined): {
  over: number;
  ballInOver: number;
} {
  if (ballVal === undefined || ballVal === null) return { over: 1, ballInOver: 1 };
  const str = String(ballVal);
  const [overPart, ballPart] = str.split('.');
  const rawOver = parseInt(overPart || '0', 10) || 0;
  const rawBall = parseInt(ballPart || '1', 10) || 1;
  return {
    over: rawOver + 1, // convert Sportmonks 0.1 -> Over 1, Ball 1
    ballInOver: Math.min(6, Math.max(1, rawBall)),
  };
}

function inferOversLimit(format?: string): number {
  const f = (format || '').toUpperCase();
  if (f.includes('ODI') || f.includes('LIST A')) return 50;
  if (f.includes('T10')) return 10;
  if (f.includes('100')) return 17;
  return 20;
}

function parseInningsNumber(scoreboard?: string): number {
  if (!scoreboard) return 1;
  const num = parseInt(scoreboard.replace(/[^0-9]/g, ''), 10);
  return Number.isFinite(num) && num >= 1 ? num : 1;
}

export function normalizeSportmonksFixture(fixture: SportmonksFixture): NormalizedMatch {
  const teamA = fixture.localteam?.name || 'Home Team';
  const teamB = fixture.visitorteam?.name || 'Away Team';
  const teamAShort = fixture.localteam?.code || teamA.slice(0, 3).toUpperCase();
  const teamBShort = fixture.visitorteam?.code || teamB.slice(0, 3).toUpperCase();
  const status = mapSportmonksStatus(fixture.status, fixture.live);

  const runsArr = fixture.runs || [];
  const latestRun = runsArr[runsArr.length - 1];
  const currentInnings = latestRun?.inning || (fixture.status?.includes('2nd') ? 2 : 1);

  const battingIsA =
    latestRun?.team_id !== undefined
      ? latestRun.team_id === fixture.localteam_id
      : currentInnings === 1;

  const venueParts = [fixture.venue?.name, fixture.venue?.city].filter(Boolean);

  return {
    externalId: String(fixture.id),
    title: `${teamA} vs ${teamB}`,
    teamA,
    teamB,
    teamAShort,
    teamBShort,
    format: fixture.type || 'T20',
    oversLimit: inferOversLimit(fixture.type),
    status,
    providerStatus: fixture.status || (fixture.live ? 'Live' : 'NS'),
    currentInnings,
    battingTeam: battingIsA ? teamA : teamB,
    bowlingTeam: battingIsA ? teamB : teamA,
    venue: venueParts.join(', ') || 'International Stadium',
  };
}

export function normalizeSportmonksBall(b: SportmonksBall): NormalizedDelivery {
  const { over, ballInOver } = parseSportmonksOverBall(b.ball);
  const sc = b.score || {};
  const scoreName = (sc.name || '').toLowerCase();

  let extraType: ExtraType = null;
  let extras = 0;
  let isLegal = sc.ball !== false;

  if (scoreName.includes('wide') || (sc.noball === 0 && !isLegal && !scoreName.includes('no ball'))) {
    extraType = 'wide';
    extras = Math.max(1, Number(sc.runs || 1));
    isLegal = false;
  } else if (sc.noball || scoreName.includes('no ball')) {
    extraType = 'noball';
    extras = Math.max(1, Number(sc.noball_runs || 1));
    isLegal = false;
  } else if (sc.leg_bye || scoreName.includes('leg bye')) {
    extraType = 'legbye';
    extras = Math.max(1, Number(sc.leg_bye || sc.runs || 1));
  } else if (sc.bye || scoreName.includes('bye')) {
    extraType = 'bye';
    extras = Math.max(1, Number(sc.bye || sc.runs || 1));
  }

  const totalScoreRuns = Number(sc.runs || 0);
  const runsOffBat =
    extraType === 'wide' || extraType === 'bye' || extraType === 'legbye'
      ? 0
      : Math.max(0, totalScoreRuns - (extraType === 'noball' ? extras : 0));

  const isWicket = Boolean(sc.is_wicket || sc.out || scoreName.includes('wicket'));
  const batsman = b.batsman?.fullname || 'Batter';
  const bowler = b.bowler?.fullname || 'Bowler';

  return {
    externalEventId: String(b.id),
    innings: parseInningsNumber(b.scoreboard),
    over,
    ballInOver,
    isLegal,
    batsman,
    nonStriker: 'Partner',
    bowler,
    runsOffBat,
    extras,
    extraType,
    isWicket,
    wicketType: isWicket ? (sc.name || 'out') : null,
    dismissedPlayer: isWicket ? (b.batsmanout?.fullname || batsman) : null,
  };
}

export class SportmonksProvider implements CricketProvider {
  readonly name = 'sportmonks' as const;
  private readonly baseUrl: string;

  constructor(baseUrl = DEFAULT_BASE_URL) {
    this.baseUrl = baseUrl;
  }

  private getToken(): string | undefined {
    return process.env.SPORTMONKS_API_TOKEN?.trim() || undefined;
  }

  isConfigured(): boolean {
    return Boolean(this.getToken());
  }

  private async requestJson<T>(path: string): Promise<T> {
    const token = this.getToken();
    if (!token) {
      throw new Error('SPORTMONKS_API_TOKEN is not configured');
    }

    const separator = path.includes('?') ? '&' : '?';
    const url = `${this.baseUrl}${path}${separator}api_token=${encodeURIComponent(token)}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) {
        throw new Error(`Sportmonks HTTP ${res.status}`);
      }
      return (await res.json()) as T;
    } finally {
      clearTimeout(timer);
    }
  }

  async fetchMatches(): Promise<NormalizedMatch[]> {
    const [liveRes, fixturesRes] = await Promise.all([
      this.requestJson<{ data?: SportmonksFixture[] }>(
        '/livescores?include=localteam,visitorteam,venue,runs'
      ),
      this.requestJson<{ data?: SportmonksFixture[] }>(
        '/fixtures?include=localteam,visitorteam,venue,runs&sort=-starting_at&per_page=12'
      ),
    ]);

    const seen = new Map<string, NormalizedMatch>();
    for (const f of [...(liveRes.data || []), ...(fixturesRes.data || [])]) {
      const normalized = normalizeSportmonksFixture(f);
      seen.set(normalized.externalId, normalized);
    }
    return Array.from(seen.values());
  }

  async fetchMatchDetails(externalId: string): Promise<NormalizedMatchDetail | null> {
    const res = await this.requestJson<{ data?: SportmonksFixture }>(
      `/fixtures/${encodeURIComponent(externalId)}?include=localteam,visitorteam,venue,runs,balls.batsman,balls.bowler,balls.score,balls.batsmanout`
    );
    if (!res.data) return null;

    const match = normalizeSportmonksFixture(res.data);
    const deliveries = (res.data.balls || []).map(normalizeSportmonksBall);
    deliveries.sort((a, b) => {
      if (a.innings !== b.innings) return a.innings - b.innings;
      if (a.over !== b.over) return a.over - b.over;
      if (a.ballInOver !== b.ballInOver) return a.ballInOver - b.ballInOver;
      return Number(a.externalEventId) - Number(b.externalEventId);
    });

    return { match, deliveries };
  }
}
