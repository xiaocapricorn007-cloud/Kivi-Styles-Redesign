import { useState, useEffect, useRef } from 'react';
import { transformText } from './transformEngine';
import { readSetting } from './storage';

export type Mode = 'Formal' | 'Casual' | 'Developer' | 'Prompts' | string;
export const MODES: Mode[] = ['Formal', 'Casual', 'Developer', 'Prompts'];

// One hold of the talk key: what was heard, and the last rewrite asked for.
interface Session {
  text: string;
  asked: string;
  answer: Promise<string>;
  isOpen: boolean;
}
const newSession = (isOpen: boolean): Session => ({ text: '', asked: '', answer: Promise.resolve(''), isOpen });

export function useKiviInput() {
  const [isAltPressed, setIsAltPressed] = useState(false);
  const [mode, setModeState] = useState<Mode>(() => {
    try {
      return (localStorage.getItem('whispurr_mode') as Mode) || 'Formal';
    } catch (e) {
      return 'Formal';
    }
  });
  const [degree, setDegreeState] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('whispurr_degree');
      return saved ? Number(saved) : 2;
    } catch (e) {
      return 2;
    }
  });

  const setMode = (newMode: Mode | ((prev: Mode) => Mode)) => {
    setModeState(prev => {
      const next = typeof newMode === 'function' ? newMode(prev) : newMode;
      try {
        localStorage.setItem('whispurr_mode', next);
      } catch (e) {}
      return next;
    });
  };

  const setDegree = (newDegree: number | ((prev: number) => number)) => {
    setDegreeState(prev => {
      const next = typeof newDegree === 'function' ? newDegree(prev) : newDegree;
      try {
        localStorage.setItem('whispurr_degree', String(next));
      } catch (e) {}
      return next;
    });
  };

  const [transcript, setTranscript] = useState('');
  const [translatedText, setTranslatedText] = useState('');
  
  const [isLoading, setIsLoading] = useState(false);
  
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recognitionRef = useRef<any>(null);
  const isKeyDownRef = useRef(false);

  // The recogniser lives as long as the app, so it reads the current mode and script from here.
  const settingsRef = useRef({ mode, degree });
  settingsRef.current = { mode, degree };

  // sessionRef is the latest hold of the talk key, runningRef the one the recogniser is working on.
  // They differ for a moment when the key is pressed again before the recogniser has finished.
  const sessionRef = useRef(newSession(false));
  const runningRef = useRef<Session | null>(null);
  // Replies that came back while the next hold was still open.
  const lateRef = useRef<string[]>([]);

  const run = () => {
    try {
      recognitionRef.current?.start();
      runningRef.current = sessionRef.current;
    } catch (err) {
      // Still finishing the last hold: onend starts this one
    }
  };

  // Initialize Web Speech API
  useEffect(() => {
    if (!('webkitSpeechRecognition' in window)) return;
    const recognition = new (window as any).webkitSpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    const rewrite = (session: Session) => {
      const { mode, degree } = settingsRef.current;
      const asked = `${mode}|${degree}|${session.text}`;
      if (session.asked !== asked) {
        session.asked = asked;
        session.answer = transformText(session.text, mode, degree);
      }
      return session.answer;
    };

    recognition.onresult = (event: any) => {
      const session = runningRef.current;
      if (!session) return;
      let currentText = '';
      for (let i = 0; i < event.results.length; ++i) {
        currentText += event.results[i][0].transcript;
      }
      session.text = currentText.trim();
      setTranscript(session.text);

      // Ask for the rewrite during a pause, so it is usually ready when the key is released.
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        if (session.text) rewrite(session);
      }, 300);
    };

    recognition.onerror = (event: any) => {
      console.warn("Speech Recognition Error:", event.error);
    };

    // The last words can arrive after stop(), so the text is only handed over once the recogniser has ended.
    recognition.onend = async () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      const session = runningRef.current;
      runningRef.current = null;
      if (!session) return;
      if (session !== sessionRef.current && sessionRef.current.isOpen) run();

      const isLatest = () => session === sessionRef.current;
      if (session.text) {
        if (isLatest()) setIsLoading(true);
        lateRef.current.push(await rewrite(session));
      }
      if (isLatest()) {
        session.isOpen = false;
        setIsLoading(false);
      }
      if (!sessionRef.current.isOpen && lateRef.current.length) {
        setTranslatedText(lateRef.current.splice(0).join('\n'));
      }
    };

    recognitionRef.current = recognition;
    return () => {
      recognition.onend = null;
      try { recognition.stop(); } catch (e) {}
    };
  }, []);

  const startTalking = () => {
    sessionRef.current = newSession(true);
    setIsAltPressed(true);
    setIsLoading(false);
    setTranscript('');
    setTranslatedText('');
    run();
  };

  const stopTalking = () => {
    setIsAltPressed(false);
    if (runningRef.current !== sessionRef.current) sessionRef.current.isOpen = false; // released before it could start
    else if (sessionRef.current.text) setIsLoading(true); // the last words are still on their way
    try {
      recognitionRef.current?.stop();
    } catch (err) {
      // Already stopped
    }
  };

    // Handle Talk key down/up
  useEffect(() => {
    const formatKey = (eKey: string) => {
      let key = eKey;
      if (key === ' ') key = 'Space';
      else if (key === 'Control') key = 'Ctrl';
      else if (key === 'Meta') key = 'Cmd';
      if (key.length === 1) key = key.toUpperCase();
      return key;
    };

    const isTalkKey = (e: KeyboardEvent) => formatKey(e.key) === readSetting('whispurr_talk', 'Alt');

    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isTalkKey(e) || e.repeat) return;
      isKeyDownRef.current = true;
      startTalking();
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (!isTalkKey(e)) return;
      isKeyDownRef.current = false;
      stopTalking();
    };

    // After Alt+Tab the key-up goes to another window, which would leave the microphone on.
    const handleBlur = () => {
      if (!isKeyDownRef.current) return;
      isKeyDownRef.current = false;
      stopTalking();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, []);

  const toggleListening = () => {
    if (isLoading) return;
    if (isAltPressed) stopTalking();
    else startTalking();
  };

  return {
    isAltPressed,
    transcript,
    translatedText,
    isLoading,
    mode,
    setMode,
    degree,
    setDegree,
    toggleListening,
  };
}
