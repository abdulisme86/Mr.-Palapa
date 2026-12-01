import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MessageSquareText } from 'lucide-react';
import { api } from '../../api';
import type {
  ActiveEquipmentContext,
  AssistantSettings,
  ConversationRecord,
  DocumentSummary,
  NavSection,
} from '../../types';
import {
  buildEquipmentTroubleshootingPrompts,
  useMrPalapaAnimationController,
  type MrPalapaMotionMode,
} from './MrPalapaAnimationController';
import { MrPalapaAvatar } from './MrPalapaAvatar';
import { MrPalapaChatPanel } from './MrPalapaChatPanel';
import { MrPalapaSpeechBubble } from './MrPalapaSpeechBubble';

interface MrPalapaAssistanceProps {
  documents: DocumentSummary[];
  activeConversation: ConversationRecord | null;
  settings: AssistantSettings;
  activeNav: NavSection;
  activeEquipmentContext?: ActiveEquipmentContext | null;
  onUpdateSettings: (next: AssistantSettings) => void;
  onConversationUpdated: (conversation: ConversationRecord) => void;
  onNavigate: (section: NavSection) => void;
  onPreviewCitation: (
    documentId: string | undefined,
    documentName: string,
    pageNumber: number,
    chunkId?: string
  ) => void;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function getViewportSize(w: number): { size: number; isMobile: boolean } {
  if (w < 768) return { size: 58, isMobile: true };
  if (w < 1024) return { size: 70, isMobile: false };
  return { size: 80, isMobile: false };
}

function getDockCoordinates(size: number, viewportW: number, viewportH: number) {
  const margin = viewportW < 768 ? 18 : 26;
  const labelAllowance = 28;
  return {
    x: Math.max(16, viewportW - Math.max(size, 112) - margin),
    y: Math.max(72, viewportH - size - labelAllowance - margin),
  };
}

export function MrPalapaAssistance({
  documents,
  activeConversation,
  settings,
  activeNav,
  activeEquipmentContext,
  onUpdateSettings,
  onConversationUpdated,
  onNavigate,
  onPreviewCitation,
}: MrPalapaAssistanceProps) {
  const processedDocs = useMemo(
    () => documents.filter((d) => d.status === 'Processed'),
    [documents]
  );

  // Separate Chat Interface State
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isHidden, setIsHidden] = useState(false);

  // Separate Conversation Scope State
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>(() =>
    processedDocs.map((d) => d.id)
  );

  // Separate AI Processing State
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedQuery, setLastFailedQuery] = useState<string | null>(null);

  // Responsive viewport & motion mode (desktop follows user direction, mobile docks cleanly)
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));
  const [motionMode, setMotionMode] = useState<MrPalapaMotionMode>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'docked' : 'follow'
  );
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );

  const { size: robotSize, isMobile } = getViewportSize(viewport.w);
  const containerWidth = Math.max(robotSize, 112);

  // Separate Character Animation Controller
  const {
    animationState,
    processingMessage,
    speechBubble,
    setListening,
    setThinking,
    setSpeakingSuccess,
    setErrorState,
    setIdle,
    dismissSpeechBubble,
    hideGreetingOnMove,
    setPromptInteractive,
  } = useMrPalapaAnimationController({
    activeNav,
    activeEquipmentContext,
    proactiveGreetingsEnabled: settings.proactiveGreetings,
    isChatOpen,
    isHidden,
  });

  const primaryEquipmentSuggestion = useMemo(() => {
    if (activeNav !== 'analysis') return null;
    return buildEquipmentTroubleshootingPrompts(activeEquipmentContext, documents)[0] ?? null;
  }, [activeNav, activeEquipmentContext, documents]);

  // Sync selected docs when documents load or active conversation switches
  useEffect(() => {
    if (activeConversation?.selectedDocumentIds?.length) {
      setSelectedDocIds(activeConversation.selectedDocumentIds);
    } else if (selectedDocIds.length === 0 && processedDocs.length > 0) {
      setSelectedDocIds(processedDocs.map((d) => d.id));
    }
  }, [activeConversation?.id, processedDocs.length]);

  // Compositor-only position & tilt refs for smooth gliding with floating "Ask Mr. Palapa" label
  const avatarWrapperRef = useRef<HTMLDivElement | null>(null);
  const [tiltDeg, setTiltDeg] = useState(0);
  const [bubbleAnchor, setBubbleAnchor] = useState(() =>
    getDockCoordinates(robotSize, viewport.w, viewport.h)
  );
  const initialDock = getDockCoordinates(robotSize, viewport.w, viewport.h);
  const physicsRef = useRef({
    x: initialDock.x,
    y: initialDock.y,
    targetX: initialDock.x,
    targetY: initialDock.y,
    vx: 0,
    lastPointerX: initialDock.x,
    lastPointerY: initialDock.y,
    lastScrollY: typeof window !== 'undefined' ? window.scrollY : 0,
    isDragging: false,
    dragOffsetX: 0,
    dragOffsetY: 0,
    didDragMove: false,
    customPinned: false,
  });

  const motionModeRef = useRef(motionMode);
  motionModeRef.current = motionMode;
  const isChatOpenRef = useRef(isChatOpen);
  isChatOpenRef.current = isChatOpen;
  const isMobileRef = useRef(isMobile);
  isMobileRef.current = isMobile;
  const reducedMotionRef = useRef(prefersReducedMotion);
  reducedMotionRef.current = prefersReducedMotion;
  const speechVisibleRef = useRef(speechBubble.visible);
  speechVisibleRef.current = speechBubble.visible;
  const promptHoverRef = useRef(false);

  // Capture settled anchor coordinates whenever the futuristic "May I Assist you?" box opens
  useEffect(() => {
    if (speechBubble.visible) {
      const p = physicsRef.current;
      setBubbleAnchor({ x: p.x, y: p.y });
    }
  }, [speechBubble.visible]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMediaChange = () => setPrefersReducedMotion(media.matches);
    const onResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      setViewport({ w, h });
      const { size, isMobile: mobileNow } = getViewportSize(w);
      const width = Math.max(size, 112);
      if (mobileNow) {
        setMotionMode('docked');
      }
      const p = physicsRef.current;
      if (!p.customPinned || mobileNow) {
        const dock = getDockCoordinates(size, w, h);
        p.targetX = dock.x;
        p.targetY = dock.y;
      } else {
        p.targetX = clamp(p.targetX, 16, w - width - 16);
        p.targetY = clamp(p.targetY, 72, h - size - 44);
      }
    };

    media.addEventListener('change', onMediaChange);
    window.addEventListener('resize', onResize);
    return () => {
      media.removeEventListener('change', onMediaChange);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  // Follow user direction (pointer + scroll) and keep bubble stable when hovered/focused
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const p = physicsRef.current;
      if (p.isDragging) return;

      const movedDist = Math.hypot(e.clientX - p.lastPointerX, e.clientY - p.lastPointerY);
      p.lastPointerX = e.clientX;
      p.lastPointerY = e.clientY;

      if (speechVisibleRef.current) {
        if (!promptHoverRef.current) {
          const distFromRobot = Math.hypot(e.clientX - p.x, e.clientY - p.y);
          if (distFromRobot > 300 && movedDist > 10) {
            hideGreetingOnMove();
          }
        }
        return;
      }

      if (
        motionModeRef.current !== 'follow' ||
        reducedMotionRef.current ||
        isChatOpenRef.current ||
        isMobileRef.current
      ) {
        return;
      }

      const { size } = getViewportSize(window.innerWidth);
      const width = Math.max(size, 112);
      const preferLeft = e.clientX > window.innerWidth - width - 160;
      const preferBelow = e.clientY < 185;
      const offsetX = preferLeft ? -(width + 26) : 32;
      const offsetY = preferBelow ? 28 : -(size + 34);

      p.targetX = clamp(e.clientX + offsetX, 16, window.innerWidth - width - 16);
      p.targetY = clamp(e.clientY + offsetY, 68, window.innerHeight - size - 44);
    };

    const handleScroll = () => {
      const p = physicsRef.current;
      const currentScroll = window.scrollY;
      const deltaY = currentScroll - p.lastScrollY;
      p.lastScrollY = currentScroll;

      if (speechVisibleRef.current && Math.abs(deltaY) > 45 && !promptHoverRef.current) {
        hideGreetingOnMove();
      }

      if (
        motionModeRef.current === 'follow' &&
        !reducedMotionRef.current &&
        !isChatOpenRef.current &&
        !speechVisibleRef.current &&
        !isMobileRef.current
      ) {
        const { size } = getViewportSize(window.innerWidth);
        p.targetY = clamp(
          p.targetY + clamp(deltaY * 0.35, -36, 36),
          68,
          window.innerHeight - size - 44
        );
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('scroll', handleScroll);
    };
  }, [hideGreetingOnMove]);

  // Snap smoothly to bottom-right dock when chat opens or docked mode active
  useEffect(() => {
    const p = physicsRef.current;
    if (isChatOpen || (motionMode === 'docked' && !p.customPinned)) {
      const dock = getDockCoordinates(robotSize, viewport.w, viewport.h);
      p.targetX = dock.x;
      p.targetY = dock.y;
    }
  }, [isChatOpen, motionMode, robotSize, viewport.w, viewport.h]);

  // Lightweight 60fps transform-only positioning loop
  useEffect(() => {
    let frameId = 0;

    const tick = () => {
      const p = physicsRef.current;
      if (!p.isDragging) {
        if (reducedMotionRef.current) {
          p.x = p.targetX;
          p.y = p.targetY;
          p.vx = 0;
        } else {
          const ease = isChatOpenRef.current || motionModeRef.current === 'docked' ? 0.16 : 0.085;
          const dx = p.targetX - p.x;
          const dy = p.targetY - p.y;
          p.vx = dx * ease;
          p.x += p.vx;
          p.y += dy * ease;
        }
      }

      if (avatarWrapperRef.current) {
        avatarWrapperRef.current.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(
          1
        )}px, 0)`;
      }

      if (
        motionModeRef.current === 'follow' &&
        !speechVisibleRef.current &&
        !isChatOpenRef.current &&
        Math.abs(p.vx) > 0.4
      ) {
        setTiltDeg(clamp(p.vx * 0.65, -12, 12));
      } else {
        setTiltDeg((prev) => (prev === 0 ? 0 : 0));
      }

      frameId = window.requestAnimationFrame(tick);
    };

    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, []);

  const handleAvatarPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || isChatOpen) return;
    const p = physicsRef.current;
    p.isDragging = true;
    p.didDragMove = false;
    p.dragOffsetX = e.clientX - p.x;
    p.dragOffsetY = e.clientY - p.y;

    const handleMove = (moveEvent: PointerEvent) => {
      const nextX = clamp(
        moveEvent.clientX - p.dragOffsetX,
        16,
        window.innerWidth - containerWidth - 16
      );
      const nextY = clamp(
        moveEvent.clientY - p.dragOffsetY,
        68,
        window.innerHeight - robotSize - 44
      );
      if (Math.hypot(nextX - p.x, nextY - p.y) > 4) {
        p.didDragMove = true;
        p.customPinned = true;
        setMotionMode('docked');
      }
      p.x = nextX;
      p.y = nextY;
      p.targetX = nextX;
      p.targetY = nextY;
      setBubbleAnchor({ x: nextX, y: nextY });
    };

    const handleUp = () => {
      p.isDragging = false;
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const handleOpenChat = useCallback(() => {
    setIsHidden(false);
    setIsChatOpen(true);
    setListening();
  }, [setListening]);

  const handleAvatarClick = () => {
    if (physicsRef.current.didDragMove) {
      physicsRef.current.didDragMove = false;
      return;
    }
    if (isChatOpen) {
      setIsChatOpen(false);
      setIdle();
    } else {
      handleOpenChat();
    }
  };

  const handleSendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    setIsChatOpen(true);
    setSending(true);
    setError(null);
    setLastFailedQuery(null);
    setThinking();

    try {
      const docIds =
        selectedDocIds.length > 0
          ? selectedDocIds
          : processedDocs.map((d) => d.id);

      const res = await api.sendAssistantMessage({
        conversationId: activeConversation?.id ?? null,
        message: trimmed,
        selectedDocumentIds: docIds,
        settings,
      });

      onConversationUpdated(res.conversation);
      setSpeakingSuccess("Done! I've found the relevant information.");
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Mr. Palapa could not complete the request. Please verify connection and document context.';
      setError(msg);
      setLastFailedQuery(trimmed);
      setErrorState(msg);
    } finally {
      setSending(false);
    }
  };

  const handleToggleDocument = (docId: string) => {
    setSelectedDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  if (isHidden) {
    return (
      <div className="fixed bottom-4 right-4 z-40 sm:bottom-6 sm:right-6">
        <button
          type="button"
          onClick={() => {
            setIsHidden(false);
            setIsChatOpen(true);
            setListening();
          }}
          className="inline-flex items-center gap-2 rounded-lg border border-[#45DDF5]/60 bg-[#142B50] px-3.5 py-2 text-xs font-medium text-white shadow-lg transition-colors hover:bg-[#2776B9] focus-visible:outline-2 focus-visible:outline-[#45DDF5] whitespace-nowrap"
          aria-label="Reopen Mr. Palapa"
        >
          <MessageSquareText className="h-4 w-4 text-[#45DDF5]" />
          <span>Ask Mr. Palapa</span>
        </button>
      </div>
    );
  }

  // Futuristic "May I Assist you?" textbox placement beside the settled robot
  const bubbleWidth = Math.min(312, viewport.w - 32);
  const placeLeft = bubbleAnchor.x > viewport.w - bubbleWidth - containerWidth - 28;
  const bubbleLeft = isMobile
    ? Math.max(16, viewport.w - bubbleWidth - 16)
    : clamp(
        placeLeft ? bubbleAnchor.x - bubbleWidth - 14 : bubbleAnchor.x + containerWidth + 14,
        16,
        viewport.w - bubbleWidth - 16
      );
  const bubbleTop = isMobile
    ? Math.max(72, bubbleAnchor.y - 210)
    : clamp(bubbleAnchor.y - 28, 72, viewport.h - 235);

  return (
    <>
      {/* Persistent Floating Mr. Palapa Character + Floating "Ask Mr. Palapa" label */}
      <div
        ref={avatarWrapperRef}
        className="pointer-events-none fixed left-0 top-0 z-40 will-change-transform"
        style={{ width: containerWidth, height: robotSize + 34 }}
      >
        <MrPalapaAvatar
          animationState={animationState}
          size={robotSize}
          tiltDeg={tiltDeg}
          isChatOpen={isChatOpen}
          onPointerDown={handleAvatarPointerDown}
          onClick={handleAvatarClick}
        />
      </div>

      {/* Futuristic Idle Chat Textbox: "May I Assist you?" */}
      {!isChatOpen && (
        <MrPalapaSpeechBubble
          speech={speechBubble}
          left={bubbleLeft}
          top={bubbleTop}
          width={bubbleWidth}
          equipmentSuggestion={primaryEquipmentSuggestion}
          onSelectSuggestion={(prompt) => handleSendMessage(prompt)}
          onSendMessage={handleSendMessage}
          onOpenChat={handleOpenChat}
          onDismiss={dismissSpeechBubble}
          onDisableGreetings={() => {
            onUpdateSettings({ ...settings, proactiveGreetings: false });
            dismissSpeechBubble();
          }}
          onInteractionChange={(active) => {
            promptHoverRef.current = active;
            setPromptInteractive(active);
          }}
        />
      )}

      {/* Ask Mr. Palapa Floating Chat Panel */}
      <MrPalapaChatPanel
        open={isChatOpen}
        activeNav={activeNav}
        activeEquipmentContext={activeEquipmentContext}
        animationState={animationState}
        processingMessage={processingMessage}
        motionMode={motionMode}
        isMobile={isMobile}
        documents={documents}
        selectedDocIds={selectedDocIds}
        activeConversation={activeConversation}
        sending={sending}
        error={error}
        lastFailedQuery={lastFailedQuery}
        onToggleDocument={handleToggleDocument}
        onSelectAllDocuments={() => setSelectedDocIds(processedDocs.map((d) => d.id))}
        onClearDocuments={() => setSelectedDocIds([])}
        onSendMessage={handleSendMessage}
        onInputFocusOrType={() => {
          if (!sending) setListening();
        }}
        onInputBlurEmpty={() => {
          if (!sending) setIdle();
        }}
        onToggleMotionMode={() => {
          physicsRef.current.customPinned = false;
          setMotionMode((prev) => (prev === 'docked' ? 'follow' : 'docked'));
        }}
        onMinimize={() => {
          setIsChatOpen(false);
          setIdle();
        }}
        onClose={() => {
          setIsChatOpen(false);
          setIsHidden(true);
          setIdle();
        }}
        onOpenFullAssistant={() => {
          setIsChatOpen(false);
          onNavigate('assistant');
        }}
        onNavigateToKnowledge={() => {
          setIsChatOpen(false);
          onNavigate('knowledge');
        }}
        onNavigateToAnalysis={() => {
          setIsChatOpen(false);
          onNavigate('analysis');
        }}
        onPreviewCitation={onPreviewCitation}
      />
    </>
  );
}
