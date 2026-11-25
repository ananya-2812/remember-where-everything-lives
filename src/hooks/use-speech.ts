import { useCallback, useEffect, useRef, useState } from "react";

type Rec = {
  lang: string; interimResults: boolean; continuous: boolean;
  start: () => void; stop: () => void; abort: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null;
};

export function useSpeech(lang: string) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<Rec | null>(null);

  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    setSupported(Boolean(w["SpeechRecognition"] || w["webkitSpeechRecognition"]));
  }, []);

  const listen = useCallback(
    (onFinal: (text: string) => void) => {
      const w = window as unknown as Record<string, new () => Rec>;
      const Ctor = w["SpeechRecognition"] ?? w["webkitSpeechRecognition"];
      if (!Ctor) return;
      window.speechSynthesis?.cancel();
      const rec = new Ctor();
      rec.lang = lang; rec.interimResults = true; rec.continuous = false;
      let finalText = "";
      rec.onresult = (e) => {
        let text = "";
        for (let i = 0; i < e.results.length; i++) {
          const r = e.results[i];
          if (!r) continue;
          text += r[0]?.transcript ?? "";
          if (r.isFinal) finalText = text;
        }
        setInterim(text);
      };
      rec.onerror = (e) => {
        setError(e.error === "not-allowed" ? "Microphone access was blocked. Allow it in your browser, or type instead." : "I didn't catch that. Please try again.");
      };
      rec.onend = () => {
        setListening(false);
        setInterim("");
        if (finalText.trim()) onFinal(finalText.trim());
      };
      setError(null);
      recRef.current = rec;
      setListening(true);
      rec.start();
    },
    [lang],
  );

  const stop = useCallback(() => recRef.current?.stop(), []);

  const speak = useCallback(
    (text: string) => {
      if (typeof window === "undefined" || !window.speechSynthesis) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang; u.rate = 1;
      window.speechSynthesis.speak(u);
    },
    [lang],
  );

  return { supported, listening, interim, error, listen, stop, speak };
}
