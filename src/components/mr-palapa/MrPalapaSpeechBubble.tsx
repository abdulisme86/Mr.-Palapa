import { useState } from 'react';
import { CheckCircle2, Info, Send, Wrench, X } from 'lucide-react';
import type {
  EquipmentPromptSuggestion,
  MrPalapaSpeechState,
} from './MrPalapaAnimationController';

interface MrPalapaSpeechBubbleProps {
  speech: MrPalapaSpeechState;
  left: number;
  top: number;
  width: number;
  equipmentSuggestion?: EquipmentPromptSuggestion | null;
  onSelectSuggestion?: (prompt: string) => void;
  onSendMessage: (text: string) => void;
  onOpenChat: () => void;
  onDismiss: () => void;
  onDisableGreetings: () => void;
  onInteractionChange?: (active: boolean) => void;
}

export function MrPalapaSpeechBubble({
  speech,
  left,
  top,
  width,
  equipmentSuggestion,
  onSelectSuggestion,
  onSendMessage,
  onOpenChat,
  onDismiss,
  onDisableGreetings,
  onInteractionChange,
}: MrPalapaSpeechBubbleProps) {
  const [quickInput, setQuickInput] = useState('');

  if (!speech.visible) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickInput.trim();
    if (!trimmed) {
      onOpenChat();
      return;
    }
    setQuickInput('');
    onInteractionChange?.(false);
    onSendMessage(trimmed);
  };

  return (
    <div
      role="dialog"
      aria-label="May I Assist you?"
      onMouseEnter={() => onInteractionChange?.(true)}
      onMouseLeave={() => onInteractionChange?.(false)}
      style={{
        width,
        transform: `translate3d(${left}px, ${top}px, 0)`,
      }}
      className="fixed left-0 top-0 z-40 overflow-hidden rounded-lg border border-[#45DDF5]/55 bg-[#142B50]/95 text-white shadow-[0_14px_34px_rgba(20,43,80,0.42)] backdrop-blur-md transition-opacity duration-200"
    >
      {/* Subtle futuristic HUD corner brackets */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-1.5 top-1.5 h-2 w-2 border-l border-t border-[#45DDF5]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-1.5 top-1.5 h-2 w-2 border-r border-t border-[#45DDF5]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-1.5 left-1.5 h-2 w-2 border-b border-l border-[#45DDF5]/70"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-1.5 right-1.5 h-2 w-2 border-b border-r border-[#45DDF5]/70"
      />

      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[#2776B9]/40 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          {speech.variant === 'success' && (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          )}
          {speech.variant === 'error' && (
            <Info className="h-3.5 w-3.5 shrink-0 text-amber-300" />
          )}
          <span className="truncate font-display text-sm font-semibold tracking-wide text-cyan-100">
            {speech.title}
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            onInteractionChange?.(false);
            onDismiss();
          }}
          className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
          aria-label="Dismiss May I Assist you? prompt"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Futuristic Chat Textbox Body */}
      <div className="space-y-2.5 p-3.5">
        <p className="text-xs leading-relaxed text-slate-300">{speech.message}</p>

        {speech.variant === 'greeting' && (
          <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
            <input
              type="text"
              value={quickInput}
              onFocus={() => onInteractionChange?.(true)}
              onBlur={() => onInteractionChange?.(false)}
              onChange={(e) => setQuickInput(e.target.value)}
              placeholder="Ask Mr. Palapa..."
              aria-label="Ask Mr. Palapa..."
              className="min-w-0 flex-1 rounded-md border border-[#2776B9] bg-[#1B3866] px-2.5 py-1.5 text-xs text-white placeholder:text-slate-300/75 focus:border-[#45DDF5] focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#45DDF5]/60 bg-[#2776B9] text-[#45DDF5] transition-colors hover:bg-[#45DDF5] hover:text-[#142B50]"
              aria-label="Send message to Mr. Palapa"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        )}

        {equipmentSuggestion && onSelectSuggestion && speech.variant === 'greeting' && (
          <button
            type="button"
            onClick={() => {
              onInteractionChange?.(false);
              onSelectSuggestion(equipmentSuggestion.prompt);
            }}
            className="flex w-full items-center gap-1.5 rounded border border-[#2776B9]/70 bg-[#1B3866] px-2.5 py-1.5 text-left text-[11px] font-medium text-white transition-colors hover:border-[#45DDF5]"
          >
            <Wrench className="h-3 w-3 shrink-0 text-[#45DDF5]" />
            <span className="truncate">{equipmentSuggestion.label}</span>
          </button>
        )}

        <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => {
              onInteractionChange?.(false);
              onOpenChat();
            }}
            className="font-medium text-[#45DDF5] transition-colors hover:text-white whitespace-nowrap"
          >
            Open Chat Panel
          </button>

          {speech.variant === 'greeting' && (
            <button
              type="button"
              onClick={() => {
                onInteractionChange?.(false);
                onDisableGreetings();
              }}
              className="text-slate-400 transition-colors hover:text-slate-200 whitespace-nowrap"
            >
              Mute greetings
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
