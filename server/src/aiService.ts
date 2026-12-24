import { computeMatchState, getBallsForCycle, getMatchCycle } from './matchEngine.js';
import type { BallEvent, InningsSummary } from './types.js';

const PROFANITY_PATTERNS = [
  /\b(fuck\w*|shit\w*|bitch\w*|asshole\w*|bastard\w*|dick\w*|cunt\w*|whore\w*|slut\w*|retard\w*|faggot\w*|nigger\w*|chutiya\w*|madarchod\w*|bhenchod\w*|bsdk|idiot\w*|moron\w*)\b/i,
  /\b(kill\s+yourself|kys|die\s+in|i\s+will\s+kill|bomb\s+threat)\b/i,
];

async function callLLM(systemPrompt: string, userPrompt: string, timeoutMs = 4000): Promise<string | null> {
  const geminiKey = process.env.GEMINI_API_KEY;
  const groqKey = process.env.GROQ_API_KEY;
  const openRouterKey = process.env.OPENROUTER_API_KEY;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    if (geminiKey) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 220 },
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) return text;
      }
    }

    if (groqKey || openRouterKey) {
      const isGroq = Boolean(groqKey);
      const endpoint = isGroq
        ? 'https://api.groq.com/openai/v1/chat/completions'
        : 'https://openrouter.ai/api/v1/chat/completions';
      const apiKey = groqKey || openRouterKey!;
      const model = isGroq ? 'llama-3.1-8b-instant' : 'google/gemini-2.0-flash-001';

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature: 0.2,
          max_tokens: 220,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = data.choices?.[0]?.message?.content?.trim();
        if (text) return text;
      }
    }
  } catch {
    // Fall back to deterministic grounded output
  } finally {
    clearTimeout(timer);
  }

  return null;
}

export function fallbackBallCommentary(ball: BallEvent): string {
  const prefix = `${ball.over - 1}.${ball.ballInOver} ${ball.bowler} to ${ball.batsman}`;
  if (ball.isWicket) {
    return `${prefix}, OUT! ${ball.dismissedPlayer || ball.batsman} is ${ball.wicketType || 'dismissed'}!`;
  }
  if (ball.extraType === 'wide') {
    return `${prefix}, wide ball — ${ball.extras} extra run${ball.extras > 1 ? 's' : ''} added.`;
  }
  if (ball.extraType === 'noball') {
    return `${prefix}, NO BALL! ${ball.totalRuns} run${ball.totalRuns !== 1 ? 's' : ''} from the delivery.`;
  }
  if (ball.runsOffBat === 6) {
    return `${prefix}, SIX! ${ball.batsman} launches it cleanly over the ropes!`;
  }
  if (ball.runsOffBat === 4) {
    return `${prefix}, FOUR! ${ball.batsman} finds the gap for a crisp boundary.`;
  }
  if (ball.totalRuns === 0) {
    return `${prefix}, dot ball — tight line from ${ball.bowler}.`;
  }
  return `${prefix}, ${ball.totalRuns} run${ball.totalRuns > 1 ? 's' : ''} taken.`;
}

export async function generateBallCommentary(ball: BallEvent): Promise<string> {
  const ballFacts = {
    over: `${ball.over - 1}.${ball.ballInOver}`,
    bowler: ball.bowler,
    batsman: ball.batsman,
    runsOffBat: ball.runsOffBat,
    extras: ball.extras,
    extraType: ball.extraType,
    isWicket: ball.isWicket,
    wicketType: ball.wicketType,
    dismissedPlayer: ball.dismissedPlayer,
  };

  const llmResult = await callLLM(
    'You are a live cricket commentator. Write exactly ONE vivid, concise sentence of commentary using ONLY the provided ball JSON. Do not invent any score, milestone, or external fact.',
    JSON.stringify(ballFacts),
    2500
  );

  return llmResult || fallbackBallCommentary(ball);
}

export async function moderateChatMessage(
  text: string
): Promise<{ allowed: boolean; reason?: string }> {
  const trimmed = text.trim();
  if (!trimmed) {
    return { allowed: false, reason: 'Message cannot be empty.' };
  }

  for (const pattern of PROFANITY_PATTERNS) {
    if (pattern.test(trimmed)) {
      return {
        allowed: false,
        reason: 'Message blocked by moderation: abusive or hateful language is not allowed.',
      };
    }
  }

  // Optional LLM moderation check if API key is configured
  if (process.env.GEMINI_API_KEY || process.env.GROQ_API_KEY || process.env.OPENROUTER_API_KEY) {
    const verdict = await callLLM(
      'You are a chat moderator for a sports fan chat. Reply ONLY with "ALLOW" or "BLOCK: <short reason>" if the message contains hate speech, slurs, harassment, threats, or explicit abuse. Friendly sports banter is ALLOWED.',
      trimmed,
      1800
    );
    if (verdict && verdict.toUpperCase().startsWith('BLOCK')) {
      return {
        allowed: false,
        reason: verdict.replace(/^BLOCK:?\s*/i, '') || 'Message blocked by AI moderation.',
      };
    }
  }

  return { allowed: true };
}

export async function askTheMatch(matchId: string, question: string): Promise<string> {
  const q = question.trim();
  if (!q) {
    return 'Please ask a question about the current match.';
  }

  const state = await computeMatchState(matchId);
  if (!state) {
    return 'Match not found.';
  }

  const cycle = await getMatchCycle(matchId);
  const balls = await getBallsForCycle(matchId, cycle);
  if (balls.length === 0) {
    return 'No balls have been bowled yet in this match, so there are no recorded match stats to answer that.';
  }

  // Compute exact grounded facts from stored balls
  const topScorer = [...state.batters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
  const topWicketTaker = [...state.bowlers].sort(
    (a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded
  )[0];
  const totalFours = balls.filter((b) => b.runsOffBat === 4).length;
  const totalSixes = balls.filter((b) => b.runsOffBat === 6).length;
  const totalExtras = balls.reduce((sum, b) => sum + b.extras, 0);
  const lastBall = balls[balls.length - 1];

  const groundedFacts = {
    match: {
      title: state.match.title,
      venue: state.match.venue,
      status: state.match.status,
      currentInnings: state.match.currentInnings,
    },
    inningsScores: state.inningsList,
    currentBatters: state.batters,
    currentBowlers: state.bowlers,
    leaders: {
      topScorer: topScorer ? { name: topScorer.name, runs: topScorer.runs, balls: topScorer.balls } : null,
      topWicketTaker: topWicketTaker
        ? { name: topWicketTaker.name, wickets: topWicketTaker.wickets, runsConceded: topWicketTaker.runsConceded }
        : null,
    },
    totals: {
      ballsRecorded: balls.length,
      fours: totalFours,
      sixes: totalSixes,
      extras: totalExtras,
    },
    lastBall: {
      over: `${lastBall.over - 1}.${lastBall.ballInOver}`,
      batsman: lastBall.batsman,
      bowler: lastBall.bowler,
      runs: lastBall.totalRuns,
      isWicket: lastBall.isWicket,
    },
  };

  // Detect out-of-scope / unanswerable questions before or alongside LLM
  const outOfScopePatterns = [
    /\b(weather|rain|forecast|temperature|humidity|pitch report|toss|umpire|referee|crowd|attendance|salary|net worth|age|wife|birthday|world cup|ipl|2011|2023|who will win|predict.*winner|odds)\b/i,
  ];
  for (const pat of outOfScopePatterns) {
    if (pat.test(q)) {
      return "I can't answer that from the stored match data. I only have verified ball-by-ball records for this match (scores, overs, run rate, batters, bowlers, boundaries, and wickets).";
    }
  }

  const llmAnswer = await callLLM(
    `You are Krikbuzz "Ask the match" assistant.
STRICT RULES:
1. Answer ONLY using the provided JSON match data.
2. NEVER invent, guess, or extrapolate any number, player, or stat not present in the JSON.
3. If the question cannot be answered from the JSON (e.g. weather, toss, future winner, other matches, unavailable stats), refuse politely and state that the stored match data does not contain that information.
4. Keep the answer concise (1-3 sentences).`,
    `Match Data:\n${JSON.stringify(groundedFacts)}\n\nQuestion: ${q}`,
    4000
  );

  if (llmAnswer) return llmAnswer;

  // Deterministic grounded fallback when no LLM key is configured
  const ql = q.toLowerCase();
  if (ql.includes('top scorer') || ql.includes('highest') || ql.includes('most runs')) {
    if (!topScorer) return 'No batting stats are recorded yet.';
    return `The top scorer in the current innings is ${topScorer.name} with ${topScorer.runs} runs off ${topScorer.balls} balls (${topScorer.fours} fours, ${topScorer.sixes} sixes).`;
  }
  if (ql.includes('wicket') && (ql.includes('most') || ql.includes('top') || ql.includes('leading') || ql.includes('best'))) {
    if (!topWicketTaker || topWicketTaker.wickets === 0) {
      return `No bowler has taken a wicket in the current innings yet (${state.scoreboard.wickets} wickets total).`;
    }
    return `The leading wicket-taker in the current innings is ${topWicketTaker.name} with ${topWicketTaker.wickets} wicket${topWicketTaker.wickets > 1 ? 's' : ''} for ${topWicketTaker.runsConceded} runs in ${topWicketTaker.overs} overs.`;
  }
  if (ql.includes('score') || ql.includes('run rate') || ql.includes('overs')) {
    const sb = state.scoreboard;
    return `${sb.battingTeam} are ${sb.runs}/${sb.wickets} in ${sb.overs} overs (run rate ${sb.runRate})${sb.target ? `, chasing ${sb.target}` : ''}.`;
  }
  if (ql.includes('six') || ql.includes('four') || ql.includes('boundar')) {
    return `So far in this match there have been ${totalFours} fours and ${totalSixes} sixes (${totalExtras} extras).`;
  }
  if (ql.includes('last ball') || ql.includes('recent')) {
    return `On the last ball (${lastBall.over - 1}.${lastBall.ballInOver}), ${lastBall.bowler} bowled to ${lastBall.batsman} for ${lastBall.totalRuns} run${lastBall.totalRuns !== 1 ? 's' : ''}${lastBall.isWicket ? ' (WICKET!)' : ''}.`;
  }

  return "I can't answer that from the stored match data. Try asking about the current score, run rate, top scorer, leading wicket-taker, boundaries, or the last ball.";
}

export async function generateInningsSummary(
  matchId: string,
  innings: number
): Promise<InningsSummary> {
  const state = await computeMatchState(matchId);
  const innScore = state?.inningsList.find((i) => i.innings === innings);
  const topBat = state?.batters.slice().sort((a, b) => b.runs - a.runs)[0];
  const topBowl = state?.bowlers.slice().sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded)[0];

  const fallbackHighlights = [
    innScore
      ? `${innScore.battingTeam} finished Innings ${innings} at ${innScore.runs}/${innScore.wickets} in ${innScore.overs} overs (RR ${innScore.runRate}).`
      : `Innings ${innings} completed.`,
    topBat
      ? `${topBat.name} led the batting with ${topBat.runs} off ${topBat.balls} balls (SR ${topBat.strikeRate}).`
      : 'Tight contest between bat and ball.',
    topBowl
      ? `${topBowl.name} was the standout bowler with ${topBowl.wickets}/${topBowl.runsConceded} in ${topBowl.overs} overs.`
      : 'Disciplined bowling effort throughout the innings.',
  ];

  const llmSummary = await callLLM(
    'Summarize this completed cricket innings in 1 sentence plus 3 short bullet highlights using ONLY the provided JSON. Format as JSON: {"summary": "...", "highlights": ["...", "...", "..."]}.',
    JSON.stringify({ innScore, topBat, topBowl }),
    3500
  );

  if (llmSummary) {
    try {
      const cleaned = llmSummary.replace(/```json|```/g, '').trim();
      const parsed = JSON.parse(cleaned) as { summary?: string; highlights?: string[] };
      if (parsed.summary && Array.isArray(parsed.highlights) && parsed.highlights.length >= 3) {
        return {
          matchId,
          innings,
          summary: parsed.summary,
          highlights: parsed.highlights.slice(0, 3),
          createdAt: new Date().toISOString(),
        };
      }
    } catch {
      // Use deterministic fallback
    }
  }

  return {
    matchId,
    innings,
    summary: fallbackHighlights[0],
    highlights: fallbackHighlights,
    createdAt: new Date().toISOString(),
  };
}
