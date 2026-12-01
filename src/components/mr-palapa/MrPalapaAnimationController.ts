import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ActiveEquipmentContext,
  DocumentSummary,
  NavSection,
} from '../../types';

export type MrPalapaAnimationState =
  | 'idle'
  | 'greeting'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'success'
  | 'error';

export type MrPalapaMotionMode = 'docked' | 'follow';

export interface MrPalapaSpeechState {
  visible: boolean;
  title: string;
  message: string;
  variant: 'greeting' | 'thinking' | 'success' | 'error';
}

const CONTEXTUAL_GREETINGS: Record<NavSection, string> = {
  dashboard: 'Welcome! What would you like to explore today?',
  knowledge: 'Would you like me to help you find something in your technical documents?',
  analysis: 'Need help analyzing an equipment problem?',
  history: 'Would you like to revisit a previous analysis?',
  assistant: 'Ready when you are. Ask Mr. Palapa about your uploaded documents.',
};

const PROACTIVE_GREETINGS = [
  'Hi! Can I help you with something?',
  'Need assistance with your technical work?',
  "Hello! I'm here if you need help.",
];

const THINKING_MESSAGES = [
  'Searching your technical documents...',
  'Let me analyze that...',
  'Preparing your answer...',
];

const IDLE_GREETING_DELAY_MS = 2500;

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return (
    tag === 'input' ||
    tag === 'textarea' ||
    tag === 'select' ||
    target.isContentEditable
  );
}

export interface EquipmentPromptSuggestion {
  label: string;
  prompt: string;
}

export function getContextualGreeting(
  nav: NavSection,
  equipmentContext?: ActiveEquipmentContext | null
): string {
  if (nav === 'analysis' && equipmentContext?.equipmentTag) {
    return `Inspecting ${equipmentContext.equipmentTag}? I can suggest troubleshooting checks from your uploaded documents.`;
  }
  return CONTEXTUAL_GREETINGS[nav] ?? PROACTIVE_GREETINGS[0];
}

export function buildEquipmentTroubleshootingPrompts(
  equipmentContext: ActiveEquipmentContext | null | undefined,
  documents: DocumentSummary[]
): EquipmentPromptSuggestion[] {
  if (!equipmentContext?.equipmentTag) return [];

  const tag = equipmentContext.equipmentTag;
  const category = equipmentContext.equipmentCategory;
  const problem = equipmentContext.problemCategory;
  const symptoms = equipmentContext.reportedSymptoms;

  const hasMatchingDoc = documents.some(
    (d) =>
      d.status === 'Processed' &&
      (d.equipmentTag?.toLowerCase() === tag.toLowerCase() ||
        d.name.toLowerCase().includes(tag.split('-')[0].toLowerCase()))
  );

  const suggestions: EquipmentPromptSuggestion[] = [
    {
      label: `First troubleshooting checks for ${tag}`,
      prompt: `For ${tag}${category ? ` (${category})` : ''}, what initial troubleshooting and verification checks are recommended in the uploaded documents?`,
    },
  ];

  if (symptoms) {
    suggestions.push({
      label: `Analyze possible causes for ${tag} symptoms`,
      prompt: `Based on the uploaded documents, what possible causes and distinguishing checks correspond to ${tag} experiencing: "${symptoms}"?`,
    });
  } else if (problem) {
    suggestions.push({
      label: `Common ${problem.toLowerCase()} failure modes on ${tag}`,
      prompt: `What ${problem.toLowerCase()} failure modes or inspection criteria are documented for ${tag}${category ? ` (${category})` : ''}?`,
    });
  }

  suggestions.push({
    label: `Safety & LOTO precautions for ${tag}`,
    prompt: `What safety precautions, thermal/pressure hazards, and LOTO requirements apply before inspecting ${tag}?`,
  });

  suggestions.push({
    label: hasMatchingDoc
      ? `Maintenance history & limits for ${tag}`
      : `Information needed before diagnosing ${tag}`,
    prompt: hasMatchingDoc
      ? `Find documented maintenance history, operating limits, and prior findings related to ${tag}.`
      : `What field measurements and missing data should I collect for ${tag} before confirming a root cause?`,
  });

  return suggestions;
}

export function useMrPalapaAnimationController(options: {
  activeNav: NavSection;
  activeEquipmentContext?: ActiveEquipmentContext | null;
  proactiveGreetingsEnabled: boolean;
  isChatOpen: boolean;
  isHidden: boolean;
}) {
  const {
    activeNav,
    activeEquipmentContext,
    proactiveGreetingsEnabled,
    isChatOpen,
    isHidden,
  } = options;

  const [animationState, setAnimationState] = useState<MrPalapaAnimationState>('idle');
  const [processingMessage, setProcessingMessage] = useState<string>(THINKING_MESSAGES[0]);
  const [speechBubble, setSpeechBubble] = useState<MrPalapaSpeechState>({
    visible: false,
    title: 'Mr. Palapa',
    message: '',
    variant: 'greeting',
  });

  const dismissedForNavRef = useRef<string | null>(null);
  const stateTimerRef = useRef<number | null>(null);
  const promptInteractiveRef = useRef<boolean>(false);

  const clearTransientTimer = useCallback(() => {
    if (stateTimerRef.current !== null) {
      window.clearTimeout(stateTimerRef.current);
      stateTimerRef.current = null;
    }
  }, []);

  // Cycle realistic processing status messages while thinking
  useEffect(() => {
    if (animationState !== 'thinking') return;
    let idx = 0;
    setProcessingMessage(THINKING_MESSAGES[0]);
    const interval = window.setInterval(() => {
      idx = (idx + 1) % THINKING_MESSAGES.length;
      setProcessingMessage(THINKING_MESSAGES[idx]);
    }, 2400);
    return () => window.clearInterval(interval);
  }, [animationState]);

  // Reset dismissed-per-module flag when navigating modules
  useEffect(() => {
    dismissedForNavRef.current = null;
  }, [activeNav]);

  // Hide proactive greeting bubble if disabled or chat opens
  useEffect(() => {
    if (!proactiveGreetingsEnabled && speechBubble.variant === 'greeting' && speechBubble.visible) {
      setSpeechBubble((prev) => ({ ...prev, visible: false }));
      if (animationState === 'greeting') {
        setAnimationState('idle');
      }
    }
  }, [proactiveGreetingsEnabled, speechBubble.variant, speechBubble.visible, animationState]);

  useEffect(() => {
    if (isChatOpen && speechBubble.variant === 'greeting' && speechBubble.visible) {
      setSpeechBubble((prev) => ({ ...prev, visible: false }));
    }
  }, [isChatOpen, speechBubble.variant, speechBubble.visible]);

  // Idle detection -> futuristic "May I Assist you?" textbox when screen is still
  useEffect(() => {
    if (!proactiveGreetingsEnabled || isChatOpen || isHidden) {
      return;
    }

    let idleTimer: number | null = null;

    const scheduleGreeting = () => {
      if (idleTimer !== null) window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        if (!proactiveGreetingsEnabled || isChatOpen || isHidden) return;
        if (isTypingTarget(document.activeElement)) {
          scheduleGreeting();
          return;
        }
        if (dismissedForNavRef.current === activeNav) {
          return;
        }

        const contextMessage = getContextualGreeting(activeNav, activeEquipmentContext);

        setAnimationState('greeting');
        setSpeechBubble({
          visible: true,
          title: 'May I Assist you?',
          message: contextMessage,
          variant: 'greeting',
        });
      }, IDLE_GREETING_DELAY_MS);
    };

    const onActivity = (e: Event) => {
      if (promptInteractiveRef.current) return;
      if (isTypingTarget(e.target)) {
        scheduleGreeting();
        return;
      }
      scheduleGreeting();
    };

    scheduleGreeting();
    window.addEventListener('pointermove', onActivity, { passive: true });
    window.addEventListener('pointerdown', onActivity, { passive: true });
    window.addEventListener('keydown', onActivity, { passive: true });
    window.addEventListener('scroll', onActivity, { passive: true });

    return () => {
      if (idleTimer !== null) window.clearTimeout(idleTimer);
      window.removeEventListener('pointermove', onActivity);
      window.removeEventListener('pointerdown', onActivity);
      window.removeEventListener('keydown', onActivity);
      window.removeEventListener('scroll', onActivity);
    };
  }, [
    activeNav,
    activeEquipmentContext?.equipmentTag,
    proactiveGreetingsEnabled,
    isChatOpen,
    isHidden,
  ]);

  const setListening = useCallback(() => {
    clearTransientTimer();
    setAnimationState('listening');
  }, [clearTransientTimer]);

  const setThinking = useCallback(() => {
    clearTransientTimer();
    setAnimationState('thinking');
  }, [clearTransientTimer]);

  const setSpeakingSuccess = useCallback(
    (confirmMessage = "Done! I've found the relevant information.") => {
      clearTransientTimer();
      setAnimationState('success');
      if (!isChatOpen) {
        setSpeechBubble({
          visible: true,
          title: 'Mr. Palapa',
          message: confirmMessage,
          variant: 'success',
        });
      }
      stateTimerRef.current = window.setTimeout(() => {
        setAnimationState(isChatOpen ? 'speaking' : 'idle');
      }, 2200);
    },
    [clearTransientTimer, isChatOpen]
  );

  const setErrorState = useCallback(
    (errorText?: string) => {
      clearTransientTimer();
      setAnimationState('error');
      if (!isChatOpen && errorText) {
        setSpeechBubble({
          visible: true,
          title: 'Mr. Palapa',
          message: errorText,
          variant: 'error',
        });
      }
    },
    [clearTransientTimer, isChatOpen]
  );

  const setIdle = useCallback(() => {
    clearTransientTimer();
    setAnimationState('idle');
  }, [clearTransientTimer]);

  const dismissSpeechBubble = useCallback(() => {
    dismissedForNavRef.current = activeNav;
    promptInteractiveRef.current = false;
    setSpeechBubble((prev) => ({ ...prev, visible: false }));
    if (animationState === 'greeting') {
      setAnimationState('idle');
    }
  }, [activeNav, animationState]);

  const hideGreetingOnMove = useCallback(() => {
    if (promptInteractiveRef.current) return;
    setSpeechBubble((prev) => (prev.visible && prev.variant === 'greeting' ? { ...prev, visible: false } : prev));
    if (animationState === 'greeting') {
      setAnimationState('idle');
    }
  }, [animationState]);

  const setPromptInteractive = useCallback((interactive: boolean) => {
    promptInteractiveRef.current = interactive;
  }, []);

  useEffect(() => () => clearTransientTimer(), [clearTransientTimer]);

  return {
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
  };
}
