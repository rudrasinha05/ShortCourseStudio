"use client";

import {useEffect, useRef, useState, type FormEvent} from "react";
import {Mic, Volume2, X} from "lucide-react";

type ModelSession = {
  prompt(text: string): Promise<string>;
  destroy(): void;
};
type ModelOptions = {
  expectedInputs: {type: "text"; languages: string[]}[];
  expectedOutputs: {type: "text"; languages: string[]}[];
  initialPrompts: {role: "system"; content: string}[];
};
type Recognition = {
  lang: string;
  onresult: ((event: {results: ArrayLike<ArrayLike<{transcript: string}>>}) => void) | null;
  onerror: ((event: {error: string}) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};
type VoiceWindow = Window & {
  LanguageModel?: {
    availability(options: ModelOptions): Promise<string>;
    create(options: ModelOptions): Promise<ModelSession>;
  };
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};
type Course = {title: string; track: string; level: string; blurb: string; fee: string; status: string};

export function VoiceAssistant({courses}: {courses: Course[]}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const session = useRef<ModelSession | null>(null);
  const recognition = useRef<Recognition | null>(null);
  const generation = useRef(0);
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<{question: string; answer: string}[]>([]);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);

  function release() {
    generation.current++;
    recognition.current?.abort();
    recognition.current = null;
    session.current?.destroy();
    session.current = null;
    window.speechSynthesis?.cancel();
  }

  useEffect(() => () => release(), []);

  function listen() {
    if (listening) {
      recognition.current?.stop();
      return;
    }
    const browser = window as VoiceWindow;
    const Speech = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
    if (!Speech) {
      setStatus("Voice input is unavailable in this browser. You can type your question.");
      return;
    }
    window.speechSynthesis?.cancel();
    const current = new Speech();
    recognition.current = current;
    current.lang = "en-IN";
    current.onresult = (event) => {
      if (recognition.current !== current) return;
      setQuestion(event.results[0][0].transcript.slice(0, 500));
      setStatus("Review your question, then select Send.");
    };
    current.onerror = (event) => {
      if (recognition.current !== current) return;
      setStatus(event.error === "not-allowed"
        ? "Allow microphone access in your browser, or type your question."
        : "Voice input could not capture your question. Try again or type it.");
    };
    current.onend = () => {
      if (recognition.current !== current) return;
      recognition.current = null;
      setListening(false);
      setStatus((value) => value === "Listening…" ? "Try the microphone again or type your question." : value);
    };
    try {
      current.start();
      setListening(true);
      setStatus("Listening…");
    } catch {
      recognition.current = null;
      setStatus("Could not start the microphone. You can type your question.");
    }
  }

  function speak(answer: string) {
    if (!window.speechSynthesis) {
      setStatus("Spoken playback is unavailable in this browser.");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(answer);
    utterance.lang = "en-IN";
    window.speechSynthesis.speak(utterance);
  }

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = question.trim();
    if (!text || busy || listening) return;
    const model = (window as VoiceWindow).LanguageModel;
    if (!model) {
      setStatus("AI chat requires a desktop Chrome browser with built-in AI support.");
      return;
    }
    const request = ++generation.current;
    setBusy(true);
    try {
      if (!session.current) {
        const options: ModelOptions = {
          expectedInputs: [{type: "text", languages: ["en"]}],
          expectedOutputs: [{type: "text", languages: ["en"]}],
          initialPrompts: [{
            role: "system",
            content: "You are the Short Course Studio course guide. Reply in plain English in at most 80 words for spoken playback. Use only the public catalogue below for course details. Applications can be checked in the Student Portal. For other details, direct the user to the Help page or the course page. Do not invent deadlines or offer account access. Public catalogue: " + JSON.stringify(courses),
          }],
        };
        const availability = await model.availability(options);
        if (request !== generation.current) return;
        if (availability === "unavailable") {
          setStatus("Built-in AI is unavailable on this device. You can browse the course catalogue or visit Help.");
          return;
        }
        setStatus(availability === "available" ? "Starting AI chat…" : "Preparing the browser’s AI model. The first download can take a few minutes.");
        const created = await model.create(options);
        if (request !== generation.current) {
          created.destroy();
          return;
        }
        session.current = created;
      }
      setStatus("Finding an answer…");
      const answer = (await session.current.prompt(text)).trim();
      if (request !== generation.current) return;
      if (!answer) throw new Error("Empty reply");
      setMessages((previous) => [...previous, {question: text, answer}]);
      setQuestion("");
      setStatus("");
      speak(answer);
    } catch {
      if (request === generation.current) {
        session.current?.destroy();
        session.current = null;
        setStatus("AI chat could not answer. Try again or visit Help.");
      }
    } finally {
      if (request === generation.current) setBusy(false);
    }
  }

  return <>
    <button className="btn secondary" type="button" onClick={() => dialog.current?.showModal()}>
      <Mic size={16} aria-hidden="true"/> Voice assistant
    </button>
    <dialog ref={dialog} className="voice-assistant-dialog" aria-labelledby="voice-assistant-title" onClose={() => {
      release();
      setBusy(false);
      setListening(false);
      setStatus("");
      setQuestion("");
      setMessages([]);
    }}>
      <header className="voice-assistant-header">
        <h2 id="voice-assistant-title">Course voice assistant</h2>
        <button className="btn secondary" type="button" aria-label="Close voice assistant" onClick={() => dialog.current?.close()}><X size={18} aria-hidden="true"/></button>
      </header>
      <p>Ask in English about courses, fees or applications. AI replies use your browser’s built-in model.</p>
      <div className="voice-assistant-messages" role="log" aria-label="Conversation">
        {messages.map(({question, answer}, index) => <article key={index}>
          <p><strong>You</strong> {question}</p>
          <p><strong>Assistant</strong> {answer}</p>
          <button className="btn secondary" type="button" onClick={() => speak(answer)}><Volume2 size={16} aria-hidden="true"/> Replay</button>
        </article>)}
      </div>
      <form onSubmit={ask}>
        <label htmlFor="voice-question">Your question</label>
        <input id="voice-question" maxLength={500} value={question} onChange={(event) => setQuestion(event.target.value)} disabled={busy}/>
        <div className="actions">
          <button className="btn secondary" type="button" aria-pressed={listening} onClick={listen} disabled={busy}>
            <Mic size={16} aria-hidden="true"/> {listening ? "Stop listening" : "Use microphone"}
          </button>
          <button className="btn primary" disabled={busy || listening || !question.trim()}>Send</button>
        </div>
      </form>
      <p role="status">{status}</p>
      <a className="textlink" href="/help">Help &amp; support</a>
    </dialog>
  </>;
}
