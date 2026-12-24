import type { ExtraType, InningsScore } from '../types.js';
import type {
  CricketProvider,
  NormalizedDelivery,
  NormalizedMatch,
  NormalizedMatchDetail,
  ProviderCommentaryItem,
} from './CricketProvider.js';

const DEFAULT_BASE_URL = 'https://api.api.sh/cricbuzz/v1';

export interface ApiShTeamRaw {
  id?: number;
  teamId?: number;
  name?: string;
  teamName?: string;
  short_name?: string;
  teamSName?: string;
  innings?: Array<{ innings_id?: number; runs?: number; wickets?: number; overs?: number }>;
}

export interface ApiShMatchRaw {
  match_id?: number | string;
  matchId?: number | string;
  id?: number | string;
  description?: string;
  matchDesc?: string;
  series_name?: string;
  seriesName?: string;
  format?: string;
  matchFormat?: string;
  status?: string;
  state?: string;
  team1?: ApiShTeamRaw;
  team2?: ApiShTeamRaw;
  venue?: { ground?: string; city?: string };
  venueInfo?: { ground?: string; city?: string };
  current_batting_team_id?: number;
}

export interface ApiShCommentaryRaw {
  id?: string | number;
  commId?: string | number;
  type?: string;
  timestamp?: number | string;
  time?: string;
  text?: string;
  commText?: string;
  innings_id?: number | null;
  inningsId?: number | null;
  over?: number | string | null;
  overNumber?: number | string | null;
  events?: string[];
  event?: string;
  batter?: string | { id?: number; name?: string } | null;
  batsman?: string | { id?: number; name?: string } | null;
  bowler?: string | { id?: number; name?: string } | null;
  runs?: number;
  extras?: number;
  extraType?: string;
  isWicket?: boolean;
  wicketType?: string;
  dismissedPlayer?: string;
}

export function mapApiShStatus(state?: string, status?: string): 'live' | 'completed' | 'upcoming' {
  const combined = `${state || ''} ${status || ''}`.toLowerCase();
  if (
    combined.includes('complete') ||
    combined.includes('won') ||
    combined.includes('drawn') ||
    combined.includes('tied') ||
    combined.includes('abandon') ||
    combined.includes('no result')
  ) {
    return 'completed';
  }
  if (
    combined.includes('in progress') ||
    combined.includes('live') ||
    combined.includes('toss') ||
    combined.includes('innings') ||
    combined.includes('stumps') ||
    combined.includes('tea') ||
    combined.includes('lunch') ||
    combined.includes('rain')
  ) {
    return 'live';
  }
  return 'upcoming';
}

export function parseApiShOverBall(overVal: number | string | undefined | null): {
  over: number;
  ballInOver: number;
} | null {
  if (overVal === undefined || overVal === null) return null;
  const str = String(overVal).trim();
  if (!str.includes('.')) return null;
  const [overPart, ballPart] = str.split('.');
  const rawOver = parseInt(overPart, 10);
  const rawBall = parseInt(ballPart, 10);
  if (!Number.isFinite(rawOver) || !Number.isFinite(rawBall) || rawOver < 0 || rawBall < 1) {
    return null;
  }
  return {
    over: rawOver + 1,
    ballInOver: Math.min(6, Math.max(1, rawBall)),
  };
}

function inferOversLimit(format?: string): number {
  const f = (format || '').toUpperCase();
  if (f.includes('ODI') || f.includes('LIST A')) return 50;
  if (f.includes('T10')) return 10;
  if (f.includes('TEST')) return 90;
  return 20;
}

export function normalizeApiShMatch(raw: ApiShMatchRaw): NormalizedMatch {
  const externalId = String(raw.match_id ?? raw.matchId ?? raw.id ?? '');
  const teamA = raw.team1?.name || raw.team1?.teamName || 'Team A';
  const teamB = raw.team2?.name || raw.team2?.teamName || 'Team B';
  const teamAShort = raw.team1?.short_name || raw.team1?.teamSName || teamA.slice(0, 3).toUpperCase();
  const teamBShort = raw.team2?.short_name || raw.team2?.teamSName || teamB.slice(0, 3).toUpperCase();
  const desc = raw.description || raw.matchDesc;
  const format = raw.format || raw.matchFormat || 'T20';
  const status = mapApiShStatus(raw.state, raw.status);

  const team1Id = raw.team1?.id ?? raw.team1?.teamId;
  const team2Id = raw.team2?.id ?? raw.team2?.teamId;
  const hasTeam2Innings = Boolean(raw.team2?.innings && raw.team2.innings.length > 0);
  const currentInnings = hasTeam2Innings ? 2 : 1;

  let battingIsA = currentInnings === 1;
  if (raw.current_batting_team_id && team2Id && raw.current_batting_team_id === team2Id) {
    battingIsA = false;
  } else if (raw.current_batting_team_id && team1Id && raw.current_batting_team_id === team1Id) {
    battingIsA = true;
  }

  const venueObj = raw.venue || raw.venueInfo;
  const venueParts = [venueObj?.ground, venueObj?.city].filter(Boolean);

  const inningsScores: InningsScore[] = [];
  const parseOversToBalls = (ov: number | string | undefined): number => {
    if (ov === undefined || ov === null) return 0;
    const [oStr, bStr] = String(ov).split('.');
    return (parseInt(oStr || '0', 10) || 0) * 6 + (parseInt(bStr || '0', 10) || 0);
  };
  for (const inn of raw.team1?.innings || []) {
    const runs = Number(inn.runs || 0);
    const legalBalls = parseOversToBalls(inn.overs);
    inningsScores.push({
      innings: Number(inn.innings_id || 1),
      battingTeam: teamA,
      bowlingTeam: teamB,
      runs,
      wickets: Number(inn.wickets || 0),
      legalBalls,
      overs: String(inn.overs ?? '0.0'),
      runRate: legalBalls > 0 ? Number(((runs * 6) / legalBalls).toFixed(2)) : 0,
    });
  }
  for (const inn of raw.team2?.innings || []) {
    const runs = Number(inn.runs || 0);
    const legalBalls = parseOversToBalls(inn.overs);
    inningsScores.push({
      innings: Number(inn.innings_id || 2),
      battingTeam: teamB,
      bowlingTeam: teamA,
      runs,
      wickets: Number(inn.wickets || 0),
      legalBalls,
      overs: String(inn.overs ?? '0.0'),
      runRate: legalBalls > 0 ? Number(((runs * 6) / legalBalls).toFixed(2)) : 0,
    });
  }
  inningsScores.sort((a, b) => a.innings - b.innings);

  return {
    externalId,
    title: `${teamA} vs ${teamB}${desc ? ` — ${desc}` : ''}`,
    teamA,
    teamB,
    teamAShort,
    teamBShort,
    format,
    oversLimit: inferOversLimit(format),
    status,
    providerStatus: raw.status || raw.state || 'Scheduled',
    currentInnings,
    battingTeam: battingIsA ? teamA : teamB,
    bowlingTeam: battingIsA ? teamB : teamA,
    venue: venueParts.join(', ') || 'Cricket Ground',
    inningsScores: inningsScores.length > 0 ? inningsScores : undefined,
  };
}

function parseRunsAndExtrasFromText(
  text: string,
  events: string[]
): { runsOffBat: number; extras: number; extraType: ExtraType; isLegal: boolean; isWicket: boolean } {
  const eventsLower = events.map((e) => e.toLowerCase());
  // Cricbuzz format: "Bowler to Batter, <outcome>, <commentary prose>"
  // Parse only the outcome clause so prose like "wide yorker" isn't misread as a wide ball.
  const afterTo = text.includes(',') ? text.slice(text.indexOf(',') + 1) : text;
  const outcomeClause = afterTo.split(',')[0].split(' - ')[0].toLowerCase().trim();

  const isWicket = eventsLower.includes('wicket') || /\bout\b/.test(outcomeClause);

  let extraType: ExtraType = null;
  let isLegal = true;
  let extras = 0;

  if (eventsLower.includes('wide') || /\bwide(s)?\b/.test(outcomeClause)) {
    extraType = 'wide';
    isLegal = false;
    const m = outcomeClause.match(/\b(\d+)\s+wides?\b/);
    extras = m ? parseInt(m[1], 10) : 1;
  } else if (
    eventsLower.includes('no-ball') ||
    eventsLower.includes('noball') ||
    /\bno[\s-]?ball\b/.test(outcomeClause)
  ) {
    extraType = 'noball';
    isLegal = false;
    extras = 1;
  } else if (eventsLower.includes('leg-bye') || /\bleg[\s-]?bye(s)?\b/.test(outcomeClause)) {
    extraType = 'legbye';
    const m = outcomeClause.match(/\b(\d+)\s+leg[\s-]?byes?\b/);
    extras = m ? parseInt(m[1], 10) : 1;
  } else if (eventsLower.includes('bye') || /\bbye(s)?\b/.test(outcomeClause)) {
    extraType = 'bye';
    const m = outcomeClause.match(/\b(\d+)\s+byes?\b/);
    extras = m ? parseInt(m[1], 10) : 1;
  }

  let runsOffBat = 0;
  if (eventsLower.includes('six') || /\bsix\b/.test(outcomeClause)) {
    runsOffBat = 6;
  } else if (eventsLower.includes('four') || /\bfour\b/.test(outcomeClause)) {
    runsOffBat = 4;
  } else if (extraType !== 'wide' && extraType !== 'bye' && extraType !== 'legbye') {
    const m = outcomeClause.match(/\b([1-6])\s+runs?\b/);
    if (m) {
      runsOffBat = parseInt(m[1], 10);
    }
  }

  return { runsOffBat, extras, extraType, isLegal, isWicket };
}

/**
 * Normalizes an API.SH commentary/delivery item ONLY when structured delivery data is present.
 * Commentary-only items (missing over.ball, batter, or bowler) return null so we never
 * fabricate deliveries or assign artificial ball sequence numbers.
 */
export function normalizeApiShDelivery(item: ApiShCommentaryRaw): NormalizedDelivery | null {
  const parsedOver = parseApiShOverBall(item.over ?? item.overNumber);
  const rawBatter = item.batter ?? item.batsman;
  const batsman = typeof rawBatter === 'string' ? rawBatter : rawBatter?.name;
  const bowler = typeof item.bowler === 'string' ? item.bowler : item.bowler?.name;

  if (!parsedOver || !batsman || !bowler) {
    return null;
  }

  const innings =
    (item.innings_id && item.innings_id >= 1 ? item.innings_id : null) ??
    (item.inningsId && item.inningsId >= 1 ? item.inningsId : null) ??
    1;

  const text = item.text || item.commText || '';
  const events = item.events || (item.event ? [item.event] : []);
  const parsed = parseRunsAndExtrasFromText(text, events);

  const extId = String(
    item.commId ??
      item.id ??
      `${innings}-${parsedOver.over}.${parsedOver.ballInOver}-${parsed.extraType || 'legal'}`
  );

  const isWicket = Boolean(item.isWicket ?? parsed.isWicket);
  const runsOffBat = typeof item.runs === 'number' ? item.runs : parsed.runsOffBat;
  const extras = typeof item.extras === 'number' ? item.extras : parsed.extras;

  return {
    externalEventId: extId,
    innings,
    over: parsedOver.over,
    ballInOver: parsedOver.ballInOver,
    isLegal: parsed.isLegal,
    batsman,
    nonStriker: '',
    bowler,
    runsOffBat,
    extras,
    extraType: parsed.extraType,
    isWicket,
    wicketType: isWicket ? item.wicketType || 'out' : null,
    dismissedPlayer: isWicket ? item.dismissedPlayer || batsman : null,
    commentary: text || undefined,
  };
}

export class ApiShCricbuzzProvider implements CricketProvider {
  readonly name = 'apish' as const;
  private requestCount = 0;

  private getApiKey(): string | undefined {
    return process.env.CRICKET_API_KEY?.trim() || undefined;
  }

  private getBaseUrl(): string {
    return (process.env.CRICKET_API_BASE_URL?.trim() || DEFAULT_BASE_URL).replace(/\/+$/, '');
  }

  isConfigured(): boolean {
    return Boolean(this.getApiKey());
  }

  getRequestCount(): number {
    return this.requestCount;
  }

  private async requestJson<T>(path: string): Promise<T> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new Error('CRICKET_API_KEY is not configured');
    }

    const url = `${this.getBaseUrl()}${path}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    this.requestCount += 1;

    try {
      const res = await fetch(url, {
        headers: {
          'x-api-key': apiKey,
          Accept: 'application/json',
        },
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`API.SH HTTP ${res.status}`);
      }
      return (await res.json()) as T;
    } finally {
      clearTimeout(timer);
    }
  }

  async fetchMatches(): Promise<NormalizedMatch[]> {
    const data = await this.requestJson<{ matches?: ApiShMatchRaw[] }>('/matches');
    const seen = new Map<string, NormalizedMatch>();
    for (const rm of data.matches || []) {
      const normalized = normalizeApiShMatch(rm);
      if (normalized.externalId) {
        seen.set(normalized.externalId, normalized);
      }
    }
    return Array.from(seen.values());
  }

  async fetchMatchDetails(
    externalId: string,
    options?: { backfill?: boolean }
  ): Promise<NormalizedMatchDetail | null> {
    const [scorecardRes, commRes] = await Promise.all([
      this.requestJson<{
        header?: ApiShMatchRaw;
        status?: string;
        innings?: Array<{
          innings_id?: number;
          batting_team?: { name?: string };
          bowling_team?: { name?: string };
          score?: number;
          wickets?: number;
          overs?: number | string;
          run_rate?: number;
          balls?: number;
          batting?: Array<{
            name?: string;
            runs?: number;
            balls?: number;
            fours?: number;
            sixes?: number;
            strike_rate?: number;
            dismissal?: string | null;
            did_not_bat?: boolean;
          }>;
          bowling?: Array<{
            name?: string;
            overs?: number | string;
            balls?: number;
            runs?: number;
            wickets?: number;
            economy?: number;
          }>;
        }>;
      }>(`/scorecard?match_id=${encodeURIComponent(externalId)}`).catch(() => null),
      this.requestJson<{
        header?: ApiShMatchRaw;
        items?: ApiShCommentaryRaw[];
        next_cursor?: string | null;
      }>(`/commentary?match_id=${encodeURIComponent(externalId)}`).catch(() => null),
    ]);

    if (!scorecardRes && !commRes) {
      return null;
    }

    const header = scorecardRes?.header || commRes?.header || {};
    const match = normalizeApiShMatch({ ...header, match_id: externalId });

    // Extract authoritative innings scores from scorecard.innings
    const innList = scorecardRes?.innings || [];
    if (innList.length > 0) {
      match.inningsScores = innList.map((inn, idx) => {
        const innNum = Number(inn.innings_id || idx + 1);
        const runs = Number(inn.score || 0);
        const legalBalls = Number(inn.balls || 0);
        return {
          innings: innNum,
          battingTeam: inn.batting_team?.name || (innNum === 1 ? match.teamA : match.teamB),
          bowlingTeam: inn.bowling_team?.name || (innNum === 1 ? match.teamB : match.teamA),
          runs,
          wickets: Number(inn.wickets || 0),
          legalBalls,
          overs: String(inn.overs ?? '0.0'),
          runRate: Number(inn.run_rate || 0),
        };
      });
      match.currentInnings = match.inningsScores[match.inningsScores.length - 1].innings;
    }
    const currentInnData =
      innList.find((i) => i.innings_id === match.currentInnings) || innList[innList.length - 1];

    const scBatters = (currentInnData?.batting || [])
      .filter((b) => b.name && !b.did_not_bat)
      .map((b) => {
        const dismissal = b.dismissal || '';
        const isOut = Boolean(dismissal && dismissal.toLowerCase() !== 'batting' && dismissal.toLowerCase() !== 'not out');
        return {
          name: b.name!,
          runs: Number(b.runs || 0),
          balls: Number(b.balls || 0),
          fours: Number(b.fours || 0),
          sixes: Number(b.sixes || 0),
          strikeRate: Number(b.strike_rate || 0),
          isOut,
          dismissal: isOut ? dismissal : undefined,
        };
      });

    const scBowlers = (currentInnData?.bowling || [])
      .filter((bw) => bw.name)
      .map((bw) => ({
        name: bw.name!,
        overs: String(bw.overs ?? '0.0'),
        legalBalls: Number(bw.balls || 0),
        runsConceded: Number(bw.runs || 0),
        wickets: Number(bw.wickets || 0),
        economy: Number(bw.economy || 0),
      }));

    const rawComm: ApiShCommentaryRaw[] = [...(commRes?.items || [])];

    // If backfilling a live match, follow next_cursor (up to 6 pages) to fetch earlier overs
    if (options?.backfill && commRes?.next_cursor) {
      let cursor: string | null | undefined = commRes.next_cursor;
      let pages = 1;
      while (cursor && pages < 6) {
        pages++;
        const page: { items?: ApiShCommentaryRaw[]; next_cursor?: string | null } | null =
          await this.requestJson<{
            items?: ApiShCommentaryRaw[];
            next_cursor?: string | null;
          }>(
            `/commentary?match_id=${encodeURIComponent(externalId)}&cursor=${encodeURIComponent(cursor)}`
          ).catch(() => null);
        if (!page?.items || page.items.length === 0) break;
        rawComm.push(...page.items);
        cursor = page.next_cursor;
      }
    }

    const deliveries: NormalizedDelivery[] = [];
    const providerCommentary: ProviderCommentaryItem[] = [];

    for (const item of rawComm) {
      const text = (item.text || item.commText || '').trim();
      if (text) {
        providerCommentary.push({
          externalId: String(item.commId ?? item.id ?? item.timestamp ?? providerCommentary.length),
          innings: item.innings_id ?? item.inningsId ?? undefined,
          overText:
            item.over !== undefined && item.over !== null
              ? String(item.over)
              : item.overNumber !== undefined && item.overNumber !== null
                ? String(item.overNumber)
                : undefined,
          text,
          timestamp: item.timestamp ? String(item.timestamp) : undefined,
        });
      }

      const delivery = normalizeApiShDelivery(item);
      if (delivery) {
        deliveries.push(delivery);
      }
    }

    deliveries.sort((a, b) => {
      if (a.innings !== b.innings) return a.innings - b.innings;
      if (a.over !== b.over) return a.over - b.over;
      if (a.ballInOver !== b.ballInOver) return a.ballInOver - b.ballInOver;
      return a.externalEventId.localeCompare(b.externalEventId);
    });

    return {
      match,
      deliveries,
      providerCommentary,
      scorecard:
        scBatters.length > 0 || scBowlers.length > 0
          ? {
              innings: currentInnData?.innings_id || match.currentInnings,
              batters: scBatters,
              bowlers: scBowlers,
            }
          : undefined,
    };
  }
}
