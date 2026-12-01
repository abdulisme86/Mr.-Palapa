import { useEffect, useState } from 'react';
import { Database, RotateCcw, ShieldCheck, User, X } from 'lucide-react';
import { api } from '../api';
import type { AssistantSettings, StorageStatus, UserRecord } from '../types';

interface WorkspacePreferencesModalProps {
  open: boolean;
  settings: AssistantSettings;
  users: UserRecord[];
  onClose: () => void;
  onUpdateSettings: (next: AssistantSettings) => void;
  onWorkspaceReset: () => void;
}

export function WorkspacePreferencesModal({
  open,
  settings,
  users,
  onClose,
  onUpdateSettings,
  onWorkspaceReset,
}: WorkspacePreferencesModalProps) {
  const [storage, setStorage] = useState<StorageStatus | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetMessage, setResetMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setResetMessage(null);
    setConfirmReset(false);
    api
      .getStorageStatus()
      .then((res) => setStorage(res.storage))
      .catch(() => setStorage(null));
  }, [open]);

  if (!open) return null;

  const handleReset = async () => {
    setResetting(true);
    setResetMessage(null);
    try {
      await api.resetWorkspace();
      onWorkspaceReset();
      const refreshed = await api.getStorageStatus().catch(() => null);
      if (refreshed) setStorage(refreshed.storage);
      setConfirmReset(false);
      setResetMessage('All workspace documents, chunks, conversations, and cases cleared.');
    } catch (err) {
      setResetMessage(err instanceof Error ? err.message : 'Unable to reset workspace.');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Workspace Preferences and Storage Status"
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-[#142B50] px-6 py-4 text-white">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Workspace Preferences & Storage Status
            </h2>
            <p className="mt-0.5 text-xs text-sky-300">
              AI grounding rules, active engineer profiles, and persistence disclosure
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
            aria-label="Close preferences"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          {/* AI Grounding Behaviour */}
          <section className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <ShieldCheck className="h-4 w-4 text-cyan-700" />
              AI Grounding Mode
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    ...settings,
                    groundingMode: 'strict_document_first',
                  })
                }
                className={`rounded-md border p-3.5 text-left transition-colors ${
                  settings.groundingMode === 'strict_document_first'
                    ? 'border-cyan-600 bg-cyan-50/40'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="text-xs font-semibold text-slate-900">
                  Strict Document-First
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  Answers strictly from retrieved document chunks and explicitly admits gaps.
                </p>
              </button>

              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    ...settings,
                    groundingMode: 'hybrid_labeled',
                  })
                }
                className={`rounded-md border p-3.5 text-left transition-colors ${
                  settings.groundingMode === 'hybrid_labeled'
                    ? 'border-cyan-600 bg-cyan-50/40'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="text-xs font-semibold text-slate-900">
                  Document-First + Labeled General
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  Prioritizes uploaded chunks and explicitly labels any general principles.
                </p>
              </button>
            </div>

            <div className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <span className="text-xs font-medium text-slate-800">
                Suggest contextual follow-up questions
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    ...settings,
                    includeFollowUps: !settings.includeFollowUps,
                  })
                }
                className={`rounded border px-3 py-1 text-xs font-medium ${
                  settings.includeFollowUps
                    ? 'border-cyan-600 bg-[#142B50] text-white'
                    : 'border-slate-300 bg-white text-slate-700'
                }`}
              >
                {settings.includeFollowUps ? 'Enabled' : 'Disabled'}
              </button>
            </div>

            <div className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <span className="text-xs font-medium text-slate-800">
                Mr. Palapa proactive idle greetings
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    ...settings,
                    proactiveGreetings: !settings.proactiveGreetings,
                  })
                }
                className={`rounded border px-3 py-1 text-xs font-medium ${
                  settings.proactiveGreetings
                    ? 'border-cyan-600 bg-[#142B50] text-white'
                    : 'border-slate-300 bg-white text-slate-700'
                }`}
              >
                {settings.proactiveGreetings ? 'Enabled' : 'Disabled'}
              </button>
            </div>
          </section>

          {/* Users Data Model */}
          <section className="space-y-2 border-t border-slate-200 pt-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <User className="h-4 w-4 text-cyan-700" />
              Configured Engineering Users ({users.length})
            </div>
            <div className="divide-y divide-slate-100 rounded-md border border-slate-200">
              {users.map((u) => (
                <div key={u.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <div>
                    <div className="text-xs font-semibold text-slate-900">{u.name}</div>
                    <div className="text-xs text-slate-500">
                      {u.role} · {u.department}
                    </div>
                  </div>
                  <div className="font-mono text-[11px] text-slate-500">{u.email}</div>
                </div>
              ))}
            </div>
          </section>

          {/* Storage & Persistence Disclosure */}
          <section className="space-y-2.5 border-t border-slate-200 pt-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Database className="h-4 w-4 text-cyan-700" />
              Data Storage & Persistence Disclosure
            </div>
            {storage ? (
              <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
                <p className="leading-relaxed">{storage.disclosure}</p>
                <div className="grid grid-cols-2 gap-2 border-t border-slate-200 pt-3 font-mono tabular-nums sm:grid-cols-4">
                  <div>Users: {storage.counts.users}</div>
                  <div>Docs: {storage.counts.documents}</div>
                  <div>Chunks: {storage.counts.documentChunks}</div>
                  <div>Cases: {storage.counts.engineeringCases}</div>
                  <div>Results: {storage.counts.analysisResults}</div>
                  <div>Conversations: {storage.counts.conversations}</div>
                  <div>Messages: {storage.counts.messages}</div>
                  <div>Source Refs: {storage.counts.sourceReferences}</div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">Loading storage telemetry...</p>
            )}
          </section>

          {/* Clear Workspace Data */}
          <section className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5">
            <div>
              <div className="text-xs font-semibold text-slate-900">Clear Workspace Data</div>
              <div className="text-xs text-slate-500">
                Remove all uploaded documents, chunks, conversations, and engineering case records.
              </div>
            </div>
            {confirmReset ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={resetting}
                  onClick={handleReset}
                  className="rounded-md bg-[#142B50] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2776B9]"
                >
                  {resetting ? 'Clearing...' : 'Confirm Clear'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Clear Workspace
              </button>
            )}
          </section>
          {resetMessage && <p className="text-xs font-medium text-cyan-800">{resetMessage}</p>}
        </div>
      </div>
    </div>
  );
}
