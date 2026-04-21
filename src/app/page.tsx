"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Trophy,
  Users,
  Plus,
  Trash2,
  Save,
  Shuffle,
  GitBranch,
  History,
  ArrowRight,
  Search,
  Crown,
  CalendarDays,
  Copy,
  Sparkles,
  Swords,
  Medal,
} from "lucide-react";
import { supabase } from "@/lib/supabase";

type SaveStatus = "idle" | "saving" | "success" | "error";

type Team = {
  id?: string | null;
  team_name: string;
  player1_name: string;
  player2_name: string;
};

type TournamentRow = {
  id: string;
  name: string;
  participant_count: number;
  created_at: string;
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

type TeamRow = {
  id: string;
  tournament_id: string;
  team_name: string;
  player1_name: string;
  player2_name: string;
};

type ParticipantRow = {
  id: string;
  tournament_id: string;
  name: string;
};

type TournamentCardData = TournamentRow & {
  status: "Sem chaveamento" | "Em andamento" | "Finalizado";
  championName: string | null;
};

function shuffleArray<T>(array: T[]) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function nextPowerOfTwo(n: number) {
  let power = 1;
  while (power < n) power *= 2;
  return power;
}

export default function HomePage() {
  const router = useRouter();

  const [tournamentName, setTournamentName] = useState("");
  const [participantCount, setParticipantCount] = useState(8);
  const [participants, setParticipants] = useState<string[]>(
    Array.from({ length: 8 }, () => "")
  );

  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [message, setMessage] = useState("");
  const [createdTournamentId, setCreatedTournamentId] = useState<string | null>(null);

  const [teams, setTeams] = useState<Team[]>([]);

  const [saveLoading, setSaveLoading] = useState(false);
  const [drawLoading, setDrawLoading] = useState(false);
  const [bracketLoading, setBracketLoading] = useState(false);

  const [oldTournaments, setOldTournaments] = useState<TournamentCardData[]>([]);
  const [loadingOldTournaments, setLoadingOldTournaments] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [deletingTournamentId, setDeletingTournamentId] = useState<string | null>(null);
  const [duplicatingTournamentId, setDuplicatingTournamentId] = useState<string | null>(null);
  const [rerollingTournamentId, setRerollingTournamentId] = useState<string | null>(null);

  const filledParticipants = useMemo(
    () => participants.map((name) => name.trim()).filter(Boolean),
    [participants]
  );

  const filteredTournaments = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return oldTournaments;

    return oldTournaments.filter((tournament) =>
      tournament.name.toLowerCase().includes(term)
    );
  }, [oldTournaments, searchTerm]);

  useEffect(() => {
    fetchOldTournaments();
  }, []);

  async function fetchOldTournaments() {
    try {
      setLoadingOldTournaments(true);

      const { data: tournamentsData, error: tournamentsError } = await supabase
        .from("tournaments")
        .select("id, name, participant_count, created_at")
        .order("created_at", { ascending: false });

      if (tournamentsError) throw tournamentsError;

      const tournaments = tournamentsData || [];

      if (tournaments.length === 0) {
        setOldTournaments([]);
        return;
      }

      const tournamentIds = tournaments.map((item) => item.id);

      const [{ data: matchesData, error: matchesError }, { data: teamsData, error: teamsError }] =
        await Promise.all([
          supabase
            .from("matches")
            .select("id, tournament_id, round_number, match_number, team1_id, team2_id, winner_team_id")
            .in("tournament_id", tournamentIds),
          supabase
            .from("teams")
            .select("id, tournament_id, team_name, player1_name, player2_name")
            .in("tournament_id", tournamentIds),
        ]);

      if (matchesError) throw matchesError;
      if (teamsError) throw teamsError;

      const matches = (matchesData || []) as MatchRow[];
      const teams = (teamsData || []) as TeamRow[];

      const tournamentCards: TournamentCardData[] = tournaments.map((tournament) => {
        const tournamentMatches = matches.filter(
          (match) => match.tournament_id === tournament.id
        );
        const tournamentTeams = teams.filter(
          (team) => team.tournament_id === tournament.id
        );

        const hasBracket = tournamentMatches.length > 0;
        const maxRound = hasBracket
          ? Math.max(...tournamentMatches.map((match) => match.round_number))
          : 0;

        const finalMatch = tournamentMatches.find(
          (match) => match.round_number === maxRound && match.match_number === 1
        );

        const champion =
          finalMatch?.winner_team_id
            ? tournamentTeams.find((team) => team.id === finalMatch.winner_team_id)
            : null;

        let status: TournamentCardData["status"] = "Sem chaveamento";
        if (hasBracket) status = "Em andamento";
        if (champion) status = "Finalizado";

        return {
          ...tournament,
          status,
          championName: champion?.team_name ?? null,
        };
      });

      setOldTournaments(tournamentCards);
    } catch (error) {
      console.error(error);
    } finally {
      setLoadingOldTournaments(false);
    }
  }

  function updateParticipantCount(newCount: number) {
    const safeCount = Math.max(2, newCount);

    setParticipantCount(safeCount);
    setParticipants((current) => {
      if (safeCount > current.length) {
        return [
          ...current,
          ...Array.from({ length: safeCount - current.length }, () => ""),
        ];
      }

      return current.slice(0, safeCount);
    });
  }

  function updateParticipantName(index: number, value: string) {
    setParticipants((current) => {
      const copy = [...current];
      copy[index] = value;
      return copy;
    });
  }

  function addParticipant() {
    updateParticipantCount(participantCount + 1);
  }

  function removeParticipant(index: number) {
    if (participantCount <= 2) return;

    const nextParticipants = participants.filter((_, i) => i !== index);
    setParticipants(nextParticipants);
    setParticipantCount(nextParticipants.length);
  }

  async function handleSaveTournament() {
    setMessage("");

    const cleanTournamentName = tournamentName.trim();
    const cleanParticipants = participants.map((name) => name.trim()).filter(Boolean);

    if (!cleanTournamentName) {
      setSaveStatus("error");
      setMessage("Digite o nome do campeonato.");
      return;
    }

    if (cleanParticipants.length < 2) {
      setSaveStatus("error");
      setMessage("Adicione pelo menos 2 participantes.");
      return;
    }

    if (cleanParticipants.length !== participantCount) {
      setSaveStatus("error");
      setMessage("Preencha todos os nomes dos participantes.");
      return;
    }

    if (cleanParticipants.length % 2 !== 0) {
      setSaveStatus("error");
      setMessage("Para formar duplas, a quantidade precisa ser par.");
      return;
    }

    try {
      setSaveLoading(true);
      setTeams([]);

      const { data: tournament, error: tournamentError } = await supabase
        .from("tournaments")
        .insert({
          name: cleanTournamentName,
          participant_count: cleanParticipants.length,
        })
        .select()
        .single();

      if (tournamentError) throw tournamentError;

      const participantRows = cleanParticipants.map((name) => ({
        tournament_id: tournament.id,
        name,
      }));

      const { error: participantsError } = await supabase
        .from("participants")
        .insert(participantRows);

      if (participantsError) throw participantsError;

      setCreatedTournamentId(tournament.id);
      setSaveStatus("success");
      setMessage("Campeonato salvo com sucesso.");
      await fetchOldTournaments();
    } catch (error) {
      console.error(error);
      setSaveStatus("error");
      setMessage("Erro ao salvar campeonato.");
    } finally {
      setSaveLoading(false);
    }
  }

  async function handleDrawTeams() {
    if (!createdTournamentId) {
      setSaveStatus("error");
      setMessage("Salve o campeonato antes de sortear as duplas.");
      return;
    }

    const cleanParticipants = participants.map((name) => name.trim()).filter(Boolean);

    if (cleanParticipants.length < 2 || cleanParticipants.length % 2 !== 0) {
      setSaveStatus("error");
      setMessage("É preciso ter quantidade par de participantes.");
      return;
    }

    try {
      setDrawLoading(true);
      setMessage("");

      const shuffled = shuffleArray(cleanParticipants);
      const generatedTeams: Team[] = [];

      for (let i = 0; i < shuffled.length; i += 2) {
        const player1 = shuffled[i];
        const player2 = shuffled[i + 1];

        generatedTeams.push({
          player1_name: player1,
          player2_name: player2,
          team_name: `${player1} & ${player2}`,
        });
      }

      const { error: deleteMatchesError } = await supabase
        .from("matches")
        .delete()
        .eq("tournament_id", createdTournamentId);

      if (deleteMatchesError) throw deleteMatchesError;

      const { error: deleteTeamsError } = await supabase
        .from("teams")
        .delete()
        .eq("tournament_id", createdTournamentId);

      if (deleteTeamsError) throw deleteTeamsError;

      const rowsToInsert = generatedTeams.map((team) => ({
        tournament_id: createdTournamentId,
        player1_name: team.player1_name,
        player2_name: team.player2_name,
        team_name: team.team_name,
      }));

      const { data: insertedTeams, error: insertTeamsError } = await supabase
        .from("teams")
        .insert(rowsToInsert)
        .select();

      if (insertTeamsError) throw insertTeamsError;

      setTeams(insertedTeams || []);
      setSaveStatus("success");
      setMessage("Duplas sorteadas com sucesso.");
    } catch (error) {
      console.error(error);
      setSaveStatus("error");
      setMessage("Erro ao sortear as duplas.");
    } finally {
      setDrawLoading(false);
    }
  }

  async function handleGenerateBracket() {
    if (!createdTournamentId) {
      setSaveStatus("error");
      setMessage("Salve o campeonato antes de gerar o chaveamento.");
      return;
    }

    if (teams.length < 2) {
      setSaveStatus("error");
      setMessage("Sorteie as duplas antes de gerar o chaveamento.");
      return;
    }

    try {
      setBracketLoading(true);
      setMessage("");

      const shuffledTeams = shuffleArray(teams);
      const bracketSize = nextPowerOfTwo(shuffledTeams.length);
      const paddedTeams: Team[] = [...shuffledTeams];

      while (paddedTeams.length < bracketSize) {
        paddedTeams.push({
          id: `bye-${paddedTeams.length}`,
          team_name: "BYE",
          player1_name: "",
          player2_name: "",
        });
      }

      const allMatches = [];
      let roundNumber = 1;
      let currentTeamsCount = paddedTeams.length;

      for (let i = 0; i < paddedTeams.length; i += 2) {
        allMatches.push({
          tournament_id: createdTournamentId,
          round_number: 1,
          match_number: i / 2 + 1,
          team1_id: paddedTeams[i]?.id ?? null,
          team2_id: paddedTeams[i + 1]?.id ?? null,
          winner_team_id: null,
        });
      }

      currentTeamsCount = currentTeamsCount / 2;
      roundNumber += 1;

      while (currentTeamsCount >= 1) {
        const totalMatchesThisRound = currentTeamsCount === 1 ? 1 : currentTeamsCount / 2;

        for (let match = 1; match <= totalMatchesThisRound; match += 1) {
          allMatches.push({
            tournament_id: createdTournamentId,
            round_number: roundNumber,
            match_number: match,
            team1_id: null,
            team2_id: null,
            winner_team_id: null,
          });
        }

        if (currentTeamsCount === 1) break;

        currentTeamsCount = currentTeamsCount / 2;
        roundNumber += 1;
      }

      const { error: deleteMatchesError } = await supabase
        .from("matches")
        .delete()
        .eq("tournament_id", createdTournamentId);

      if (deleteMatchesError) throw deleteMatchesError;

      const { error: insertMatchesError } = await supabase
        .from("matches")
        .insert(allMatches);

      if (insertMatchesError) throw insertMatchesError;

      setSaveStatus("success");
      setMessage("Chaveamento gerado com sucesso.");

      await fetchOldTournaments();
      router.push(`/campeonatos/${createdTournamentId}`);
    } catch (error) {
      console.error(error);
      setSaveStatus("error");
      setMessage("Erro ao gerar o chaveamento.");
    } finally {
      setBracketLoading(false);
    }
  }

  async function handleDeleteTournament(
    tournamentId: string,
    tournamentName: string,
    event: React.MouseEvent<HTMLButtonElement>
  ) {
    event.stopPropagation();

    const confirmed = window.confirm(
      `Deseja excluir o campeonato "${tournamentName}"?`
    );

    if (!confirmed) return;

    try {
      setDeletingTournamentId(tournamentId);

      const { error } = await supabase
        .from("tournaments")
        .delete()
        .eq("id", tournamentId);

      if (error) throw error;

      setOldTournaments((current) =>
        current.filter((item) => item.id !== tournamentId)
      );

      if (createdTournamentId === tournamentId) {
        setCreatedTournamentId(null);
        setTeams([]);
      }

      setSaveStatus("success");
      setMessage("Campeonato excluído com sucesso.");
    } catch (error) {
      console.error(error);
      setSaveStatus("error");
      setMessage("Erro ao excluir campeonato.");
    } finally {
      setDeletingTournamentId(null);
    }
  }

  async function handleDuplicateTournament(
    tournamentId: string,
    event: React.MouseEvent<HTMLButtonElement>
  ) {
    event.stopPropagation();

    try {
      setDuplicatingTournamentId(tournamentId);

      const [{ data: originalTournament, error: tournamentError }, { data: participantRows, error: participantsError }] =
        await Promise.all([
          supabase
            .from("tournaments")
            .select("id, name, participant_count")
            .eq("id", tournamentId)
            .single(),
          supabase
            .from("participants")
            .select("id, tournament_id, name")
            .eq("tournament_id", tournamentId)
            .order("created_at", { ascending: true }),
        ]);

      if (tournamentError) throw tournamentError;
      if (participantsError) throw participantsError;

      const { data: newTournament, error: insertTournamentError } = await supabase
        .from("tournaments")
        .insert({
          name: `${originalTournament.name} (cópia)`,
          participant_count: originalTournament.participant_count,
        })
        .select()
        .single();

      if (insertTournamentError) throw insertTournamentError;

      const participantInserts = (participantRows || []).map((participant) => ({
        tournament_id: newTournament.id,
        name: participant.name,
      }));

      if (participantInserts.length > 0) {
        const { error: insertParticipantsError } = await supabase
          .from("participants")
          .insert(participantInserts);

        if (insertParticipantsError) throw insertParticipantsError;
      }

      await fetchOldTournaments();
      setSaveStatus("success");
      setMessage("Campeonato duplicado com sucesso.");
      router.push(`/campeonatos/${newTournament.id}`);
    } catch (error) {
      console.error(error);
      setSaveStatus("error");
      setMessage("Erro ao duplicar campeonato.");
    } finally {
      setDuplicatingTournamentId(null);
    }
  }

  async function handleRerollTournament(
    tournamentId: string,
    tournamentName: string,
    event: React.MouseEvent<HTMLButtonElement>
  ) {
    event.stopPropagation();

    try {
      setRerollingTournamentId(tournamentId);

      const { data: participantsData, error: participantsError } = await supabase
        .from("participants")
        .select("id, tournament_id, name")
        .eq("tournament_id", tournamentId)
        .order("created_at", { ascending: true });

      if (participantsError) throw participantsError;

      const participantNames = ((participantsData || []) as ParticipantRow[])
        .map((item) => item.name.trim())
        .filter(Boolean);

      if (participantNames.length < 2 || participantNames.length % 2 !== 0) {
        throw new Error("Participantes inválidos para novo sorteio.");
      }

      const { data: newTournament, error: insertTournamentError } = await supabase
        .from("tournaments")
        .insert({
          name: `${tournamentName} (novo sorteio)`,
          participant_count: participantNames.length,
        })
        .select()
        .single();

      if (insertTournamentError) throw insertTournamentError;

      const participantRows = participantNames.map((name) => ({
        tournament_id: newTournament.id,
        name,
      }));

      const { error: insertParticipantsError } = await supabase
        .from("participants")
        .insert(participantRows);

      if (insertParticipantsError) throw insertParticipantsError;

      const shuffled = shuffleArray(participantNames);
      const generatedTeams: Team[] = [];

      for (let i = 0; i < shuffled.length; i += 2) {
        generatedTeams.push({
          team_name: `${shuffled[i]} & ${shuffled[i + 1]}`,
          player1_name: shuffled[i],
          player2_name: shuffled[i + 1],
        });
      }

      const { data: insertedTeams, error: insertTeamsError } = await supabase
        .from("teams")
        .insert(
          generatedTeams.map((team) => ({
            tournament_id: newTournament.id,
            team_name: team.team_name,
            player1_name: team.player1_name,
            player2_name: team.player2_name,
          }))
        )
        .select();

      if (insertTeamsError) throw insertTeamsError;

      const shuffledTeams = shuffleArray(insertedTeams || []);
      const bracketSize = nextPowerOfTwo(shuffledTeams.length);
      const paddedTeams = [...shuffledTeams];

      while (paddedTeams.length < bracketSize) {
        paddedTeams.push({
          id: `bye-${paddedTeams.length}`,
          tournament_id: newTournament.id,
          team_name: "BYE",
          player1_name: "",
          player2_name: "",
        });
      }

      const allMatches = [];
      let roundNumber = 1;
      let currentTeamsCount = paddedTeams.length;

      for (let i = 0; i < paddedTeams.length; i += 2) {
        allMatches.push({
          tournament_id: newTournament.id,
          round_number: 1,
          match_number: i / 2 + 1,
          team1_id: paddedTeams[i]?.id ?? null,
          team2_id: paddedTeams[i + 1]?.id ?? null,
          winner_team_id: null,
        });
      }

      currentTeamsCount = currentTeamsCount / 2;
      roundNumber += 1;

      while (currentTeamsCount >= 1) {
        const totalMatchesThisRound = currentTeamsCount === 1 ? 1 : currentTeamsCount / 2;

        for (let match = 1; match <= totalMatchesThisRound; match += 1) {
          allMatches.push({
            tournament_id: newTournament.id,
            round_number: roundNumber,
            match_number: match,
            team1_id: null,
            team2_id: null,
            winner_team_id: null,
          });
        }

        if (currentTeamsCount === 1) break;

        currentTeamsCount = currentTeamsCount / 2;
        roundNumber += 1;
      }

      const { error: matchesError } = await supabase
        .from("matches")
        .insert(allMatches);

      if (matchesError) throw matchesError;

      await fetchOldTournaments();
      setSaveStatus("success");
      setMessage("Novo sorteio criado com sucesso.");
      router.push(`/campeonatos/${newTournament.id}`);
    } catch (error) {
      console.error(error);
      setSaveStatus("error");
      setMessage("Erro ao criar novo sorteio.");
    } finally {
      setRerollingTournamentId(null);
    }
  }

  function formatDate(date: string) {
    return new Date(date).toLocaleString("pt-BR");
  }

  function getStatusStyles(status: TournamentCardData["status"]) {
    if (status === "Finalizado") {
      return "bg-emerald-400/15 text-emerald-700 ring-1 ring-emerald-300/40";
    }

    if (status === "Em andamento") {
      return "bg-amber-400/15 text-amber-700 ring-1 ring-amber-300/40";
    }

    return "bg-slate-400/10 text-slate-700 ring-1 ring-slate-300/50";
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(251,191,36,0.18),_transparent_28%),radial-gradient(circle_at_top_right,_rgba(168,85,247,0.12),_transparent_24%),linear-gradient(to_bottom_right,_#f8fafc,_#fff7ed,_#eef2ff)]">
      <div className="mx-auto max-w-7xl px-4 py-8 md:px-6">
        <div className="mb-8 overflow-hidden rounded-[32px] border border-white/60 bg-gradient-to-r from-slate-950 via-slate-900 to-amber-950 p-6 text-white shadow-2xl">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-4">
              <div className="rounded-3xl bg-white/10 p-4 ring-1 ring-white/20 backdrop-blur">
                <Trophy className="h-8 w-8 text-amber-300" />
              </div>

              <div>
                <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-[0.22em] text-amber-200 ring-1 ring-white/10">
                  <Sparkles className="h-3.5 w-3.5" />
                  Torneio & Chaveamento
                </div>

                <h1 className="text-3xl font-black tracking-tight md:text-5xl">
                  Campeonato de Buraco
                </h1>
                <p className="mt-2 max-w-2xl text-sm text-slate-200 md:text-base">
                  Crie campeonatos, sorteie duplas, gere chaveamentos e acompanhe o campeão com uma cara muito mais de evento.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-3xl bg-white/10 p-4 text-center ring-1 ring-white/10 backdrop-blur">
                <p className="text-2xl font-black">{oldTournaments.length}</p>
                <p className="text-xs uppercase tracking-[0.16em] text-slate-200">Torneios</p>
              </div>
              <div className="rounded-3xl bg-white/10 p-4 text-center ring-1 ring-white/10 backdrop-blur">
                <p className="text-2xl font-black">{filteredTournaments.filter(t => t.status === "Em andamento").length}</p>
                <p className="text-xs uppercase tracking-[0.16em] text-slate-200">Ao vivo</p>
              </div>
              <div className="rounded-3xl bg-white/10 p-4 text-center ring-1 ring-white/10 backdrop-blur">
                <p className="text-2xl font-black">{filteredTournaments.filter(t => t.status === "Finalizado").length}</p>
                <p className="text-xs uppercase tracking-[0.16em] text-slate-200">Finalizados</p>
              </div>
            </div>
          </div>
        </div>

        <div className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
          <section className="rounded-[32px] border border-white/70 bg-white/75 p-6 shadow-xl backdrop-blur">
            <div className="mb-6 flex items-center gap-3">
              <div className="rounded-2xl bg-slate-900 p-3 text-white">
                <Medal className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-2xl font-black text-slate-900">Novo campeonato</h2>
                <p className="text-sm text-slate-600">Monte um torneio novo em poucos passos.</p>
              </div>
            </div>

            <div className="space-y-5">
              <div>
                <label className="mb-2 block text-sm font-bold text-slate-700">
                  Nome do campeonato
                </label>
                <input
                  value={tournamentName}
                  onChange={(e) => setTournamentName(e.target.value)}
                  placeholder="Ex.: Buraco da Família"
                  className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none transition focus:border-amber-500 focus:ring-4 focus:ring-amber-100"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-bold text-slate-700">
                  Número de participantes
                </label>
                <input
                  type="number"
                  min={2}
                  value={participantCount}
                  onChange={(e) => updateParticipantCount(Number(e.target.value || 2))}
                  className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none transition focus:border-amber-500 focus:ring-4 focus:ring-amber-100"
                />
              </div>

              <div className="rounded-3xl border border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Users className="h-5 w-5 text-amber-700" />
                    <h3 className="text-lg font-black text-slate-900">Participantes</h3>
                  </div>

                  <button
                    type="button"
                    onClick={addParticipant}
                    className="inline-flex items-center gap-2 rounded-2xl bg-white px-4 py-2 text-sm font-bold text-slate-700 ring-1 ring-slate-200 transition hover:scale-[1.02]"
                  >
                    <Plus className="h-4 w-4" />
                    Adicionar
                  </button>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  {participants.map((participant, index) => (
                    <div
                      key={index}
                      className="flex items-center gap-2 rounded-2xl bg-white/90 p-2 shadow-sm ring-1 ring-white"
                    >
                      <input
                        value={participant}
                        onChange={(e) => updateParticipantName(index, e.target.value)}
                        placeholder={`Participante ${index + 1}`}
                        className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-900 outline-none transition focus:border-amber-500"
                      />

                      <button
                        type="button"
                        onClick={() => removeParticipant(index)}
                        disabled={participantCount <= 2}
                        className="rounded-xl border border-slate-200 bg-white p-3 text-slate-600 transition hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-3">
                <button
                  type="button"
                  onClick={handleSaveTournament}
                  disabled={saveLoading}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-950 px-5 py-3 font-black text-white shadow-lg transition hover:-translate-y-0.5 disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  {saveLoading ? "Salvando..." : "Salvar"}
                </button>

                <button
                  type="button"
                  onClick={handleDrawTeams}
                  disabled={drawLoading || !createdTournamentId}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-3 font-black text-white shadow-lg transition hover:-translate-y-0.5 disabled:opacity-50"
                >
                  <Shuffle className="h-4 w-4" />
                  {drawLoading ? "Sorteando..." : "Sortear duplas"}
                </button>

                <button
                  type="button"
                  onClick={handleGenerateBracket}
                  disabled={bracketLoading || teams.length === 0}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 px-5 py-3 font-black text-white shadow-lg transition hover:-translate-y-0.5 disabled:opacity-50"
                >
                  <GitBranch className="h-4 w-4" />
                  {bracketLoading ? "Gerando..." : "Gerar chaveamento"}
                </button>
              </div>

              <div className="grid gap-3 md:grid-cols-3">
                <div className="rounded-2xl bg-slate-100 p-4">
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500">
                    Preenchidos
                  </p>
                  <p className="mt-1 text-2xl font-black text-slate-900">
                    {filledParticipants.length}/{participantCount}
                  </p>
                </div>

                <div className="rounded-2xl bg-slate-100 p-4">
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500">
                    Duplas atuais
                  </p>
                  <p className="mt-1 text-2xl font-black text-slate-900">
                    {teams.length}
                  </p>
                </div>

                <div className="rounded-2xl bg-slate-100 p-4">
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500">
                    Formato
                  </p>
                  <p className="mt-1 text-lg font-black text-slate-900">
                    {participantCount % 2 === 0 ? "Par ✅" : "Ímpar ⚠️"}
                  </p>
                </div>
              </div>

              {message && (
                <div
                  className={`rounded-2xl px-4 py-3 text-sm font-bold ${
                    saveStatus === "success"
                      ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                      : "bg-red-50 text-red-700 ring-1 ring-red-200"
                  }`}
                >
                  {message}
                </div>
              )}
            </div>
          </section>

          <aside className="rounded-[32px] border border-white/70 bg-white/75 p-6 shadow-xl backdrop-blur">
            <div className="mb-5 flex items-center gap-3">
              <div className="rounded-2xl bg-violet-600 p-3 text-white">
                <History className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-2xl font-black text-slate-900">Campeonatos antigos</h2>
                <p className="text-sm text-slate-600">Abra, duplique ou gere novo sorteio.</p>
              </div>
            </div>

            <div className="mb-4 relative">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar campeonato..."
                className="w-full rounded-2xl border border-slate-300 bg-white py-3 pl-11 pr-4 text-slate-900 outline-none transition focus:border-violet-500 focus:ring-4 focus:ring-violet-100"
              />
            </div>

            {loadingOldTournaments ? (
              <div className="rounded-2xl bg-slate-100 p-4 text-sm text-slate-600">
                Carregando campeonatos...
              </div>
            ) : filteredTournaments.length === 0 ? (
              <div className="rounded-2xl bg-slate-100 p-4 text-sm text-slate-600">
                Nenhum campeonato encontrado.
              </div>
            ) : (
              <div className="space-y-4 max-h-[780px] overflow-y-auto pr-1">
                {filteredTournaments.map((tournament) => (
                  <div
                    key={tournament.id}
                    className="overflow-hidden rounded-[28px] border border-slate-200 bg-gradient-to-br from-white via-white to-slate-50 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg"
                  >
                    <button
                      type="button"
                      onClick={() => router.push(`/campeonatos/${tournament.id}`)}
                      className="w-full p-5 text-left"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <div className="mb-2 flex flex-wrap items-center gap-2">
                            <span className={`rounded-full px-3 py-1 text-xs font-black ${getStatusStyles(tournament.status)}`}>
                              {tournament.status}
                            </span>

                            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-black text-slate-700 ring-1 ring-slate-200">
                              {tournament.participant_count} participantes
                            </span>
                          </div>

                          <p className="truncate text-xl font-black text-slate-900">
                            {tournament.name}
                          </p>

                          {tournament.championName && (
                            <div className="mt-3 inline-flex items-center gap-2 rounded-2xl bg-amber-50 px-3 py-2 text-sm font-bold text-amber-800 ring-1 ring-amber-200">
                              <Crown className="h-4 w-4" />
                              Campeão: {tournament.championName}
                            </div>
                          )}

                          <div className="mt-3 inline-flex items-center gap-2 text-xs font-medium text-slate-500">
                            <CalendarDays className="h-3.5 w-3.5" />
                            {formatDate(tournament.created_at)}
                          </div>
                        </div>

                        <div className="rounded-2xl bg-slate-900 p-2 text-white shadow">
                          <ArrowRight className="h-4 w-4" />
                        </div>
                      </div>
                    </button>

                    <div className="grid grid-cols-3 gap-2 border-t border-slate-200 bg-slate-50 p-3">
                      <button
                        type="button"
                        onClick={(event) => handleDuplicateTournament(tournament.id, event)}
                        disabled={duplicatingTournamentId === tournament.id}
                        className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-3 py-3 text-xs font-black text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-100 disabled:opacity-50"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Duplicar
                      </button>

                      <button
                        type="button"
                        onClick={(event) => handleRerollTournament(tournament.id, tournament.name, event)}
                        disabled={rerollingTournamentId === tournament.id}
                        className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-3 py-3 text-xs font-black text-amber-700 ring-1 ring-amber-200 transition hover:bg-amber-50 disabled:opacity-50"
                      >
                        <Swords className="h-3.5 w-3.5" />
                        Novo sorteio
                      </button>

                      <button
                        type="button"
                        onClick={(event) =>
                          handleDeleteTournament(tournament.id, tournament.name, event)
                        }
                        disabled={deletingTournamentId === tournament.id}
                        className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-3 py-3 text-xs font-black text-red-600 ring-1 ring-red-200 transition hover:bg-red-50 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Excluir
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </aside>
        </div>
      </div>
    </main>
  );
}