import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCheck,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Headphones,
  HelpCircle,
  Layers,
  LayoutPanelTop,
  Loader2,
  Network,
  Paperclip,
  Plus,
  Presentation,
  Save,
  Send,
  Sparkles,
  Table2,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import {
  buildChatAttachmentFromFile,
  CHAT_ATTACHMENT_ACCEPT,
  CHAT_ATTACHMENT_KIND_LABEL,
  type ChatAttachment,
} from '../utils/chatAttachment';

interface NotebookEntry {
  id: string;
  title: string;
  url: string;
  summary: string;
  addedAt: string;
}

interface McpNotebookLmViewProps {
  onBack: () => void;
  onToast?: (message: string) => void;
}

const LOCAL_NOTEBOOKS_KEY = 'elfabrix-mcp-notebooklm-notebooks-v1';
const LOCAL_MCP_CONFIG_KEY = 'elfabrix-mcp-notebooklm-config-v1';
const LOCAL_DRIVE_TARGET_KEY = 'elfabrix-mcp-notebooklm-drive-target-v1';
const LOCAL_STUDIO_OUTPUTS_KEY = 'elfabrix-mcp-notebooklm-studio-v1';
const DEFAULT_DRIVE_TARGET_URL =
  'https://drive.google.com/drive/folders/152JJTSQ1432FiBX6zuf8Zi-fWekKt_gP?usp=drive_link';
const STUDIO_DRIVE_FOLDER_URL =
  'https://drive.google.com/drive/folders/152JJTSQ1432FiBX6zuf8Zi-fWekKt_gP';

type StudioToolId =
  | 'audio-overview'
  | 'video-overview'
  | 'mind-map'
  | 'reports'
  | 'flashcards'
  | 'quiz'
  | 'infographic'
  | 'slide-deck'
  | 'data-table';

interface StudioToolDef {
  id: StudioToolId;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  tileClass: string;
  promptTemplate: string;
}

interface StudioOutputRecord {
  id: string;
  toolId: StudioToolId;
  label: string;
  content: string;
  createdAt: string;
}

const STUDIO_TOOLS: StudioToolDef[] = [
  {
    id: 'audio-overview',
    label: 'Audio Overview',
    subtitle: '2-host podcast script',
    icon: Headphones,
    tileClass: 'text-sky-300 bg-sky-500/10 border-sky-400/25 hover:border-sky-400/60',
    promptTemplate:
      'Create an engaging two-host Audio Overview podcast dialogue (Host A and Host B) discussing the key insights, surprises, and practical takeaways from the sources.',
  },
  {
    id: 'video-overview',
    label: 'Video Overview',
    subtitle: 'Scene-by-scene script',
    icon: Video,
    tileClass: 'text-emerald-300 bg-emerald-500/10 border-emerald-400/25 hover:border-emerald-400/60',
    promptTemplate:
      'Create a concise Video Overview script broken into numbered scenes with [Visual Cue] and [Narration] lines summarizing the core message of the sources.',
  },
  {
    id: 'mind-map',
    label: 'Mind Map',
    subtitle: 'Branching topic tree',
    icon: Network,
    tileClass: 'text-violet-300 bg-violet-500/10 border-violet-400/25 hover:border-violet-400/60',
    promptTemplate:
      'Build a structured hierarchical Mind Map outline using indented branches (Root → Main Topics → Subtopics → Key Facts) covering all concepts in the sources.',
  },
  {
    id: 'reports',
    label: 'Reports',
    subtitle: 'Briefing & study guide',
    icon: FileCheck,
    tileClass: 'text-amber-300 bg-amber-500/10 border-amber-400/25 hover:border-amber-400/60',
    promptTemplate:
      'Write a polished Briefing Report with: Executive Summary, Key Themes, Important Details, Risks/Open Questions, and Recommended Next Steps.',
  },
  {
    id: 'flashcards',
    label: 'Flashcards',
    subtitle: 'Q&A study cards',
    icon: Layers,
    tileClass: 'text-rose-300 bg-rose-500/10 border-rose-400/25 hover:border-rose-400/60',
    promptTemplate:
      'Generate 8 concise study Flashcards formatted clearly as Card 1..8 with "Front (Question):" and "Back (Answer):".',
  },
  {
    id: 'quiz',
    label: 'Quiz',
    subtitle: 'Practice questions',
    icon: HelpCircle,
    tileClass: 'text-cyan-300 bg-cyan-500/10 border-cyan-400/25 hover:border-cyan-400/60',
    promptTemplate:
      'Create a 6-question multiple-choice Quiz (A, B, C, D) based on the sources, followed by a clearly labeled Answer Key with brief explanations.',
  },
  {
    id: 'infographic',
    label: 'Infographic',
    subtitle: 'Visual layout brief',
    icon: LayoutPanelTop,
    tileClass: 'text-fuchsia-300 bg-fuchsia-500/10 border-fuchsia-400/25 hover:border-fuchsia-400/60',
    promptTemplate:
      'Design a structured Infographic blueprint with a Headline, Subheadline, 3–5 Hero Stats/Metrics, Section Blocks with short visual icons/ideas, and a Call-to-Action footer.',
  },
  {
    id: 'slide-deck',
    label: 'Slide Deck',
    subtitle: 'Presentation outline',
    icon: Presentation,
    tileClass: 'text-indigo-300 bg-indigo-500/10 border-indigo-400/25 hover:border-indigo-400/60',
    promptTemplate:
      'Generate an 8-slide Slide Deck outline. For each slide include: Slide Title, 3–4 crisp bullets, and concise Speaker Notes.',
  },
  {
    id: 'data-table',
    label: 'Data Table',
    subtitle: 'Structured Markdown grid',
    icon: Table2,
    tileClass: 'text-teal-300 bg-teal-500/10 border-teal-400/25 hover:border-teal-400/60',
    promptTemplate:
      'Extract the most important facts, entities, dates, metrics, or action items from the sources into a clean Markdown Data Table with clear column headers.',
  },
];

interface StoredMcpConfig {
  serverName: string;
  command: string;
  args: string;
  endpointUrl: string;
}

const DEFAULT_CONFIG: StoredMcpConfig = {
  serverName: 'notebooklm',
  command: 'npx',
  args: '-y notebooklm-mcp@latest',
  endpointUrl: '',
};

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveLocal<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

function safeHttpsUrl(raw: string): string {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

export function McpNotebookLmView({ onBack, onToast }: McpNotebookLmViewProps) {
  const [config, setConfig] = useState<StoredMcpConfig>(() =>
    readLocal<StoredMcpConfig>(LOCAL_MCP_CONFIG_KEY, DEFAULT_CONFIG)
  );
  const [copiedJson, setCopiedJson] = useState(false);

  const [notebooks, setNotebooks] = useState<NotebookEntry[]>(() =>
    readLocal<NotebookEntry[]>(LOCAL_NOTEBOOKS_KEY, [])
  );
  const [nbTitle, setNbTitle] = useState('');
  const [nbUrl, setNbUrl] = useState('');
  const [nbSummary, setNbSummary] = useState('');
  const [nbError, setNbError] = useState<string | null>(null);

  const [sources, setSources] = useState<ChatAttachment[]>([]);
  const [attaching, setAttaching] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [answer, setAnswer] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [targetFolderUrl, setTargetFolderUrl] = useState<string>(() =>
    readLocal<string>(LOCAL_DRIVE_TARGET_KEY, DEFAULT_DRIVE_TARGET_URL)
  );
  const [saveNotice, setSaveNotice] = useState<{ fileName: string; folderUrl: string } | null>(null);
  const [studioOutputs, setStudioOutputs] = useState<StudioOutputRecord[]>(() =>
    readLocal<StudioOutputRecord[]>(LOCAL_STUDIO_OUTPUTS_KEY, [])
  );
  const [generatingStudioId, setGeneratingStudioId] = useState<StudioToolId | null>(null);
  const [activeStudioId, setActiveStudioId] = useState<string | null>(null);
  const [copiedOutputId, setCopiedOutputId] = useState<string | null>(null);
  const [studioError, setStudioError] = useState<string | null>(null);
  const [studioSaveNotice, setStudioSaveNotice] = useState<{
    fileName: string;
    folderUrl: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const mcpJsonString = useMemo(() => {
    const serverKey = (config.serverName.trim() || 'notebooklm').replace(/[^a-zA-Z0-9_-]/g, '-');
    const cleanUrl = safeHttpsUrl(config.endpointUrl);
    if (cleanUrl) {
      return JSON.stringify(
        {
          mcpServers: {
            [serverKey]: {
              url: cleanUrl,
            },
          },
        },
        null,
        2
      );
    }
    const argList = config.args
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    return JSON.stringify(
      {
        mcpServers: {
          [serverKey]: {
            command: config.command.trim() || 'npx',
            args: argList,
          },
        },
      },
      null,
      2
    );
  }, [config]);

  const handleConfigChange = (patch: Partial<StoredMcpConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...patch };
      saveLocal(LOCAL_MCP_CONFIG_KEY, next);
      return next;
    });
  };

  const handleCopyJson = () => {
    navigator.clipboard?.writeText(mcpJsonString).catch(() => undefined);
    setCopiedJson(true);
    onToast?.('Copied MCP JSON configuration.');
    window.setTimeout(() => setCopiedJson(false), 1600);
  };

  const handleAddNotebook = (e: React.FormEvent) => {
    e.preventDefault();
    setNbError(null);
    const title = nbTitle.trim();
    if (!title) {
      setNbError('Enter a notebook title.');
      return;
    }
    const cleanUrl = nbUrl.trim() ? safeHttpsUrl(nbUrl) : '';
    if (nbUrl.trim() && !cleanUrl) {
      setNbError('Notebook URL must start with https://');
      return;
    }

    const entry: NotebookEntry = {
      id: `nb-${Date.now()}`,
      title: title.slice(0, 120),
      url: cleanUrl,
      summary: nbSummary.trim().slice(0, 400),
      addedAt: new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
    };
    const next = [entry, ...notebooks];
    setNotebooks(next);
    saveLocal(LOCAL_NOTEBOOKS_KEY, next);
    setNbTitle('');
    setNbUrl('');
    setNbSummary('');
    onToast?.(`Added "${entry.title}" to Notebook LM.`);
  };

  const handleDeleteNotebook = (id: string) => {
    const next = notebooks.filter((item) => item.id !== id);
    setNotebooks(next);
    saveLocal(LOCAL_NOTEBOOKS_KEY, next);
  };

  const handleAttachFiles = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const list = event.target.files;
    if (!list || list.length === 0) return;
    const files = Array.from(list).slice(0, 5);
    event.target.value = '';
    setAttaching(true);
    setAskError(null);
    try {
      const parsed: ChatAttachment[] = [];
      for (const file of files) {
        parsed.push(await buildChatAttachmentFromFile(file));
      }
      setSources((prev) => [...prev, ...parsed].slice(0, 6));
      onToast?.(`Added ${parsed.length} source file${parsed.length === 1 ? '' : 's'}.`);
    } catch (err) {
      setAskError(err instanceof Error ? err.message : 'Could not read attached file.');
    } finally {
      setAttaching(false);
    }
  };

  const handleSynthesize = async (rawQuestion?: string) => {
    const question = (rawQuestion ?? prompt).trim();
    if ((!question && sources.length === 0) || asking) return;
    setAsking(true);
    setAskError(null);

    const effectiveQuestion =
      question || 'Summarize the key points, insights, and action items from these Notebook LM sources.';

    const notebookContext = notebooks.length
      ? '\n\nSaved Notebook LM references:\n' +
        notebooks
          .slice(0, 6)
          .map((n) => `- ${n.title}${n.url ? ` (${n.url})` : ''}${n.summary ? `: ${n.summary}` : ''}`)
          .join('\n')
      : '';

    const sourceContext = sources.length
      ? '\n\nUploaded Source Documents:\n' +
        sources
          .map((s, idx) => {
            const label = CHAT_ATTACHMENT_KIND_LABEL[s.kind];
            return `${idx + 1}. [${label}] ${s.name}\n${s.extractedText || s.note || '(no text preview)'}`;
          })
          .join('\n\n')
      : '';

    try {
      const res = await fetch('/api/elfabrix/orb', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instruction: `${effectiveQuestion}${notebookContext}${sourceContext}`.slice(0, 14000),
          targetAgent: 'auto',
          language: 'English',
        }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        setAskError(data.error || 'Could not synthesize right now. Check GEMINI_API_KEY configuration.');
        return;
      }
      setAnswer(data.reply);
      if (rawQuestion === undefined) setPrompt('');
    } catch {
      setAskError('Could not reach the backend synthesis endpoint.');
    } finally {
      setAsking(false);
    }
  };

  const safeTargetFolderUrl = useMemo(
    () => safeHttpsUrl(targetFolderUrl) || DEFAULT_DRIVE_TARGET_URL,
    [targetFolderUrl]
  );

  const handleSaveExport = () => {
    const cleanTarget = safeHttpsUrl(targetFolderUrl) || DEFAULT_DRIVE_TARGET_URL;
    saveLocal(LOCAL_MCP_CONFIG_KEY, config);
    saveLocal(LOCAL_NOTEBOOKS_KEY, notebooks);
    saveLocal(LOCAL_DRIVE_TARGET_KEY, cleanTarget);
    setTargetFolderUrl(cleanTarget);

    const dateStamp = new Date().toISOString().slice(0, 10);
    const fileName = `elfabrix-notebooklm-${dateStamp}.md`;
    const sections: string[] = [
      `# ElFabriX — MCP · Notebook LM Snapshot (${dateStamp})`,
      '',
      `Target Google Drive Folder: ${cleanTarget}`,
      '',
      '## MCP Server Configuration (`.mcp.json`)',
      '```json',
      mcpJsonString,
      '```',
      '',
      `## Saved Notebooks (${notebooks.length})`,
      notebooks.length > 0
        ? notebooks
            .map(
              (n) =>
                `- **${n.title}** (${n.addedAt})${n.url ? ` — ${n.url}` : ''}${
                  n.summary ? `\n  - ${n.summary}` : ''
                }`
            )
            .join('\n')
        : '_No saved notebooks yet._',
    ];

    if (sources.length > 0) {
      sections.push(
        '',
        `## Attached Sources (${sources.length})`,
        ...sources.map((s) => {
          const label = CHAT_ATTACHMENT_KIND_LABEL[s.kind];
          const body = s.extractedText || s.note || '_No text preview extracted._';
          return `### [${label}] ${s.name} (${s.sizeLabel})\n${body}`;
        })
      );
    }

    if (answer) {
      sections.push('', '## Latest Synthesis Answer', answer);
    }

    if (studioOutputs.length > 0) {
      sections.push(
        '',
        `## Studio Outputs (${studioOutputs.length})`,
        ...studioOutputs.map(
          (out) => `### ${out.label} (${out.createdAt})\n\n${out.content}`
        )
      );
    }

    const blob = new Blob([sections.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);

    setSaveNotice({ fileName, folderUrl: cleanTarget });
    onToast?.(`Saved "${fileName}" — upload to your target Google Drive folder.`);
  };

  const handleGenerateStudio = async (tool: StudioToolDef) => {
    if (generatingStudioId) return;
    setGeneratingStudioId(tool.id);
    setStudioError(null);

    const notebookContext = notebooks.length
      ? '\n\nSaved Notebook LM references:\n' +
        notebooks
          .slice(0, 6)
          .map((n) => `- ${n.title}${n.url ? ` (${n.url})` : ''}${n.summary ? `: ${n.summary}` : ''}`)
          .join('\n')
      : '';

    const sourceContext = sources.length
      ? '\n\nUploaded Source Documents:\n' +
        sources
          .map((s, idx) => {
            const label = CHAT_ATTACHMENT_KIND_LABEL[s.kind];
            return `${idx + 1}. [${label}] ${s.name}\n${s.extractedText || s.note || '(no text preview)'}`;
          })
          .join('\n\n')
      : '';

    const fallbackNote =
      !notebookContext && !sourceContext
        ? '\n\nNote: No sources or notebooks are currently attached; create a clear, ready-to-fill ElFabriX template example for this Studio format.'
        : '';

    try {
      const res = await fetch('/api/elfabrix/orb', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instruction: `${tool.promptTemplate}${notebookContext}${sourceContext}${fallbackNote}`.slice(
            0,
            14000
          ),
          targetAgent: 'auto',
          language: 'English',
        }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        setStudioError(
          data.error || `Could not generate ${tool.label}. Check GEMINI_API_KEY configuration.`
        );
        return;
      }

      const record: StudioOutputRecord = {
        id: `studio-${Date.now()}`,
        toolId: tool.id,
        label: tool.label,
        content: data.reply,
        createdAt: new Date().toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      };
      setStudioOutputs((prev) => {
        const next = [record, ...prev].slice(0, 30);
        saveLocal(LOCAL_STUDIO_OUTPUTS_KEY, next);
        return next;
      });
      setActiveStudioId(record.id);
      setAnswer(data.reply);
      onToast?.(`Generated ${tool.label} in Studio.`);
    } catch {
      setStudioError(`Could not reach backend to generate ${tool.label}.`);
    } finally {
      setGeneratingStudioId(null);
    }
  };

  const handleDeleteStudioOutput = (id: string) => {
    setStudioOutputs((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveLocal(LOCAL_STUDIO_OUTPUTS_KEY, next);
      return next;
    });
    if (activeStudioId === id) setActiveStudioId(null);
  };

  const handleDownloadStudioOutput = (item: StudioOutputRecord) => {
    saveLocal(LOCAL_STUDIO_OUTPUTS_KEY, studioOutputs);
    const slug = item.label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const fileName = `notebooklm-${slug}-${new Date().toISOString().slice(0, 10)}.md`;
    const body = [
      `# ${item.label}`,
      '',
      `Google Drive: ${STUDIO_DRIVE_FOLDER_URL}`,
      `Generated: ${item.createdAt}`,
      '',
      item.content,
      '',
    ].join('\n');
    const blob = new Blob([body], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    setStudioSaveNotice({ fileName, folderUrl: STUDIO_DRIVE_FOLDER_URL });
    onToast?.(`Saved "${fileName}" for Google Drive.`);
  };

  const handleSaveStudioOutputs = () => {
    saveLocal(LOCAL_STUDIO_OUTPUTS_KEY, studioOutputs);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const fileName = `notebooklm-studio-outputs-${dateStamp}.md`;
    const sections = [
      `# Notebook LM · Studio Outputs (${dateStamp})`,
      '',
      `Google Drive: ${STUDIO_DRIVE_FOLDER_URL}`,
      '',
      ...studioOutputs.flatMap((out) => [
        `## ${out.label} (${out.createdAt})`,
        '',
        out.content,
        '',
      ]),
    ];
    const blob = new Blob([sections.join('\n')], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    setStudioSaveNotice({ fileName, folderUrl: STUDIO_DRIVE_FOLDER_URL });
    onToast?.(`Saved "${fileName}" — open Google Drive to upload.`);
  };

  return (
    <div className="flex flex-col h-screen w-full bg-[#050c1d] text-slate-100 overflow-hidden">
      {/* Top Workspace Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-sky-400/15 bg-[#07142e]/90 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/[0.05] border border-white/15 text-slate-200 hover:bg-white/10 shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Command Center</span>
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="w-4 h-4 text-fuchsia-300 shrink-0" />
            <h1 className="text-sm sm:text-base font-bold text-white truncate">
              MCP · Notebook LM
            </h1>
            <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono bg-fuchsia-500/15 text-fuchsia-200 border border-fuchsia-400/30 shrink-0">
              Agent: Sage · claw-nlm-01
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleSaveExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-500 transition-colors shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save</span>
          </button>
          <a
            href={safeTargetFolderUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0e1f44] border border-sky-400/35 text-sky-200 hover:bg-sky-500/15 shrink-0"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Drive Folder</span>
          </a>
          <a
            href="https://notebooklm.google.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-fuchsia-600 to-cyan-500 text-white hover:brightness-110 shrink-0"
          >
            <span>Open Notebook LM</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Save Target Folder Strip */}
      <div className="px-4 sm:px-6 py-2 border-b border-white/[0.06] bg-[#071128]/70 shrink-0">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 flex-1 min-w-[240px]">
            <FolderOpen className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
            <label htmlFor="notebooklm-drive-target" className="text-[11px] text-slate-400 shrink-0">
              Save target:
            </label>
            <input
              id="notebooklm-drive-target"
              type="url"
              value={targetFolderUrl}
              onChange={(e) => {
                setTargetFolderUrl(e.target.value);
                saveLocal(LOCAL_DRIVE_TARGET_KEY, e.target.value);
              }}
              placeholder={DEFAULT_DRIVE_TARGET_URL}
              className="flex-1 min-w-0 h-7 px-2.5 rounded-md bg-[#050c1d] border border-white/10 text-[11px] font-mono text-sky-200 focus:outline-none focus:border-emerald-400"
            />
          </div>
          {saveNotice && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-emerald-200">
              <Check className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              <span>Downloaded {saveNotice.fileName}.</span>
              <a
                href={saveNotice.folderUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="underline text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1"
              >
                Open Drive folder to upload
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
        <div className="max-w-[1600px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Notebook LM MCP Server Configuration */}
          <section className="lg:col-span-4 space-y-4">
            <div className="panel-surface rounded-2xl p-5 space-y-4">
              <div>
                <h2 className="text-sm font-bold text-white">Notebook LM MCP Connector</h2>
                <p className="text-[11.5px] text-slate-400 mt-0.5">
                  Configure your local stdio or remote HTTPS MCP endpoint for Notebook LM and copy the ready-to-use <span className="font-mono text-sky-300">.mcp.json</span> snippet.
                </p>
              </div>

              <div className="space-y-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    MCP Server Name
                  </label>
                  <input
                    type="text"
                    value={config.serverName}
                    onChange={(e) => handleConfigChange({ serverName: e.target.value })}
                    placeholder="notebooklm"
                    className="w-full h-9 px-3 rounded-lg bg-[#050c1d] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      Command
                    </label>
                    <input
                      type="text"
                      value={config.command}
                      onChange={(e) => handleConfigChange({ command: e.target.value })}
                      placeholder="npx"
                      className="w-full h-9 px-3 rounded-lg bg-[#050c1d] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      Arguments
                    </label>
                    <input
                      type="text"
                      value={config.args}
                      onChange={(e) => handleConfigChange({ args: e.target.value })}
                      placeholder="-y notebooklm-mcp@latest"
                      className="w-full h-9 px-3 rounded-lg bg-[#050c1d] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Remote HTTPS Endpoint (optional — overrides stdio command)
                  </label>
                  <input
                    type="url"
                    value={config.endpointUrl}
                    onChange={(e) => handleConfigChange({ endpointUrl: e.target.value })}
                    placeholder="https://your-mcp-server.example/mcp"
                    className="w-full h-9 px-3 rounded-lg bg-[#050c1d] border border-white/15 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-slate-300">.mcp.json</span>
                  <button
                    type="button"
                    onClick={handleCopyJson}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-[#0e1f44] border border-sky-400/35 text-sky-200 hover:bg-sky-500/15"
                  >
                    {copiedJson ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-300" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        Copy JSON
                      </>
                    )}
                  </button>
                </div>
                <pre className="rounded-xl bg-[#050c1d] border border-white/10 p-3 text-[11px] font-mono text-cyan-200 overflow-x-auto leading-relaxed">
                  {mcpJsonString}
                </pre>
              </div>
            </div>

            {/* Saved Notebooks */}
            <div className="panel-surface rounded-2xl p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-white">
                  Saved Notebooks ({notebooks.length})
                </h2>
              </div>

              <form onSubmit={handleAddNotebook} className="space-y-2">
                <input
                  type="text"
                  maxLength={120}
                  value={nbTitle}
                  onChange={(e) => setNbTitle(e.target.value)}
                  placeholder="Notebook title (e.g. Q1 Product Research)"
                  className="w-full h-9 px-3 rounded-lg bg-[#050c1d] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                />
                <input
                  type="url"
                  value={nbUrl}
                  onChange={(e) => setNbUrl(e.target.value)}
                  placeholder="https://notebooklm.google.com/notebook/…"
                  className="w-full h-9 px-3 rounded-lg bg-[#050c1d] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                />
                <textarea
                  rows={2}
                  maxLength={400}
                  value={nbSummary}
                  onChange={(e) => setNbSummary(e.target.value)}
                  placeholder="Optional description or key topics"
                  className="w-full resize-none px-3 py-2 rounded-lg bg-[#050c1d] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                />
                {nbError && <p className="text-[11px] text-rose-300">{nbError}</p>}
                <button
                  type="submit"
                  className="w-full py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-fuchsia-600 to-cyan-500 text-white hover:brightness-110 inline-flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Notebook
                </button>
              </form>

              {notebooks.length === 0 ? (
                <p className="text-xs text-slate-400 py-2">
                  No Notebook LM links saved yet. Add a notebook above to organize your research hubs.
                </p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
                  {notebooks.map((nb) => (
                    <div
                      key={nb.id}
                      className="rounded-xl bg-[#07122a]/80 border border-white/[0.08] p-3 flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-white truncate">
                            {nb.title}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400 shrink-0">
                            {nb.addedAt}
                          </span>
                        </div>
                        {nb.summary && (
                          <p className="text-[11px] text-slate-400 leading-snug">{nb.summary}</p>
                        )}
                        {nb.url && (
                          <a
                            href={nb.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-cyan-300 hover:text-cyan-200 underline decoration-cyan-400/40"
                          >
                            <span>Open in Notebook LM</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteNotebook(nb.id)}
                        aria-label={`Remove ${nb.title}`}
                        className="p-1 text-slate-400 hover:text-rose-300 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Center: Source Synthesis & Q&A */}
          <section className="lg:col-span-4 flex flex-col gap-4">
            <div className="panel-surface rounded-2xl p-5 space-y-4 flex-1 flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-white flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-cyan-300" />
                    <span>Source Notes &amp; Research Synthesis</span>
                  </h2>
                  <p className="text-[11.5px] text-slate-400 mt-0.5">
                    Attach Word, Excel, .MD, PowerPoint, or PDF sources to summarize and query alongside your saved Notebook LM links.
                  </p>
                </div>

                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept={CHAT_ATTACHMENT_ACCEPT}
                    onChange={(e) => void handleAttachFiles(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={attaching}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0e1f44] border border-sky-400/35 text-sky-200 hover:bg-sky-500/15 disabled:opacity-50"
                  >
                    {attaching ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Paperclip className="w-3.5 h-3.5" />
                    )}
                    <span>Attach Sources</span>
                  </button>
                </div>
              </div>

              {sources.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {sources.map((src) => {
                    const Icon =
                      src.kind === 'excel' || src.kind === 'google-sheet'
                        ? FileSpreadsheet
                        : FileText;
                    return (
                      <span
                        key={src.id}
                        className="inline-flex items-center gap-1.5 pl-2 pr-1 py-1 rounded-lg bg-[#0b193a] border border-cyan-400/30 text-[11px] text-slate-100 max-w-[260px]"
                      >
                        <Icon className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                        <span className="font-mono text-[10px] text-sky-300 shrink-0">
                          {CHAT_ATTACHMENT_KIND_LABEL[src.kind]}
                        </span>
                        <span className="truncate">{src.name}</span>
                        <button
                          type="button"
                          onClick={() => setSources((prev) => prev.filter((item) => item.id !== src.id))}
                          aria-label={`Remove ${src.name}`}
                          className="p-0.5 rounded hover:bg-white/10 text-slate-400 hover:text-white shrink-0"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap gap-1.5">
                {[
                  'Summarize sources into an executive briefing',
                  'Generate FAQ and key takeaways',
                  'Extract an action checklist with next steps',
                ].map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={asking}
                    onClick={() => void handleSynthesize(q)}
                    className="px-2.5 py-1 rounded-full text-[11px] bg-white/[0.05] border border-white/10 text-slate-300 hover:text-white hover:border-cyan-400/40 disabled:opacity-40"
                  >
                    {q}
                  </button>
                ))}
              </div>

              <div className="flex-1 min-h-[280px] max-h-[520px] rounded-xl bg-[#050c1d] border border-white/10 p-4 overflow-y-auto">
                {asking || generatingStudioId ? (
                  <div className="flex items-center gap-2 text-xs text-sky-200">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {generatingStudioId
                      ? `Generating ${STUDIO_TOOLS.find((t) => t.id === generatingStudioId)?.label || 'Studio output'}…`
                      : 'Synthesizing from your sources…'}
                  </div>
                ) : askError ? (
                  <p className="text-xs text-rose-300">{askError}</p>
                ) : answer ? (
                  <p className="text-sm text-slate-100 leading-relaxed whitespace-pre-wrap">{answer}</p>
                ) : (
                  <p className="text-xs text-slate-400">
                    Attach source files, ask a question below, or click any format in <span className="text-fuchsia-300 font-semibold">Studio</span> to generate outputs.
                  </p>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSynthesize();
                }}
                className="flex items-end gap-2"
              >
                <textarea
                  rows={2}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSynthesize();
                    }
                  }}
                  placeholder="Ask a question about your notebooks or attached sources…"
                  className="flex-1 resize-none rounded-xl bg-[#050c1d] border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="submit"
                  disabled={asking || (!prompt.trim() && sources.length === 0)}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-fuchsia-600 to-cyan-500 text-white hover:brightness-110 disabled:opacity-50 inline-flex items-center gap-1.5 shrink-0 h-[44px]"
                >
                  {asking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span>Ask</span>
                </button>
              </form>
            </div>
          </section>

          {/* Right: Notebook LM Studio Panel */}
          <aside className="lg:col-span-4 space-y-4">
            <div className="panel-surface rounded-2xl p-5 space-y-4">
              <div>
                <h2 className="text-sm font-bold text-white flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-fuchsia-300" />
                  <span>Studio</span>
                </h2>
                <p className="text-[11.5px] text-slate-400 mt-0.5">
                  Generate Notebook LM Studio outputs from your attached sources and saved notebooks.
                </p>
              </div>

              {/* 9 Notebook LM Studio Format Tiles */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 gap-2">
                {STUDIO_TOOLS.map((tool) => {
                  const Icon = tool.icon;
                  const busy = generatingStudioId === tool.id;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      disabled={Boolean(generatingStudioId)}
                      onClick={() => void handleGenerateStudio(tool)}
                      className={`rounded-xl border p-2.5 text-left flex flex-col gap-1.5 transition-colors disabled:opacity-50 ${tool.tileClass}`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        {busy ? (
                          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                        ) : (
                          <Icon className="w-4 h-4 shrink-0" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11.5px] font-semibold text-white leading-tight truncate">
                          {tool.label}
                        </p>
                        <p className="text-[10px] text-slate-300/80 leading-tight truncate mt-0.5">
                          {tool.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {studioError && (
                <p className="text-[11px] text-rose-300 rounded-lg bg-rose-500/10 border border-rose-400/30 px-3 py-2">
                  {studioError}
                </p>
              )}

              {/* Saved Studio Outputs */}
              <div className="pt-3 border-t border-white/[0.08] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-slate-200">
                    Studio Outputs ({studioOutputs.length})
                  </h3>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleSaveStudioOutputs}
                      disabled={studioOutputs.length === 0}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-600 text-white hover:bg-emerald-500 transition-colors disabled:opacity-40"
                    >
                      <Save className="w-3 h-3" />
                      <span>Save</span>
                    </button>
                    <a
                      href={STUDIO_DRIVE_FOLDER_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={STUDIO_DRIVE_FOLDER_URL}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-[#0e1f44] border border-sky-400/35 text-sky-200 hover:bg-sky-500/15 transition-colors"
                    >
                      <FolderOpen className="w-3 h-3" />
                      <span>Google Drive</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#050c1d] border border-white/[0.08] text-[10.5px] text-slate-400">
                  <FolderOpen className="w-3 h-3 text-emerald-300 shrink-0" />
                  <span className="shrink-0">Google Drive:</span>
                  <a
                    href={STUDIO_DRIVE_FOLDER_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-cyan-300 hover:text-cyan-200 underline truncate"
                  >
                    {STUDIO_DRIVE_FOLDER_URL}
                  </a>
                </div>

                {studioSaveNotice && (
                  <div className="flex flex-wrap items-center gap-1.5 px-2.5 py-2 rounded-lg bg-emerald-500/10 border border-emerald-400/30 text-[11px] text-emerald-200">
                    <Check className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                    <span className="truncate">Saved {studioSaveNotice.fileName}.</span>
                    <a
                      href={studioSaveNotice.folderUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1 shrink-0"
                    >
                      Google Drive
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}

                {studioOutputs.length === 0 ? (
                  <p className="text-[11px] text-slate-400 py-2">
                    Click any Studio format above to generate and save outputs here. Use <span className="text-emerald-300 font-semibold">Save</span> to export them for <span className="text-cyan-300 font-medium">Google Drive</span>.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-80 overflow-y-auto pr-0.5">
                    {studioOutputs.map((out) => {
                      const def = STUDIO_TOOLS.find((t) => t.id === out.toolId);
                      const Icon = def?.icon ?? FileText;
                      const isExpanded = activeStudioId === out.id;
                      return (
                        <div
                          key={out.id}
                          className={`rounded-xl border transition-colors ${
                            isExpanded
                              ? 'bg-[#0b193a] border-cyan-400/50'
                              : 'bg-[#07122a]/80 border-white/[0.08]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 p-2.5">
                            <button
                              type="button"
                              onClick={() => {
                                setActiveStudioId(isExpanded ? null : out.id);
                                setAnswer(out.content);
                              }}
                              className="flex items-center gap-2 min-w-0 flex-1 text-left"
                            >
                              <Icon className="w-3.5 h-3.5 text-fuchsia-300 shrink-0" />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-white truncate">
                                  {out.label}
                                </p>
                                <p className="text-[10px] font-mono text-slate-400">
                                  {out.createdAt}
                                </p>
                              </div>
                            </button>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard?.writeText(out.content).catch(() => undefined);
                                  setCopiedOutputId(out.id);
                                  onToast?.(`Copied ${out.label}.`);
                                  window.setTimeout(() => setCopiedOutputId(null), 1500);
                                }}
                                aria-label={`Copy ${out.label}`}
                                className="p-1 text-slate-400 hover:text-white"
                              >
                                {copiedOutputId === out.id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-300" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownloadStudioOutput(out)}
                                aria-label={`Save ${out.label} to Google Drive`}
                                title={`Save to Google Drive (${STUDIO_DRIVE_FOLDER_URL})`}
                                className="p-1 text-slate-400 hover:text-emerald-300"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                              <a
                                href={STUDIO_DRIVE_FOLDER_URL}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Open Google Drive folder for ${out.label}`}
                                title="Open Google Drive folder"
                                className="p-1 text-slate-400 hover:text-cyan-300"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                              <button
                                type="button"
                                onClick={() => handleDeleteStudioOutput(out.id)}
                                aria-label={`Delete ${out.label}`}
                                className="p-1 text-slate-400 hover:text-rose-300"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          {isExpanded && (
                            <div className="px-3 pb-3 pt-1 border-t border-white/[0.06] space-y-2">
                              <div className="text-[11px] text-slate-200 whitespace-pre-wrap leading-relaxed max-h-48 overflow-y-auto">
                                {out.content}
                              </div>
                              <div className="pt-2 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleDownloadStudioOutput(out)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[10.5px] font-semibold bg-emerald-600 text-white hover:bg-emerald-500 transition-colors"
                                >
                                  <Save className="w-3 h-3" />
                                  <span>Save</span>
                                </button>
                                <a
                                  href={STUDIO_DRIVE_FOLDER_URL}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[10.5px] text-cyan-300 hover:text-cyan-200 underline"
                                >
                                  <span>Google Drive</span>
                                  <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
