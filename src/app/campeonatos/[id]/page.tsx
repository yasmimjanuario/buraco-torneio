"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  Trophy,
  Crown,
  CheckCircle2,
  ArrowLeft,
  GitBranch,
  CalendarDays,
  Users,
  Sparkles,
} from "lucide-react";
import { supabase } from "@/lib/supabase";

type TournamentRow = {
  id: string;
  name: string;
  participant_count: number;
  created_at: string;
};

type Team = {
  id: string;
  tournament_id: string;
  team_name: string;
  player1_name: string;
  player2_name: string;
};

type MatchRow = {
  id: string;
  tournament_id: string;
  round_number: number;
  match_number: number;
  team1_id: string | null;
  team2_id: string | null;
  winner_team_id: string | null;
};

function getRoundLabel(matchCount: number) {
  if (matchCount === 1) return "Final";
  if (matchCount === 2) return "Semifinal";
  if (matchCount === 4) return "Quartas";
  if (matchCount === 8) return "Oitavas";
  return `${matchCount} jogos`;
}

function isBye(teamName: string) {
  return teamName === "BYE";
}

export default function TournamentDetailsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const tournamentId = params.id;

  const [tournament, setTournament] = useState<TournamentRow | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [bracket, setBracket] = useState<MatchRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [winnerLoadingId, setWinnerLoadingId] = useState<string | null>(null);

  useEffect(() => {
    fetchTournament();
  }, [tournamentId]);

  const teamMap = useMemo(() => {
    const map = new Map<string, Team>();
    for (const team of teams) {
      map.set(team.id, team);
    }
    return map;
  }, [teams]);

  const bracketRounds = useMemo(() => {
    const grouped = new Map<number, MatchRow[]>();

    for (const match of bracket) {
      if (!grouped.has(match.round_number)) grouped.set(match.round_number, []);
      grouped.get(match.round_number)!.push(match);
    }

    return Array.from(grouped.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([roundNumber, matches]) => ({
        roundNumber,
        title: getRoundLabel(matches.length),
        matches: matches.sort((a, b) => a.match_number - b.match_number),
      }));
  }, [bracket]);

  const champion = useMemo(() => {
    if (bracket.length === 0) return null;

    const maxRound = Math.max(...bracket.map((m) => m.round_number));
    const finalMatch = bracket.find(
      (match) => match.round_number === maxRound && match.match_number === 1
    );

    if (!finalMatch?.winner_team_id) return null;
    return teamMap.get(finalMatch.winner_team_id) || null;
  }, [bracket, teamMap]);

  async function fetchTournament() {
    try {
      setLoading(true);

      const [
        { data: tournamentData, error: tournamentError },
        { data: teamsData, error: teamsError },
        { data: matchesData, error: matchesError },
      ] = await Promise.all([
        supabase
          .from("tournaments")
          .select("id, name, participant_count, created_at")
          .eq("id", tournamentId)
          .single(),
        supabase
          .from("teams")
          .select("id, tournament_id, team_name, player1_name, player2_name")
          .eq("tournament_id", tournamentId)
          .order("created_at", { ascending: true }),
        supabase
          .from("matches")
          .select("id, tournament_id, round_number, match_number, team1_id, team2_id, winner_team_id")
          .eq("tournament_id", tournamentId)
          .order("round_number", { ascending: true })
          .order("match_number", { ascending: true }),
      ]);

      if (tournamentError) throw tournamentError;
      if (teamsError) throw teamsError;
      if (matchesError) throw matchesError;

      setTournament(tournamentData);
      setTeams(teamsData || []);
      setBracket(matchesData || []);
    } catch (error) {
      console.error(error);
      setMessage("Erro ao carregar campeonato.");
    } finally {
      setLoading(false);
    }
  }

  function getTeamById(teamId: string | null) {
    if (!teamId) return null;
    return teamMap.get(teamId) ?? null;
  }

  function getTeamNameById(teamId: string | null) {
    if (!teamId) return "A definir";
    const team = getTeamById(teamId);
    return team?.team_name ?? "A definir";
  }

  async function persistMatches(matchesToPersist: MatchRow[]) {
    await Promise.all(
      matchesToPersist.map((match) =>
        supabase
          .from("matches")
          .update({
            team1_id: match.team1_id,
            team2_id: match.team2_id,
            winner_team_id: match.winner_team_id,
          })
          .eq("id", match.id)
      )
    );
  }

  function propagateToNextRounds(matches: MatchRow[], changedMatchId: string): MatchRow[] {
    const cloned = matches.map((m) => ({ ...m }));

    function recurse(sourceMatchId: string) {
      const source = cloned.find((m) => m.id === sourceMatchId);
      if (!source) return;

      const nextRound = source.round_number + 1;
      const nextMatchNumber = Math.ceil(source.match_number / 2);

      const target = cloned.find(
        (m) => m.round_number === nextRound && m.match_number === nextMatchNumber
      );

      if (!target) return;

      const sourceFeedsTeam1 = source.match_number % 2 === 1;

      if (sourceFeedsTeam1) {
        target.team1_id = source.winner_team_id;
      } else {
        target.team2_id = source.winner_team_id;
      }

      const validWinner =
        target.winner_team_id &&
        (target.winner_team_id === target.team1_id ||
          target.winner_team_id === target.team2_id);

      if (!validWinner) {
        const oldWinner = target.winner_team_id;
        target.winner_team_id = null;

        if (oldWinner !== null) {
          recurse(target.id);
        }
      }
    }

    recurse(changedMatchId);
    return cloned;
  }

  async function handleSelectWinner(matchId: string, winnerTeamId: string | null) {
    try {
      setWinnerLoadingId(matchId);
      setMessage("");

      const updatedMatches = bracket.map((match) =>
        match.id === matchId ? { ...match, winner_team_id: winnerTeamId } : { ...match }
      );

      const withPropagation = propagateToNextRounds(updatedMatches, matchId);

      const changedMatches = withPropagation.filter((updated) => {
        const original = bracket.find((item) => item.id === updated.id);
        if (!original) return true;

        return (
          original.team1_id !== updated.team1_id ||
          original.team2_id !== updated.team2_id ||
          original.winner_team_id !== updated.winner_team_id
        );
      });

      await persistMatches(changedMatches);
      setBracket(withPropagation);
      setMessage("Vencedor atualizado com sucesso.");
    } catch (error) {
      console.error(error);
      setMessage("Erro ao atualizar vencedor.");
    } finally {
      setWinnerLoadingId(null);
    }
  }

  function formatDate(date: string) {
    return new Date(date).toLocaleString("pt-BR");
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(251,191,36,0.18),_transparent_28%),radial-gradient(circle_at_top_right,_rgba(168,85,247,0.12),_transparent_24%),linear-gradient(to_bottom_right,_#f8fafc,_#fff7ed,_#eef2ff)] p-6">
        <div className="mx-auto max-w-7xl rounded-[32px] bg-white p-6 shadow-xl">
          Carregando campeonato...
        </div>
      </main>
    );
  }

  if (!tournament) {
    return (
      <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(251,191,36,0.18),_transparent_28%),radial-gradient(circle_at_top_right,_rgba(168,85,247,0.12),_transparent_24%),linear-gradient(to_bottom_right,_#f8fafc,_#fff7ed,_#eef2ff)] p-6">
        <div className="mx-auto max-w-7xl rounded-[32px] bg-white p-6 shadow-xl">
          Campeonato não encontrado.
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(251,191,36,0.18),_transparent_28%),radial-gradient(circle_at_top_right,_rgba(168,85,247,0.12),_transparent_24%),linear-gradient(to_bottom_right,_#f8fafc,_#fff7ed,_#eef2ff)]">
      <div className="mx-auto max-w-7xl px-4 py-8 md:px-6">
        <div className="mb-8 overflow-hidden rounded-[32px] border border-white/60 bg-gradient-to-r from-slate-950 via-slate-900 to-violet-950 p-6 text-white shadow-2xl">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-4">
              <button
                type="button"
                onClick={() => router.push("/")}
                className="rounded-2xl bg-white/10 p-3 text-white ring-1 ring-white/20 backdrop-blur transition hover:bg-white/20"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>

              <div className="rounded-3xl bg-white/10 p-4 ring-1 ring-white/20 backdrop-blur">
                <Trophy className="h-8 w-8 text-amber-300" />
              </div>

              <div>
                <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-[0.22em] text-violet-200 ring-1 ring-white/10">
                  <Sparkles className="h-3.5 w-3.5" />
                  Visão do campeonato
                </div>

                <h1 className="text-3xl font-black tracking-tight md:text-5xl">
                  {tournament.name}
                </h1>

                <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-slate-200">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 ring-1 ring-white/10">
                    <Users className="h-4 w-4" />
                    {tournament.participant_count} participantes
                  </span>

                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 ring-1 ring-white/10">
                    <CalendarDays className="h-4 w-4" />
                    {formatDate(tournament.created_at)}
                  </span>
                </div>
              </div>
            </div>

            {champion ? (
              <div className="rounded-[28px] border border-amber-300/30 bg-gradient-to-r from-amber-400/15 to-yellow-300/10 px-5 py-4 shadow-lg backdrop-blur">
                <div className="flex items-center gap-3">
                  <div className="rounded-2xl bg-amber-500 p-3 text-white shadow">
                    <Crown className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-200">
                      Campeão
                    </p>
                    <p className="text-lg font-black text-white">
                      {champion.team_name}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-[28px] border border-white/10 bg-white/10 px-5 py-4 backdrop-blur">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-300">
                  Status
                </p>
                <p className="mt-1 text-sm font-bold text-white">
                  Defina os vencedores para descobrir o campeão
                </p>
              </div>
            )}
          </div>
        </div>

        {message && (
          <div className="mb-6 rounded-2xl bg-slate-950 px-4 py-3 text-sm font-bold text-white shadow-lg">
            {message}
          </div>
        )}

        <section className="rounded-[32px] border border-white/70 bg-white/75 p-6 shadow-xl backdrop-blur">
          <div className="mb-5 flex items-center gap-3">
            <div className="rounded-2xl bg-emerald-600 p-3 text-white">
              <GitBranch className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-2xl font-black text-slate-900">Chaveamento</h2>
              <p className="text-sm text-slate-600">Escolha os vencedores e acompanhe o avanço automático.</p>
            </div>
          </div>

          {bracketRounds.length === 0 ? (
            <div className="rounded-3xl bg-slate-100 p-4 text-sm text-slate-600">
              Esse campeonato ainda não tem chaveamento.
            </div>
          ) : (
            <div className="overflow-x-auto pb-2">
              <div className="flex min-w-max gap-6">
                {bracketRounds.map((round) => (
                  <div key={round.roundNumber} className="w-[330px] shrink-0">
                    <div className="mb-4">
                      <span className="inline-flex rounded-full bg-slate-950 px-4 py-2 text-xs font-black uppercase tracking-[0.18em] text-white shadow">
                        {round.title}
                      </span>
                    </div>

                    <div className="space-y-4">
                      {round.matches.map((match) => {
                        const team1 = getTeamById(match.team1_id);
                        const team2 = getTeamById(match.team2_id);

                        const team1Name = getTeamNameById(match.team1_id);
                        const team2Name = getTeamNameById(match.team2_id);

                        const team1Winner = match.winner_team_id === match.team1_id;
                        const team2Winner = match.winner_team_id === match.team2_id;

                        const team1Disabled = !match.team1_id || isBye(team1Name);
                        const team2Disabled = !match.team2_id || isBye(team2Name);

                        return (
                          <div
                            key={match.id}
                            className="rounded-[28px] border border-slate-200 bg-gradient-to-br from-white via-white to-slate-50 p-4 shadow-sm"
                          >
                            <div className="mb-3 flex items-center justify-between">
                              <p className="text-xs font-black uppercase tracking-[0.18em] text-slate-500">
                                Jogo {match.match_number}
                              </p>

                              {match.winner_team_id && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-black text-emerald-700 ring-1 ring-emerald-200">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Definido
                                </span>
                              )}
                            </div>

                            <div className="space-y-3">
                              <button
                                type="button"
                                disabled={winnerLoadingId === match.id || team1Disabled}
                                onClick={() => handleSelectWinner(match.id, match.team1_id)}
                                className={`w-full rounded-2xl border px-4 py-3 text-left transition ${
                                  team1Winner
                                    ? "border-emerald-300 bg-gradient-to-r from-emerald-50 to-teal-50 ring-2 ring-emerald-200"
                                    : "border-slate-200 bg-white hover:bg-slate-50"
                                } ${team1Disabled ? "cursor-not-allowed opacity-50" : "hover:-translate-y-0.5"}`}
                              >
                                <div className="flex items-center justify-between gap-3">
                                  <div>
                                    <p className="text-sm font-black text-slate-900">
                                      {team1Name}
                                    </p>
                                    {team1 && !isBye(team1.team_name) && (
                                      <p className="mt-1 text-xs text-slate-500">
                                        {team1.player1_name} + {team1.player2_name}
                                      </p>
                                    )}
                                  </div>

                                  {team1Winner && (
                                    <span className="rounded-full bg-emerald-600 px-3 py-1 text-xs font-black text-white shadow">
                                      Vencedor
                                    </span>
                                  )}
                                </div>
                              </button>

                              <div className="text-center text-xs font-black uppercase tracking-[0.24em] text-slate-400">
                                vs
                              </div>

                              <button
                                type="button"
                                disabled={winnerLoadingId === match.id || team2Disabled}
                                onClick={() => handleSelectWinner(match.id, match.team2_id)}
                                className={`w-full rounded-2xl border px-4 py-3 text-left transition ${
                                  team2Winner
                                    ? "border-emerald-300 bg-gradient-to-r from-emerald-50 to-teal-50 ring-2 ring-emerald-200"
                                    : "border-slate-200 bg-white hover:bg-slate-50"
                                } ${team2Disabled ? "cursor-not-allowed opacity-50" : "hover:-translate-y-0.5"}`}
                              >
                                <div className="flex items-center justify-between gap-3">
                                  <div>
                                    <p className="text-sm font-black text-slate-900">
                                      {team2Name}
                                    </p>
                                    {team2 && !isBye(team2.team_name) && (
                                      <p className="mt-1 text-xs text-slate-500">
                                        {team2.player1_name} + {team2.player2_name}
                                      </p>
                                    )}
                                  </div>

                                  {team2Winner && (
                                    <span className="rounded-full bg-emerald-600 px-3 py-1 text-xs font-black text-white shadow">
                                      Vencedor
                                    </span>
                                  )}
                                </div>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}