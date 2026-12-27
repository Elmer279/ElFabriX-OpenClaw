import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Download,
  ListMusic,
  Music2,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { downloadJson } from '../utils/export';

interface Track {
  id: string;
  title: string;
  artist: string;
  mood: string;
  duration: string;
  audioUrl?: string;
}

interface Playlist {
  id: string;
  name: string;
  description: string;
  tracks: Track[];
}

const STORAGE_KEY = 'elfabrix-music-playlists-v1';

const INITIAL_PLAYLISTS: Playlist[] = [
  {
    id: 'pl-focus',
    name: 'Focus & Coding',
    description: 'Deep work instrumental queue for architecture and engineering sessions.',
    tracks: [
      { id: 'tr-1', title: 'Midnight Compile', artist: 'ElFabriX Sessions', mood: 'Lo-Fi', duration: '3:42' },
      { id: 'tr-2', title: 'Quiet Orbit', artist: 'Signal Drift', mood: 'Ambient', duration: '4:18' },
      { id: 'tr-3', title: 'Clean Deployment', artist: 'Mono Pulse', mood: 'Synth', duration: '3:55' },
    ],
  },
  {
    id: 'pl-briefing',
    name: 'Executive Briefing',
    description: 'Calm background tracks for morning planning and reviews.',
    tracks: [
      { id: 'tr-4', title: 'Manila Sunrise', artist: 'Harbor Keys', mood: 'Acoustic', duration: '3:28' },
      { id: 'tr-5', title: 'Steady Momentum', artist: 'Northline Trio', mood: 'Instrumental', duration: '4:06' },
    ],
  },
  {
    id: 'pl-evening',
    name: 'Evening Chill',
    description: 'Unwind playlist after wrapping daily operations.',
    tracks: [
      { id: 'tr-6', title: 'Rain on Glass', artist: 'Still Horizon', mood: 'Chill', duration: '4:31' },
    ],
  },
];

function loadPlaylists(): Playlist[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_PLAYLISTS;
    const parsed = JSON.parse(raw) as Playlist[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_PLAYLISTS;
  } catch {
    return INITIAL_PLAYLISTS;
  }
}

interface ElFabriXMusicPlaylistViewProps {
  onBackToCommandCenter: () => void;
}

export function ElFabriXMusicPlaylistView({
  onBackToCommandCenter,
}: ElFabriXMusicPlaylistViewProps) {
  const [playlists, setPlaylists] = useState<Playlist[]>(() => loadPlaylists());
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string>(
    () => loadPlaylists()[0]?.id ?? 'pl-focus'
  );
  const [search, setSearch] = useState('');
  const [currentTrackId, setCurrentTrackId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [volume, setVolume] = useState(0.8);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const [moodFilter, setMoodFilter] = useState('All');

  // Add playlist / track forms
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [newPlaylistDesc, setNewPlaylistDesc] = useState('');
  const [addTrackOpen, setAddTrackOpen] = useState(false);
  const [trackTitle, setTrackTitle] = useState('');
  const [trackArtist, setTrackArtist] = useState('');
  const [trackMood, setTrackMood] = useState('Focus');
  const [trackDuration, setTrackDuration] = useState('3:30');
  const [trackUrl, setTrackUrl] = useState('');

  // Inline Edit Playlist state
  const [editingPlaylist, setEditingPlaylist] = useState(false);
  const [playlistDraftName, setPlaylistDraftName] = useState('');
  const [playlistDraftDesc, setPlaylistDraftDesc] = useState('');

  // Inline Edit Track state
  const [editingTrackId, setEditingTrackId] = useState<string | null>(null);
  const [trackDraft, setTrackDraft] = useState<{
    title: string;
    artist: string;
    mood: string;
    duration: string;
    audioUrl: string;
  } | null>(null);

  // Inline confirmation states (no window.confirm)
  const [confirmDeleteTrackId, setConfirmDeleteTrackId] = useState<string | null>(null);
  const [confirmDeletePlaylist, setConfirmDeletePlaylist] = useState(false);
  const [confirmClearPlaylist, setConfirmClearPlaylist] = useState(false);
  const [confirmResetDemo, setConfirmResetDemo] = useState(false);

  // Agentic Users' Input — Mood & Focus Queue Builder
  const [moodPrompt, setMoodPrompt] = useState('');
  const [queueSuggestions, setQueueSuggestions] = useState<{
    summary: string;
    matches: Array<{ playlistId: string; playlistName: string; track: Track }>;
  } | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      // Strip ephemeral blob: URLs before persisting to localStorage
      const safe = playlists.map((p) => ({
        ...p,
        tracks: p.tracks.map((t) =>
          t.audioUrl?.startsWith('blob:') ? { ...t, audioUrl: undefined } : t
        ),
      }));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(safe));
    } catch {
      // Ignore storage quota errors
    }
  }, [playlists]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
  }, [volume]);

  const activePlaylist =
    playlists.find((p) => p.id === selectedPlaylistId) ?? playlists[0];

  const currentTrack = useMemo(() => {
    if (!currentTrackId) return null;
    for (const pl of playlists) {
      const found = pl.tracks.find((t) => t.id === currentTrackId);
      if (found) return found;
    }
    return null;
  }, [playlists, currentTrackId]);

  const availableMoods = useMemo(() => {
    const moods = new Set<string>();
    (activePlaylist?.tracks ?? []).forEach((t) => {
      if (t.mood.trim()) moods.add(t.mood.trim());
    });
    return ['All', ...Array.from(moods)];
  }, [activePlaylist]);

  const filteredTracks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = activePlaylist?.tracks ?? [];
    return list.filter((t) => {
      if (moodFilter !== 'All' && t.mood.trim().toLowerCase() !== moodFilter.toLowerCase()) {
        return false;
      }
      if (
        q &&
        !t.title.toLowerCase().includes(q) &&
        !t.artist.toLowerCase().includes(q) &&
        !t.mood.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [activePlaylist, search, moodFilter]);

  const playTrack = (track: Track) => {
    setCurrentTrackId(track.id);
    if (track.audioUrl && audioRef.current) {
      audioRef.current.src = track.audioUrl;
      audioRef.current
        .play()
        .then(() => {
          setIsPlaying(true);
          setStatusNotice(`Playing “${track.title}”.`);
        })
        .catch(() => {
          setIsPlaying(false);
          setStatusNotice('Could not play that audio source.');
        });
    } else {
      audioRef.current?.pause();
      setIsPlaying(true);
      setStatusNotice(
        `Sample track selected: “${track.title}”. Upload an MP3/WAV/OGG file or add an audio URL to play real sound.`
      );
    }
  };

  const togglePlayPause = () => {
    if (!currentTrack) {
      const first = activePlaylist?.tracks[0];
      if (first) playTrack(first);
      return;
    }
    if (isPlaying) {
      audioRef.current?.pause();
      setIsPlaying(false);
    } else if (currentTrack.audioUrl && audioRef.current) {
      audioRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    } else {
      setIsPlaying(true);
    }
  };

  const stepTrack = (dir: 1 | -1) => {
    const list = activePlaylist?.tracks ?? [];
    if (list.length === 0) return;
    if (shuffle && list.length > 1) {
      const pool = list.filter((t) => t.id !== currentTrackId);
      playTrack(pool[Math.floor(Math.random() * pool.length)]);
      return;
    }
    const idx = list.findIndex((t) => t.id === currentTrackId);
    const nextIdx = idx === -1 ? 0 : (idx + dir + list.length) % list.length;
    playTrack(list[nextIdx]);
  };

  const handleCreatePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlaylistName.trim()) return;
    const id = `pl-${Date.now()}`;
    const name = newPlaylistName.trim();
    setPlaylists((prev) => [
      ...prev,
      {
        id,
        name,
        description: newPlaylistDesc.trim() || 'Custom ElFabriX playlist.',
        tracks: [],
      },
    ]);
    setSelectedPlaylistId(id);
    setNewPlaylistName('');
    setNewPlaylistDesc('');
    setMoodFilter('All');
    setStatusNotice(`Created playlist “${name}”.`);
  };

  const handleStartEditPlaylist = () => {
    if (!activePlaylist) return;
    setPlaylistDraftName(activePlaylist.name);
    setPlaylistDraftDesc(activePlaylist.description);
    setEditingPlaylist(true);
    setConfirmDeletePlaylist(false);
    setConfirmClearPlaylist(false);
  };

  const handleSaveEditPlaylist = () => {
    if (!activePlaylist || !playlistDraftName.trim()) return;
    setPlaylists((prev) =>
      prev.map((p) =>
        p.id === activePlaylist.id
          ? {
              ...p,
              name: playlistDraftName.trim(),
              description: playlistDraftDesc.trim() || 'Custom ElFabriX playlist.',
            }
          : p
      )
    );
    setEditingPlaylist(false);
    setStatusNotice(`Updated playlist “${playlistDraftName.trim()}”.`);
  };

  const handleDeleteActivePlaylist = () => {
    if (!activePlaylist || playlists.length <= 1) return;
    const removedName = activePlaylist.name;
    const remaining = playlists.filter((p) => p.id !== activePlaylist.id);
    if (activePlaylist.tracks.some((t) => t.id === currentTrackId)) {
      audioRef.current?.pause();
      setIsPlaying(false);
      setCurrentTrackId(null);
    }
    setPlaylists(remaining);
    setSelectedPlaylistId(remaining[0].id);
    setEditingPlaylist(false);
    setConfirmDeletePlaylist(false);
    setMoodFilter('All');
    setStatusNotice(`Deleted playlist “${removedName}”.`);
  };

  const handleClearActivePlaylist = () => {
    if (!activePlaylist) return;
    if (activePlaylist.tracks.some((t) => t.id === currentTrackId)) {
      audioRef.current?.pause();
      setIsPlaying(false);
      setCurrentTrackId(null);
    }
    setPlaylists((prev) =>
      prev.map((p) => (p.id === activePlaylist.id ? { ...p, tracks: [] } : p))
    );
    setConfirmClearPlaylist(false);
    setEditingTrackId(null);
    setTrackDraft(null);
    setStatusNotice(`Cleared all tracks from “${activePlaylist.name}”.`);
  };

  const handleResetDemoPlaylists = () => {
    audioRef.current?.pause();
    setIsPlaying(false);
    setCurrentTrackId(null);
    setPlaylists(INITIAL_PLAYLISTS);
    setSelectedPlaylistId(INITIAL_PLAYLISTS[0].id);
    setEditingPlaylist(false);
    setEditingTrackId(null);
    setTrackDraft(null);
    setConfirmResetDemo(false);
    setConfirmClearPlaylist(false);
    setConfirmDeletePlaylist(false);
    setConfirmDeleteTrackId(null);
    setMoodFilter('All');
    setSearch('');
    setQueueSuggestions(null);
    setStatusNotice('Reset playlists to initial ElFabriX sample queues.');
  };

  const handleExportJson = () => {
    if (!activePlaylist) return;
    const safePlaylist = {
      ...activePlaylist,
      exportedAt: new Date().toISOString(),
      tracks: activePlaylist.tracks.map((t) =>
        t.audioUrl?.startsWith('blob:') ? { ...t, audioUrl: undefined } : t
      ),
    };
    const slug = activePlaylist.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    downloadJson(`elfabrix-playlist-${slug || 'queue'}.json`, safePlaylist);
    setStatusNotice(`Exported “${activePlaylist.name}” as JSON.`);
  };

  const handleExportM3u = () => {
    if (!activePlaylist) return;
    const lines = ['#EXTM3U'];
    activePlaylist.tracks.forEach((t) => {
      lines.push(`#EXTINF:-1,${t.artist} - ${t.title}`);
      if (t.audioUrl && !t.audioUrl.startsWith('blob:')) {
        lines.push(t.audioUrl);
      } else {
        lines.push(`# sample-track:${t.id}`);
      }
    });
    const blob = new Blob([lines.join('\n')], { type: 'audio/x-mpegurl' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const slug = activePlaylist.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    a.href = url;
    a.download = `elfabrix-playlist-${slug || 'queue'}.m3u`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setStatusNotice(`Exported “${activePlaylist.name}” as M3U.`);
  };

  const runMoodPrompt = (rawPrompt?: string) => {
    const text = (rawPrompt ?? moodPrompt).trim();
    if (!text) return;
    const lower = text.toLowerCase();

    // Create playlist command
    const plMatch = text.match(/^(?:create|new)\s+playlist\s+(.+)$/i);
    if (plMatch) {
      const name = plMatch[1].trim();
      const id = `pl-${Date.now()}`;
      setPlaylists((prev) => [
        ...prev,
        { id, name, description: `Created from mood prompt: “${name}”.`, tracks: [] },
      ]);
      setSelectedPlaylistId(id);
      setQueueSuggestions({
        summary: `Created new playlist “${name}”.`,
        matches: [],
      });
      setStatusNotice(`Created playlist “${name}”.`);
      setMoodPrompt('');
      return;
    }

    // Add track command: "add track Title by Artist 3:45"
    const trMatch = text.match(/^add\s+track\s+([^]+?)(?:\s+by\s+([^0-9]+?))?(?:\s+(\d+:\d{2}))?$/i);
    if (trMatch && activePlaylist) {
      const title = trMatch[1].trim();
      const artist = trMatch[2]?.trim() || 'ElFabriX Sessions';
      const duration = trMatch[3]?.trim() || '3:30';
      const created: Track = {
        id: `tr-${Date.now()}`,
        title,
        artist,
        mood: 'Focus',
        duration,
      };
      setPlaylists((prev) =>
        prev.map((p) =>
          p.id === activePlaylist.id ? { ...p, tracks: [...p.tracks, created] } : p
        )
      );
      setQueueSuggestions({
        summary: `Added “${title}” by ${artist} (${duration}) to ${activePlaylist.name}.`,
        matches: [{ playlistId: activePlaylist.id, playlistName: activePlaylist.name, track: created }],
      });
      setStatusNotice(`Added “${title}” to ${activePlaylist.name}.`);
      setMoodPrompt('');
      return;
    }

    // Smart keyword match across all playlists
    const tokens = lower.split(/[^a-z0-9]+/).filter((w) => w.length >= 2);
    const synonymMap: Record<string, string[]> = {
      coding: ['lo-fi', 'ambient', 'synth', 'focus', 'instrumental', 'compile', 'deployment'],
      calm: ['ambient', 'chill', 'acoustic', 'rain', 'quiet', 'sunrise'],
      morning: ['sunrise', 'acoustic', 'briefing', 'steady', 'momentum'],
      evening: ['chill', 'rain', 'horizon', 'quiet'],
      work: ['focus', 'steady', 'momentum', 'instrumental', 'synth'],
    };
    const expanded = new Set(tokens);
    tokens.forEach((tok) => {
      (synonymMap[tok] ?? []).forEach((syn) => expanded.add(syn));
    });

    const matches: Array<{ playlistId: string; playlistName: string; track: Track }> = [];
    playlists.forEach((pl) => {
      pl.tracks.forEach((track) => {
        const hay = `${pl.name} ${pl.description} ${track.title} ${track.artist} ${track.mood}`.toLowerCase();
        if (Array.from(expanded).some((kw) => hay.includes(kw))) {
          matches.push({ playlistId: pl.id, playlistName: pl.name, track });
        }
      });
    });

    setQueueSuggestions({
      summary:
        matches.length > 0
          ? `Found ${matches.length} matching ${matches.length === 1 ? 'track' : 'tracks'} for “${text}”.`
          : `No existing tracks matched “${text}”. Try “Add track ${text} by Signal Drift 3:40” or “Create playlist ${text}”.`,
      matches,
    });
    setMoodPrompt('');
  };

  const handleAddTrack = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackTitle.trim() || !activePlaylist) return;
    const created: Track = {
      id: `tr-${Date.now()}`,
      title: trackTitle.trim(),
      artist: trackArtist.trim() || 'Unknown Artist',
      mood: trackMood.trim() || 'General',
      duration: trackDuration.trim() || '—',
      ...(trackUrl.trim() ? { audioUrl: trackUrl.trim() } : {}),
    };
    setPlaylists((prev) =>
      prev.map((p) =>
        p.id === activePlaylist.id ? { ...p, tracks: [...p.tracks, created] } : p
      )
    );
    setTrackTitle('');
    setTrackArtist('');
    setTrackUrl('');
    setAddTrackOpen(false);
  };

  const handleUploadLocalAudio = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (!files.length || !activePlaylist) return;
    const added: Track[] = files.map((file) => ({
      id: `tr-${Date.now()}-${Math.floor(Math.random() * 9999)}`,
      title: file.name.replace(/\.[^.]+$/, ''),
      artist: 'Local Audio File',
      mood: 'Uploaded',
      duration: 'Local',
      audioUrl: URL.createObjectURL(file),
    }));
    setPlaylists((prev) =>
      prev.map((p) =>
        p.id === activePlaylist.id ? { ...p, tracks: [...p.tracks, ...added] } : p
      )
    );
    setStatusNotice(`Added ${added.length} local audio file${added.length > 1 ? 's' : ''} to ${activePlaylist.name}.`);
    e.target.value = '';
  };

  const moveTrack = (trackId: string, dir: -1 | 1) => {
    if (!activePlaylist) return;
    setPlaylists((prev) =>
      prev.map((p) => {
        if (p.id !== activePlaylist.id) return p;
        const idx = p.tracks.findIndex((t) => t.id === trackId);
        const target = idx + dir;
        if (idx === -1 || target < 0 || target >= p.tracks.length) return p;
        const next = [...p.tracks];
        const [moved] = next.splice(idx, 1);
        next.splice(target, 0, moved);
        return { ...p, tracks: next };
      })
    );
  };

  const handleStartEditTrack = (track: Track) => {
    setConfirmDeleteTrackId(null);
    setEditingTrackId(track.id);
    setTrackDraft({
      title: track.title,
      artist: track.artist,
      mood: track.mood,
      duration: track.duration,
      audioUrl: track.audioUrl ?? '',
    });
  };

  const handleSaveEditTrack = (trackId: string) => {
    if (!activePlaylist || !trackDraft || !trackDraft.title.trim()) return;
    setPlaylists((prev) =>
      prev.map((p) =>
        p.id === activePlaylist.id
          ? {
              ...p,
              tracks: p.tracks.map((t) =>
                t.id === trackId
                  ? {
                      ...t,
                      title: trackDraft.title.trim(),
                      artist: trackDraft.artist.trim() || 'Unknown Artist',
                      mood: trackDraft.mood.trim() || 'General',
                      duration: trackDraft.duration.trim() || '—',
                      ...(trackDraft.audioUrl.trim() ? { audioUrl: trackDraft.audioUrl.trim() } : { audioUrl: undefined }),
                    }
                  : t
              ),
            }
          : p
      )
    );
    setStatusNotice(`Saved track “${trackDraft.title.trim()}”.`);
    setEditingTrackId(null);
    setTrackDraft(null);
  };

  const deleteTrack = (trackId: string) => {
    if (!activePlaylist) return;
    const target = activePlaylist.tracks.find((t) => t.id === trackId);
    if (currentTrackId === trackId) {
      audioRef.current?.pause();
      setIsPlaying(false);
      setCurrentTrackId(null);
    }
    setPlaylists((prev) =>
      prev.map((p) =>
        p.id === activePlaylist.id
          ? { ...p, tracks: p.tracks.filter((t) => t.id !== trackId) }
          : p
      )
    );
    setConfirmDeleteTrackId(null);
    if (editingTrackId === trackId) {
      setEditingTrackId(null);
      setTrackDraft(null);
    }
    if (target) {
      setStatusNotice(`Removed “${target.title}” from ${activePlaylist.name}.`);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-800 bg-[#0B1220] text-[#E5E7EB] p-4 sm:p-6 space-y-5">
      <audio
        ref={audioRef}
        onEnded={() => stepTrack(1)}
        className="hidden"
      />

      {/* Header */}
      <header className="rounded-2xl border border-slate-700/60 bg-[#141E33] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={onBackToCommandCenter}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#22D3EE] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to ElFabriX Command Center</span>
          </button>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Music Playlist</h1>
          <p className="text-xs font-mono text-slate-400">
            <span>{playlists.length} playlists</span>
            <span aria-hidden="true"> · </span>
            <span>{playlists.reduce((acc, p) => acc + p.tracks.length, 0)} tracks</span>
            <span aria-hidden="true"> · </span>
            <span>Upload local audio or add stream URLs</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            multiple
            onChange={handleUploadLocalAudio}
            className="hidden"
          />
          <button
            type="button"
            onClick={handleExportJson}
            disabled={!activePlaylist}
            className="px-3 py-2 rounded-xl border border-slate-700 bg-[#0B1220] text-xs font-medium hover:border-[#22D3EE] inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            JSON
          </button>
          <button
            type="button"
            onClick={handleExportM3u}
            disabled={!activePlaylist}
            className="px-3 py-2 rounded-xl border border-slate-700 bg-[#0B1220] text-xs font-medium hover:border-[#22D3EE] inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            M3U
          </button>
          {confirmResetDemo ? (
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/10 px-2.5 py-1.5 text-xs">
              <span className="text-rose-200">Reset demo?</span>
              <button
                type="button"
                onClick={handleResetDemoPlaylists}
                className="px-2 py-0.5 rounded bg-rose-500 text-white font-semibold"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmResetDemo(false)}
                className="px-2 py-0.5 rounded border border-slate-600 text-slate-300"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmResetDemo(true)}
              className="px-3 py-2 rounded-xl border border-slate-700 bg-[#0B1220] text-xs font-medium hover:border-slate-500 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          )}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-3.5 py-2 rounded-xl border border-slate-700 bg-[#0B1220] text-xs font-medium hover:border-[#22D3EE] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload Audio
          </button>
          <button
            type="button"
            onClick={() => setAddTrackOpen((v) => !v)}
            className="px-4 py-2 rounded-xl bg-[#22D3EE] text-slate-950 text-xs font-semibold hover:brightness-110 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {addTrackOpen ? 'Close Form' : 'Add Track'}
          </button>
        </div>
      </header>

      {/* Users' Input — Mood & Focus Queue Builder */}
      <section className="rounded-2xl border border-slate-700/60 bg-[#141E33] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#22D3EE]" />
            Users&apos; Input — Mood &amp; Queue Builder
          </h2>
          <span className="font-mono text-[11px] text-slate-400">
            Filter by mood · Create playlist · Quick-add track
          </span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runMoodPrompt();
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <input
            type="text"
            value={moodPrompt}
            onChange={(e) => setMoodPrompt(e.target.value)}
            placeholder="Try: “calm coding focus”, “Create playlist Late Night Synth”, or “Add track Horizon by Nova Pulse 4:10”"
            className="flex-1 h-10 rounded-lg bg-[#0B1220] border border-slate-700 px-3 text-xs focus:outline-none focus:border-[#22D3EE]"
          />
          <button
            type="submit"
            className="px-4 h-10 rounded-lg bg-[#22D3EE] text-slate-950 text-xs font-semibold hover:brightness-110 whitespace-nowrap"
          >
            Build Queue
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          {[
            'calm coding focus',
            'morning briefing',
            'evening chill',
            'Create playlist Deep Work Synth',
          ].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => runMoodPrompt(preset)}
              className="px-2.5 py-1 rounded-lg bg-[#0B1220] border border-slate-700/80 text-slate-300 hover:border-[#22D3EE] hover:text-white"
            >
              {preset}
            </button>
          ))}
        </div>

        {queueSuggestions && (
          <div className="rounded-xl bg-[#0B1220] border border-slate-700/70 p-3.5 text-xs space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-[#22D3EE]">{queueSuggestions.summary}</p>
              <button
                type="button"
                onClick={() => setQueueSuggestions(null)}
                aria-label="Dismiss suggestions"
                className="text-slate-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {queueSuggestions.matches.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {queueSuggestions.matches.map((m) => (
                  <button
                    key={`${m.playlistId}-${m.track.id}`}
                    type="button"
                    onClick={() => {
                      setSelectedPlaylistId(m.playlistId);
                      playTrack(m.track);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#141E33] border border-slate-700 text-slate-200 hover:border-[#22D3EE]"
                  >
                    <Play className="w-3 h-3 text-[#22D3EE]" />
                    <span className="font-medium">{m.track.title}</span>
                    <span className="text-slate-400">· {m.playlistName}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Main Grid: Playlists & Tracks */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Playlists List */}
        <aside className="lg:col-span-4 rounded-2xl border border-slate-700/60 bg-[#141E33] p-4 space-y-3">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <ListMusic className="w-4 h-4 text-[#22D3EE]" />
            Playlists
          </h2>

          <div className="space-y-1.5">
            {playlists.map((pl) => {
              const active = pl.id === activePlaylist?.id;
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => {
                    setSelectedPlaylistId(pl.id);
                    setEditingPlaylist(false);
                    setEditingTrackId(null);
                    setTrackDraft(null);
                    setConfirmDeletePlaylist(false);
                    setConfirmClearPlaylist(false);
                    setConfirmDeleteTrackId(null);
                    setMoodFilter('All');
                  }}
                  className={`w-full text-left rounded-xl p-3 border transition-colors ${
                    active
                      ? 'bg-[#22D3EE]/12 border-[#22D3EE]/60'
                      : 'bg-[#0B1220] border-slate-700/60 hover:border-slate-500'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white truncate">{pl.name}</span>
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                      {pl.tracks.length}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 truncate mt-0.5">{pl.description}</p>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleCreatePlaylist} className="pt-2 border-t border-slate-700/60 space-y-2">
            <input
              type="text"
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              placeholder="New playlist name..."
              className="w-full h-9 rounded-lg bg-[#0B1220] border border-slate-700 px-3 text-xs focus:outline-none focus:border-[#22D3EE]"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={newPlaylistDesc}
                onChange={(e) => setNewPlaylistDesc(e.target.value)}
                placeholder="Description (optional)"
                className="flex-1 h-9 rounded-lg bg-[#0B1220] border border-slate-700 px-3 text-xs focus:outline-none focus:border-[#22D3EE]"
              />
              <button
                type="submit"
                disabled={!newPlaylistName.trim()}
                className="px-3.5 h-9 rounded-lg bg-[#22D3EE] text-slate-950 text-xs font-semibold disabled:opacity-40"
              >
                Add
              </button>
            </div>
          </form>
        </aside>

        {/* Track List */}
        <section className="lg:col-span-8 rounded-2xl border border-slate-700/60 bg-[#141E33] p-5 space-y-4">
          {editingPlaylist ? (
            <div className="rounded-xl bg-[#0B1220] border border-slate-600 p-3.5 space-y-2.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={playlistDraftName}
                  onChange={(e) => setPlaylistDraftName(e.target.value)}
                  placeholder="Playlist name"
                  className="h-9 rounded-lg bg-[#141E33] border border-slate-600 px-3 focus:outline-none focus:border-[#22D3EE]"
                />
                <input
                  type="text"
                  value={playlistDraftDesc}
                  onChange={(e) => setPlaylistDraftDesc(e.target.value)}
                  placeholder="Playlist description"
                  className="h-9 rounded-lg bg-[#141E33] border border-slate-600 px-3 focus:outline-none focus:border-[#22D3EE]"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveEditPlaylist}
                  disabled={!playlistDraftName.trim()}
                  className="px-3.5 h-8 rounded-lg bg-[#22D3EE] text-slate-950 font-semibold disabled:opacity-40"
                >
                  Save Playlist
                </button>
                <button
                  type="button"
                  onClick={() => setEditingPlaylist(false)}
                  className="px-3 h-8 rounded-lg border border-slate-600 text-slate-300"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base font-semibold">{activePlaylist?.name}</h2>
                <p className="text-xs text-slate-400">{activePlaylist?.description}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleStartEditPlaylist}
                  className="px-2.5 py-1.5 rounded-lg bg-[#0B1220] border border-slate-700 text-[11px] font-medium hover:border-[#22D3EE] inline-flex items-center gap-1"
                >
                  <Pencil className="w-3 h-3" />
                  Edit Playlist
                </button>
                {activePlaylist && activePlaylist.tracks.length > 0 && (
                  confirmClearPlaylist ? (
                    <div className="inline-flex items-center gap-1 text-[11px]">
                      <button
                        type="button"
                        onClick={handleClearActivePlaylist}
                        className="px-2 py-1.5 rounded-lg bg-rose-500 text-white font-semibold"
                      >
                        Confirm Clear
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearPlaylist(false)}
                        className="px-2 py-1.5 rounded-lg border border-slate-600 text-slate-300"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmClearPlaylist(true);
                        setConfirmDeletePlaylist(false);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-[#0B1220] border border-slate-700 text-[11px] font-medium text-slate-300 hover:border-rose-400/50 hover:text-rose-300"
                    >
                      Clear
                    </button>
                  )
                )}
                {playlists.length > 1 && (
                  confirmDeletePlaylist ? (
                    <div className="inline-flex items-center gap-1 text-[11px]">
                      <button
                        type="button"
                        onClick={handleDeleteActivePlaylist}
                        className="px-2 py-1.5 rounded-lg bg-rose-500 text-white font-semibold"
                      >
                        Delete Playlist
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeletePlaylist(false)}
                        className="px-2 py-1.5 rounded-lg border border-slate-600 text-slate-300"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeletePlaylist(true);
                        setConfirmClearPlaylist(false);
                      }}
                      aria-label={`Delete playlist ${activePlaylist?.name ?? ''}`}
                      className="p-1.5 rounded-lg bg-[#0B1220] border border-slate-700 text-slate-400 hover:text-rose-300 hover:border-rose-400/50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )
                )}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tracks..."
                className="h-9 pl-8 pr-3 rounded-lg bg-[#0B1220] border border-slate-700 text-xs w-full focus:outline-none focus:border-[#22D3EE]"
              />
            </div>
            <select
              value={moodFilter}
              onChange={(e) => setMoodFilter(e.target.value)}
              aria-label="Filter tracks by mood"
              className="h-9 rounded-lg bg-[#0B1220] border border-slate-700 px-3 text-xs focus:outline-none focus:border-[#22D3EE]"
            >
              {availableMoods.map((mood) => (
                <option key={mood} value={mood}>
                  {mood === 'All' ? 'All moods' : mood}
                </option>
              ))}
            </select>
          </div>

          {addTrackOpen && (
            <form
              onSubmit={handleAddTrack}
              className="rounded-xl bg-[#0B1220] border border-slate-700/70 p-4 space-y-2.5 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  required
                  type="text"
                  value={trackTitle}
                  onChange={(e) => setTrackTitle(e.target.value)}
                  placeholder="Track title"
                  className="h-9 rounded-lg bg-[#141E33] border border-slate-700 px-3 focus:outline-none focus:border-[#22D3EE]"
                />
                <input
                  type="text"
                  value={trackArtist}
                  onChange={(e) => setTrackArtist(e.target.value)}
                  placeholder="Artist"
                  className="h-9 rounded-lg bg-[#141E33] border border-slate-700 px-3 focus:outline-none focus:border-[#22D3EE]"
                />
                <input
                  type="text"
                  value={trackMood}
                  onChange={(e) => setTrackMood(e.target.value)}
                  placeholder="Mood / genre"
                  className="h-9 rounded-lg bg-[#141E33] border border-slate-700 px-3 focus:outline-none focus:border-[#22D3EE]"
                />
                <input
                  type="text"
                  value={trackDuration}
                  onChange={(e) => setTrackDuration(e.target.value)}
                  placeholder="Duration (e.g., 3:45)"
                  className="h-9 rounded-lg bg-[#141E33] border border-slate-700 px-3 font-mono focus:outline-none focus:border-[#22D3EE]"
                />
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="url"
                  value={trackUrl}
                  onChange={(e) => setTrackUrl(e.target.value)}
                  placeholder="Optional direct audio URL (.mp3/.wav/.ogg)"
                  className="flex-1 h-9 rounded-lg bg-[#141E33] border border-slate-700 px-3 focus:outline-none focus:border-[#22D3EE]"
                />
                <button
                  type="submit"
                  className="px-4 h-9 rounded-lg bg-[#22D3EE] text-slate-950 font-semibold hover:brightness-110"
                >
                  Save Track
                </button>
              </div>
            </form>
          )}

          {statusNotice && (
            <p className="text-[11.5px] font-mono text-[#22D3EE]">{statusNotice}</p>
          )}

          <div className="divide-y divide-slate-700/60">
            {filteredTracks.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">
                No tracks yet. Click “Add Track” or “Upload Audio” to build this playlist.
              </p>
            ) : (
              filteredTracks.map((track, idx) => {
                const active = currentTrackId === track.id;
                const isEditing = editingTrackId === track.id && trackDraft !== null;
                const confirmingDelete = confirmDeleteTrackId === track.id;

                if (isEditing && trackDraft) {
                  return (
                    <div key={track.id} className="py-3.5 space-y-2 text-xs">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                        <input
                          type="text"
                          value={trackDraft.title}
                          onChange={(e) => setTrackDraft({ ...trackDraft, title: e.target.value })}
                          placeholder="Track title"
                          className="h-9 rounded-lg bg-[#0B1220] border border-slate-600 px-3 focus:outline-none focus:border-[#22D3EE]"
                        />
                        <input
                          type="text"
                          value={trackDraft.artist}
                          onChange={(e) => setTrackDraft({ ...trackDraft, artist: e.target.value })}
                          placeholder="Artist"
                          className="h-9 rounded-lg bg-[#0B1220] border border-slate-600 px-3 focus:outline-none focus:border-[#22D3EE]"
                        />
                        <input
                          type="text"
                          value={trackDraft.mood}
                          onChange={(e) => setTrackDraft({ ...trackDraft, mood: e.target.value })}
                          placeholder="Mood"
                          className="h-9 rounded-lg bg-[#0B1220] border border-slate-600 px-3 focus:outline-none focus:border-[#22D3EE]"
                        />
                        <input
                          type="text"
                          value={trackDraft.duration}
                          onChange={(e) =>
                            setTrackDraft({ ...trackDraft, duration: e.target.value })
                          }
                          placeholder="Duration"
                          className="h-9 rounded-lg bg-[#0B1220] border border-slate-600 px-3 font-mono focus:outline-none focus:border-[#22D3EE]"
                        />
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="url"
                          value={trackDraft.audioUrl}
                          onChange={(e) =>
                            setTrackDraft({ ...trackDraft, audioUrl: e.target.value })
                          }
                          placeholder="Optional direct audio URL"
                          className="flex-1 h-9 rounded-lg bg-[#0B1220] border border-slate-600 px-3 focus:outline-none focus:border-[#22D3EE]"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveEditTrack(track.id)}
                          disabled={!trackDraft.title.trim()}
                          className="px-4 h-9 rounded-lg bg-[#22D3EE] text-slate-950 font-semibold disabled:opacity-40"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTrackId(null);
                            setTrackDraft(null);
                          }}
                          className="px-3 h-9 rounded-lg border border-slate-600 text-slate-300"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={track.id}
                    className={`py-3 flex flex-wrap items-center justify-between gap-3 text-xs ${
                      active ? 'text-[#22D3EE]' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => (active && isPlaying ? togglePlayPause() : playTrack(track))}
                        aria-label={active && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                          active
                            ? 'bg-[#22D3EE] border-[#22D3EE] text-slate-950'
                            : 'bg-[#0B1220] border-slate-700 text-slate-200 hover:border-[#22D3EE]'
                        }`}
                      >
                        {active && isPlaying ? (
                          <Pause className="w-3.5 h-3.5" />
                        ) : (
                          <Play className="w-3.5 h-3.5 ml-0.5" />
                        )}
                      </button>
                      <div className="min-w-0">
                        <p className="font-semibold truncate">{track.title}</p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {track.artist} · {track.mood}
                          {track.audioUrl ? ' · Playable' : ' · Sample'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums mr-1">
                        {track.duration}
                      </span>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveTrack(track.id, -1)}
                        aria-label={`Move ${track.title} up`}
                        className="p-1.5 rounded bg-[#0B1220] border border-slate-700 text-slate-400 hover:text-white disabled:opacity-30"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === filteredTracks.length - 1}
                        onClick={() => moveTrack(track.id, 1)}
                        aria-label={`Move ${track.title} down`}
                        className="p-1.5 rounded bg-[#0B1220] border border-slate-700 text-slate-400 hover:text-white disabled:opacity-30"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStartEditTrack(track)}
                        aria-label={`Edit ${track.title}`}
                        className="p-1.5 rounded bg-[#0B1220] border border-slate-700 text-slate-400 hover:text-[#22D3EE]"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      {confirmingDelete ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => deleteTrack(track.id)}
                            className="px-2 py-1 rounded bg-rose-500 text-white text-[11px] font-semibold"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteTrackId(null)}
                            className="px-2 py-1 rounded border border-slate-600 text-slate-300 text-[11px]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteTrackId(track.id)}
                          aria-label={`Delete ${track.title}`}
                          className="p-1.5 rounded bg-[#0B1220] border border-slate-700 text-slate-400 hover:text-rose-300"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Compact Now Playing Bar */}
      <footer className="rounded-2xl border border-slate-700/60 bg-[#141E33] px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[#0B1220] border border-cyan-400/30 flex items-center justify-center shrink-0">
            <Music2 className="w-4 h-4 text-[#22D3EE]" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold truncate">
              {currentTrack ? currentTrack.title : 'Nothing playing'}
            </p>
            <p className="text-[11px] text-slate-400 truncate">
              {currentTrack ? `${currentTrack.artist} · ${activePlaylist?.name}` : 'Select a track to start'}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setShuffle((s) => !s)}
            aria-label="Toggle shuffle"
            className={`p-2 rounded-lg border ${
              shuffle
                ? 'border-[#22D3EE] text-[#22D3EE]'
                : 'border-slate-700 text-slate-400 hover:text-white'
            }`}
          >
            <Shuffle className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => stepTrack(-1)}
            aria-label="Previous track"
            className="p-2 rounded-lg border border-slate-700 text-slate-200 hover:border-[#22D3EE]"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={togglePlayPause}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="w-9 h-9 rounded-full bg-[#22D3EE] text-slate-950 flex items-center justify-center hover:brightness-110"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={() => stepTrack(1)}
            aria-label="Next track"
            className="p-2 rounded-lg border border-slate-700 text-slate-200 hover:border-[#22D3EE]"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <Volume2 className="w-4 h-4" />
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            aria-label="Volume"
            className="w-24 accent-[#22D3EE]"
          />
        </div>
      </footer>
    </div>
  );
}
