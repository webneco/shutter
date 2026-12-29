"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Item } from "@/lib/card";
import { startLiveCall, type LiveCall, type Said } from "@/lib/call";
import { checkCoworkConnector, type ListedTool } from "@/lib/cowork-check";
import { dayOf, loadKept, mark, saveKept, type Kept } from "@/lib/days";
import { MAX_CHANGE, askPlanner, plannerReady, type PlannedDay, type PlanStep } from "@/lib/week";
import { LANGUAGES, languageOf, type Language } from "@/lib/languages";
import { readPrefill, SHUTTER_URL } from "@/lib/link";
import { doubtForTalk, REMINDER_CHANNELS, REMINDER_TIMES, reminderFor, type ReminderChannel, type ReminderTime } from "@/lib/reminder";
import { shrink } from "@/lib/photo";
import { Mic, MicError, MAX_ANSWER_SECONDS, audioContext, openAnswer, openLine, toWav } from "@/lib/sound";
import type { Video } from "@/lib/scene/export";
import type { Fonts } from "@/lib/scene/frame";
import { bell } from "@/lib/scene/effects";
import { LiveShop, type Hello } from "@/lib/scene/live";
import { openWorld } from "@/lib/world/open";
import { RATE, guessWords, layOut, timeWords, type Film, type Spoken } from "@/lib/scene/timeline";
import { SAMPLE } from "@/lib/sample";
import { TalkError, askForCoach, askForPost, askForSubtitles, callCustomer, dub, fetchSample, liveCallReady, readCard, sayGoods, sendAnswer, sendTyped, sheGreets } from "@/lib/talk";
import { MAX_TYPED, readTyped } from "@/lib/typed";
import type { Coach, CustomerLine, HookStyle, Post, TalkAnswered, Voice, Who } from "@/lib/types";
import { PROBLEMS, WORDS, type Tongue } from "@/lib/words";
import { Days } from "./Days";
import { Icon } from "./Icon";
import styles from "./Shop.module.css";

/** Her voice was picked by ear from four. The uncle is drawn and voiced too. */
const WHO: Who = "aunty";

/** English brings in buyers from other states. A talk in English gets Hindi. */
const otherLanguage = (spoken: Language): Language => (spoken === "en-IN" ? "hi-IN" : "en-IN");

const nameOf = (l: (typeof LANGUAGES)[number]) => (l.native === l.name ? l.name : `${l.native} (${l.name})`);

/** Naming the goods takes a few seconds. */
const MAX_SAY_MS = 9000;

type Dub = { lines: Spoken[]; post: Post | null };

type Phase = "shut" | "coming" | "asking" | "turn" | "recording" | "thinking" | "film" | "call";

type CallStage = "connecting" | "live" | "speaking" | "listening" | "ended";

const wide = () => window.matchMedia("(min-width: 860px)").matches;
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function readFonts(): Fonts {
  const css = getComputedStyle(document.body);
  return { sign: css.getPropertyValue("--sign").trim(), text: css.getPropertyValue("--text").trim() };
}

/** A canvas can't wait for a font by itself, so the letters it needs are fetched first. */
async function loadFonts(fonts: Fonts, text: string) {
  await Promise.all([
    document.fonts.load(`400 80px ${fonts.sign}`, text),
    document.fonts.load(`800 80px ${fonts.text}`, text),
    document.fonts.load(`600 36px ${fonts.text}`, text),
  ]).catch(() => undefined);
}

async function aiSpoken(by: Spoken["by"], { text, mood }: Pick<Spoken, "text" | "mood">, voice: Voice): Promise<Spoken> {
  const { samples, cut } = await openLine(voice.audio);
  const heard = voice.words.map((w) => ({ ...w, start: Math.max(0, w.start - cut), end: Math.max(0, w.end - cut) }));
  return { by, text, mood, samples, words: timeWords(text, heard, samples.length / RATE), read: by === "owner" };
}
const customerSpoken = (line: CustomerLine) => aiSpoken("customer", line, line);

/** Whether this device has a microphone at all. The browser says so without asking for permission. */
async function hasMic(): Promise<boolean> {
  const devices = await navigator.mediaDevices?.enumerateDevices().catch(() => null);
  return devices ? devices.some((d) => d.kind === "audioinput") : !!navigator.mediaDevices;
}

export function Shop() {
  const [tongue, setTongue] = useState<Tongue>("en");
  const [phase, setPhase] = useState<Phase>("shut");
  const [sells, setSells] = useState("");
  const [price, setPrice] = useState("");
  /** What the rate card photo holds. */
  const [items, setItems] = useState<Item[]>([]);
  const [reading, setReading] = useState(false);
  const [hasCard, setHasCard] = useState(false);
  const [saying, setSaying] = useState<"" | "on" | "wait">("");
  const [language, setLanguage] = useState<Language>("hi-IN");
  const [problem, setProblem] = useState("");
  const [lines, setLines] = useState<Spoken[]>([]);
  const [seconds, setSeconds] = useState(0);
  /** The last answer was given over a loud room, so a word may be wrong. */
  const [noisy, setNoisy] = useState(false);
  /** The owner types the answers, because there is no microphone or they would rather not speak. */
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState("");
  /** The typed answer was put into the language of the talk, so the owner is shown what it became. */
  const [rewritten, setRewritten] = useState(false);
  /** They tapped "Not right?", and are asked once more before the last answer is dropped. */
  const [goingBack, setGoingBack] = useState(false);
  /** The finished sample talk is on, in place of the owner's own. */
  const [sample, setSample] = useState<"" | "wait" | "on">("");

  const [post, setPost] = useState<Post | null>(null);
  const [shopName, setShopName] = useState("");
  const [photo, setPhoto] = useState<ImageBitmap | null>(null);
  const [second, setSecond] = useState<Language | "">("");
  const [secondLines, setSecondLines] = useState<string[] | null>(null);
  /** The language of the voices. Empty is the talk as it was. */
  const [voices, setVoices] = useState<Language | "">("");
  const [dubs, setDubs] = useState<Partial<Record<Language, Dub>>>({});
  const [dubbing, setDubbing] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  /** Token Factory's other openings, advice and tomorrow's doubts. Missing when it couldn't write them. */
  const [coach, setCoach] = useState<Coach | null>(null);
  const [coaching, setCoaching] = useState(false);
  const [style, setStyle] = useState<HookStyle | "">("");
  const [dubCoach, setDubCoach] = useState<Coach | null>(null);
  const [liveReady, setLiveReady] = useState(false);
  const [callStage, setCallStage] = useState<CallStage>("connecting");
  const [callSaid, setCallSaid] = useState<Said[]>([]);
  const call = useRef<LiveCall | null>(null);
  const [video, setVideo] = useState<(Video & { url: string }) | null>(null);
  /** The days the owner posted. Null until the page has looked in this browser. */
  const [kept, setKept] = useState<Kept | null>(null);
  const [copied, setCopied] = useState(false);

  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef<LiveShop | null>(null);
  const mic = useRef<Mic | null>(null);
  const fonts = useRef<Fonts | null>(null);
  const meter = useRef<HTMLButtonElement>(null);
  const state = useRef("");
  /** The state before the last answer, so that answer can be given again. */
  const before = useRef("");
  /** Changes when the shop closes, so late replies from the old talk are dropped. */
  const visit = useRef(0);
  const phaseNow = useRef<Phase>("shut");
  phaseNow.current = phase;
  const hellos = useRef<Partial<Record<Language, Hello>>>({});
  const finish = useRef<() => void>(() => {});
  /** What the form held before the sample talk was opened. */
  const own = useRef<{ sells: string; price: string; language: Language } | null>(null);
  /** The film starts by itself as soon as it can be shown. */
  const startFilm = useRef(false);
  const finishSay = useRef<() => void>(() => {});

  const t = WORDS[tongue];
  const say = useCallback((key: keyof (typeof PROBLEMS)["en"]) => setProblem(PROBLEMS[tongue][key]), [tongue]);

  useEffect(() => {
    if (/^(hi|mr)\b/.test(navigator.language)) setTongue("hi");
  }, []);
  useEffect(() => {
    document.documentElement.lang = tongue;
  }, [tongue]);
  // Her namaste in the chosen language. She greets with folded hands alone when it can't be had.
  useEffect(() => {
    if (hellos.current[language]) return;
    const soon = setTimeout(() => {
      sheGreets(language)
        .then((hello) => (hellos.current[language] = hello))
        .catch(() => undefined);
    }, 700);
    return () => clearTimeout(soon);
  }, [language]);
  // The bell on the counter says whose turn it is.
  useEffect(() => {
    if (phase === "turn") bell();
  }, [phase]);
  useEffect(() => {
    live.current?.chat(phase === "call" && callStage === "speaking");
  }, [phase, callStage]);
  useEffect(() => setGoingBack(false), [phase]);
  useEffect(() => {
    void hasMic().then((found) => {
      if (!found) setTyping(true);
    });
  }, []);

  useEffect(() => setKept(loadKept()), []);
  function keep(days: Kept) {
    setKept(days);
    saveKept(days);
  }

  // A link from a Cowork reminder opens the shop with the goods, the price and the language filled in.
  useEffect(() => {
    const filled = readPrefill(window.location.search);
    if (!filled) return;
    if (filled.sells) {
      setSells(filled.sells);
      setPrice(filled.price);
    }
    if (filled.language) setLanguage(filled.language);
  }, []);

  useEffect(() => {
    const el = canvas.current!;
    fonts.current = readFonts();
    const shop = new LiveShop(el, fonts.current, calm());
    live.current = shop;
    mic.current = new Mic();
    void liveCallReady().then(setLiveReady);
    shop.onFilmEnd = () => setPlaying(false);
    if (wide()) shop.peek(WHO);
    let here = true;
    void openWorld().then((opened) => {
      if (opened && here) shop.useWorld(opened);
    });
    const fit = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      shop.low = !wide();
      if (width && height) shop.resize(width, height);
    });
    fit.observe(el.parentElement!);
    const point = (e: PointerEvent) => {
      if (e.pointerType === "mouse") shop.pointer = [(e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1];
    };
    window.addEventListener("pointermove", point, { passive: true });
    return () => {
      here = false;
      fit.disconnect();
      window.removeEventListener("pointermove", point);
      shop.destroy();
      mic.current?.release();
    };
  }, []);

  // A link can open the finished sample talk. It waits for a tap to play, since a page can't start sound by itself.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("sample")) void openSample(false);
  }, []);

  const explain = useCallback(
    (error: unknown) => {
      if (error instanceof TalkError) say(error.problem);
      else if (error instanceof MicError && error.reason !== "silent") say(`mic_${error.reason}`);
      else if (error instanceof MicError) setProblem(t.again);
      else say("broken");
    },
    [say, t.again],
  );

  /** Without a microphone the talk goes on in writing. */
  function micFailed(error: unknown) {
    if (error instanceof MicError && error.reason !== "silent") setTyping(true);
    explain(error);
  }

  function dropDubs() {
    setVoices("");
    setDubs({});
    setDubbing(null);
    setDubCoach(null);
    setStyle("");
  }

  function closeShop() {
    visit.current++;
    // The link opened the sample once. After that a reload should keep the visitor in their own shop.
    const link = new URL(window.location.href);
    if (link.searchParams.has("sample")) {
      link.searchParams.delete("sample");
      window.history.replaceState(null, "", link);
    }
    void call.current?.stop().catch(() => undefined);
    call.current = null;
    mic.current?.release();
    live.current?.drop();
    if (wide()) live.current?.peek(WHO);
    if (video) URL.revokeObjectURL(video.url);
    setVideo(null);
    setProgress(null);
    setPlaying(false);
    setPost(null);
    setSecondLines(null);
    dropDubs();
    setLines([]);
    setProblem("");
    setCoach(null);
    setDubCoach(null);
    setStyle("");
    setTyped("");
    setPhase("shut");
    if (own.current) {
      setSells(own.current.sells);
      setPrice(own.current.price);
      setLanguage(own.current.language);
    }
    own.current = null;
    setSample("");
  }

  /** Shows a finished talk with its video, so anyone can see what comes out before they speak a word. */
  async function openSample(tapped: boolean) {
    if (tapped) audioContext();
    const mine = ++visit.current;
    const shop = live.current!;
    setProblem("");
    setSample("wait");
    try {
      const { voices, state: signed, before: earlier } = await fetchSample();
      const spoken = await Promise.all(SAMPLE.lines.map((line, i) => aiSpoken(line.by, line, voices[i]!)));
      await loadFonts(fonts.current!, SAMPLE.lines.map((l) => l.text + l.english).join(" ") + SAMPLE.post.hook);
      if (mine !== visit.current) return;
      own.current = { sells, price, language };
      state.current = signed;
      before.current = earlier;
      startFilm.current = tapped;
      setSells(SAMPLE.sells);
      setPrice("");
      setLanguage(SAMPLE.language);
      setLines(spoken);
      setNoisy(false);
      setPost(SAMPLE.post);
      setSecond("en-IN");
      setSample("on");
      shop.greeting = null;
      shop.stand(SAMPLE.who);
      window.scrollTo(0, 0);
      setPhase("film");
    } catch (error) {
      if (mine !== visit.current) return;
      setSample("");
      explain(error);
    }
  }

  function choose(item: Item) {
    setProblem("");
    setSells(item.name);
    setPrice(item.price);
  }

  async function startSaying() {
    setProblem("");
    audioContext();
    try {
      await mic.current!.start();
      setSaying("on");
    } catch (error) {
      micFailed(error);
    }
  }

  async function finishSaying() {
    setSaying("wait");
    try {
      const { raw } = await openAnswer(await mic.current!.stop());
      const item = await sayGoods(await toWav(raw), language);
      setItems((old) => [item, ...old.filter((o) => o.name !== item.name)].slice(0, 12));
      choose(item);
    } catch (error) {
      explain(error);
    } finally {
      mic.current?.release();
      setSaying("");
    }
  }
  useEffect(() => {
    finishSay.current = finishSaying;
  });
  useEffect(() => {
    if (saying !== "on") return;
    const stop = setTimeout(() => finishSay.current(), MAX_SAY_MS);
    return () => clearTimeout(stop);
  }, [saying]);

  async function openCard(file: File | undefined) {
    if (!file || reading) return;
    setProblem("");
    setReading(true);
    try {
      const found = await readCard(await shrink(file));
      setItems(found);
      setHasCard(true);
      choose(found[0]!);
    } catch (error) {
      if (error instanceof TalkError) say(error.problem);
      else say("card_unread");
    } finally {
      setReading(false);
    }
  }

  async function openShop(goods = sells, doubt?: string) {
    const what = goods.trim();
    if (what.length < 2) return say("bad_request");
    audioContext();
    const mine = ++visit.current;
    const shop = live.current!;
    setProblem("");
    setSample("");
    setLines([]);
    setPost(null);
    setPhase("coming");
    void loadFonts(fonts.current!, `${what}${hellos.current[language]?.text ?? ""}`);
    shop.greeting = hellos.current[language] ?? null;
    window.scrollTo(0, 0);
    shop.raise();
    try {
      const started = await callCustomer(what, price, language, WHO, doubt);
      const line = await customerSpoken(started.line);
      await loadFonts(fonts.current!, line.text);
      if (mine !== visit.current) return;
      state.current = started.state;
      await shop.enter(started.who);
      if (mine !== visit.current) return;
      setLines([line]);
      setPhase("asking");
      if (mine !== visit.current) return;
      await shop.say(line.words, line.mood, line.samples);
      if (mine === visit.current) setPhase((p) => (p === "asking" ? "turn" : p));
    } catch (error) {
      if (mine !== visit.current) return;
      shop.drop();
      if (wide()) shop.peek(WHO);
      setPhase("shut");
      explain(error);
    }
  }

  async function startAnswer() {
    setProblem("");
    live.current!.hush();
    try {
      await mic.current!.start();
    } catch (error) {
      return micFailed(error);
    }
    live.current!.wait("listening");
    setSeconds(0);
    setPhase("recording");
  }

  const finishAnswer = () =>
    react(async (sent) => {
      const { raw, samples, noisy: loud } = await openAnswer(await mic.current!.stop());
      live.current!.wait("thinking");
      const reply = await sendAnswer(sent, await toWav(raw));
      const { transcript: text, words } = reply.answer;
      return { reply, loud, answer: { by: "owner", text, mood: "doubt", samples, words: words.length ? words : guessWords(text, samples.length / RATE) } };
    });

  function sendWriting() {
    const text = readTyped(typed);
    if (!text) return say("type_more");
    setProblem("");
    live.current!.hush();
    void react(async (sent) => {
      live.current!.wait("thinking");
      const reply = await sendTyped(sent, text);
      if (!reply.voice) throw new TalkError("broken");
      const answer = await aiSpoken("owner", { text: reply.answer.transcript, mood: "doubt" }, reply.voice);
      setTyped("");
      setRewritten(answer.text !== text);
      return { reply, loud: false, answer };
    });
  }

  /** Takes the owner's answer, spoken or typed, and lets the customer react to it. */
  async function react(hearIt: (sent: string) => Promise<{ reply: TalkAnswered; answer: Spoken; loud: boolean }>) {
    const mine = visit.current;
    const shop = live.current!;
    setPhase("thinking");
    try {
      const sent = state.current;
      const { reply, answer, loud } = await hearIt(sent);
      if (mine !== visit.current) return;
      if (!reply.line) throw new MicError("silent");
      const line = await customerSpoken(reply.line);
      const all = [...lines, answer, line];
      await loadFonts(fonts.current!, all.map((l) => l.text).join(" "));
      if (mine !== visit.current) return;
      before.current = sent;
      state.current = reply.state;
      setLines(all);
      setNoisy(loud);
      setPhase("asking");
      // The words for the post arrive while she says her last line. The video works without them.
      const words = reply.last ? askForPost(reply.state).catch(() => null) : null;
      await shop.say(line.words, line.mood, line.samples);
      if (mine !== visit.current) return;
      if (words) {
        mic.current!.release();
        setSecond(otherLanguage(language));
        setPhase("film");
        const written = await words;
        if (written) await loadFonts(fonts.current!, written.hook);
        if (mine === visit.current && state.current === reply.state) setPost(written);
      } else setPhase((p) => (p === "asking" ? "turn" : p));
    } catch (error) {
      if (mine !== visit.current) return;
      shop.wait("listening");
      setPhase("turn");
      explain(error);
    }
  }
  useEffect(() => {
    finish.current = finishAnswer;
  });

  // While recording: the ring follows the voice, the clock runs, and a long answer ends by itself.
  useEffect(() => {
    if (phase !== "recording") return;
    const began = performance.now();
    const level = () => mic.current?.level ?? 0;
    live.current!.hearing = level;
    let raf = requestAnimationFrame(function follow() {
      meter.current?.style.setProperty("--level", level().toFixed(3));
      meter.current?.style.setProperty("--gone", Math.min(1, (performance.now() - began) / 1000 / MAX_ANSWER_SECONDS).toFixed(4));
      raf = requestAnimationFrame(follow);
    });
    const clock = setInterval(() => {
      const now = (performance.now() - began) / 1000;
      setSeconds(Math.floor(now));
      if (now >= MAX_ANSWER_SECONDS) finish.current();
    }, 200);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(clock);
      live.current!.hearing = () => 0;
    };
  }, [phase]);

  function answerAgain() {
    state.current = before.current;
    // From here on the talk is the visitor's own, even if it began as the sample.
    setSample("");
    dropDubs();
    const kept = lines.slice(0, -2);
    const last = kept.at(-1)!;
    setLines(kept);
    setPost(null);
    setSecondLines(null);
    if (video) URL.revokeObjectURL(video.url);
    setVideo(null);
    setPlaying(false);
    setPhase("asking");
    void live.current!.say(last.words, last.mood, last.samples).then(() => setPhase((p) => (p === "asking" ? "turn" : p)));
  }

  // The talk in a second language. The video works without it, so a failure only takes the row away.
  useEffect(() => {
    if (phase !== "film" || !second) return;
    let wanted = true;
    setSecondLines(null);
    const ready = sample === "on" && second === "en-IN" ? Promise.resolve(SAMPLE.lines.map((l) => l.english)) : askForSubtitles(state.current, second);
    ready
      .then(async (translated) => {
        await loadFonts(fonts.current!, translated.join(" "));
        if (wanted) setSecondLines(translated);
      })
      .catch(() => {
        if (!wanted) return;
        setSecond("");
        say("second");
      });
    return () => {
      wanted = false;
    };
  }, [phase, second, sample, say]);

  // Token Factory writes other openings while the owner looks over the video. The video works without them.
  useEffect(() => {
    if (phase !== "film") return;
    let wanted = true;
    setCoaching(true);
    setCoach(null);
    setStyle("");
    (sample === "on" ? Promise.resolve(SAMPLE.coach) : askForCoach(state.current))
      .then((written) => {
        if (wanted) setCoach(written);
      })
      .catch(() => undefined)
      .finally(() => {
        if (wanted) setCoaching(false);
      });
    return () => {
      wanted = false;
    };
  }, [phase, sample]);

  useEffect(() => {
    if (phase !== "film" || !voices || !dubs[voices] || dubCoach) return;
    let wanted = true;
    askForCoach(state.current, voices)
      .then((written) => {
        if (wanted) setDubCoach(written);
      })
      .catch(() => undefined);
    return () => {
      wanted = false;
    };
  }, [phase, voices, dubs, dubCoach]);

  const dubbed = voices ? dubs[voices] : undefined;
  const advice = dubbed ? dubCoach : coach;
  const chosen = style ? advice?.hooks.find((h) => h.style === style) : undefined;

  const film = useCallback((): Film => {
    const { segments, duration } = layOut(
      (dubbed?.lines ?? lines).map((line, i) => {
        // Voices and small captions in the same language would say everything twice.
        const translated = second && second !== voices && secondLines?.[i];
        return translated ? { ...line, second: timeWords(translated, line.words, line.samples.length / RATE) } : line;
      }),
    );
    return { who: WHO, segments, duration, hook: chosen?.hook ?? (dubbed ? dubbed.post : post)?.hook ?? "", shop: shopName.trim(), sells, price, photo, label: dubbed ? t.tagDub : lines.some((l) => l.read) ? t.tagBoth : t.tag };
  }, [lines, dubbed, voices, post, chosen, second, secondLines, shopName, sells, price, photo, t.tag, t.tagBoth, t.tagDub]);

  useEffect(() => {
    if (phase !== "film" || lines.length === 0) return;
    const made = film();
    void loadFonts(fonts.current!, `${made.shop}${made.label}${made.sells}₹0123456789,.`).then(() => {
      live.current?.showFilm(made);
      if (!startFilm.current) return;
      startFilm.current = false;
      live.current?.playFilm();
      setPlaying(true);
    });
    setVideo((old) => {
      if (old) URL.revokeObjectURL(old.url);
      return null;
    });
  }, [phase, film, lines.length]);

  async function makeDub() {
    const to = voices;
    if (!to) return;
    const talk = state.current;
    const wanted = () => state.current === talk && visit.current === mine;
    const mine = visit.current;
    setProblem("");
    setDubbing(0);
    // A phone that goes to sleep stops looking in on the dub.
    const awake = await navigator.wakeLock?.request("screen").catch(() => null);
    try {
      const [made, written] = await Promise.all([dub(talk, lines, to, setDubbing, wanted), askForPost(talk, to).catch(() => null)]);
      if (!made || !wanted()) return;
      await loadFonts(fonts.current!, `${made.map((l) => l.text).join(" ")}${written?.hook ?? ""}`);
      setDubs((old) => ({ ...old, [to]: { lines: made, post: written } }));
      setPlaying(false);
    } catch (error) {
      if (wanted()) explain(error);
    } finally {
      void awake?.release();
      if (wanted()) setDubbing(null);
    }
  }

  function togglePlay() {
    if (playing) live.current!.hush();
    else live.current!.playFilm();
    setPlaying(!playing);
  }

  async function make() {
    setProblem("");
    live.current!.hush();
    setPlaying(false);
    setProgress(0);
    const mine = visit.current;
    try {
      const { makeVideo } = await import("@/lib/scene/export");
      live.current!.busy = true;
      const made = await makeVideo(film(), fonts.current!, live.current!.stage, setProgress);
      if (mine !== visit.current) return;
      setVideo({ ...made, url: URL.createObjectURL(made.blob) });
    } catch (error) {
      console.error(error);
      say("video");
    } finally {
      live.current!.busy = false;
      setProgress(null);
    }
  }

  async function share() {
    if (!video) return;
    const file = new File([video.blob], video.name, { type: video.blob.type });
    try {
      await navigator.share({ files: [file], text: words?.caption });
      // The sample isn't the owner's own post.
      if (kept && sample !== "on") keep(mark(kept, dayOf(new Date()), true));
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) say("broken");
    }
  }
  const canShare =
    video !== null &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [new File([video.blob], video.name, { type: video.blob.type })] });

  const translating = second !== "" && second !== voices && secondLines === null;
  /** The words to post, in the language of the video. */
  const written = dubbed?.post ?? post;
  const words = chosen ? { hook: chosen.hook, caption: chosen.caption } : written;
  async function takeCall() {
    const what = sells.trim();
    if (what.length < 2) return say("bad_request");
    audioContext();
    const mine = ++visit.current;
    setProblem("");
    setSample("");
    setCallSaid([]);
    setCallStage("connecting");
    setPhase("call");
    const shop = live.current!;
    shop.greeting = null;
    window.scrollTo(0, 0);
    shop.raise();
    void shop.enter(WHO);
    try {
      const started = await startLiveCall(what, price, language, {
        onSaid: (said) => {
          if (mine === visit.current) setCallSaid((old) => [...old, said]);
        },
        onState: (next) => {
          if (mine !== visit.current || next === "error") return;
          setCallStage((old) => (old === "ended" ? old : next));
        },
      });
      if (mine !== visit.current) {
        await started.stop().catch(() => undefined);
        return;
      }
      call.current = started;
    } catch (error) {
      if (mine !== visit.current) return;
      shop.drop();
      if (wide()) shop.peek(WHO);
      setPhase("shut");
      if (error instanceof DOMException && error.name === "NotAllowedError") say("mic_denied");
      else if (error instanceof DOMException && error.name === "NotFoundError") say("call_mic");
      else say("call_failed");
    }
  }

  async function endCall() {
    const active = call.current;
    call.current = null;
    setCallStage("ended");
    await active?.stop().catch(() => undefined);
  }

  function leaveCall() {
    void endCall();
    closeShop();
  }

  async function reelFromCall(doubt: string) {
    await endCall();
    closeShop();
    await openShop(sells, doubt);
  }

  function hearAgain() {
    const last = lines.at(-1)!;
    setPhase("asking");
    void live.current!.say(last.words, last.mood, last.samples).then(() => setPhase((p) => (p === "asking" ? "turn" : p)));
  }

  const talking = phase !== "shut" && phase !== "film" && phase !== "call";
  /** What was written down from the last answer, shown before it goes into the video. */
  const answered = phase === "turn" && lines.length > 2;
  const heardLast = answered && (!lines.at(-2)!.read || rewritten) ? lines.at(-2)!.text : "";
  const status = {
    shut: "",
    coming: t.coming,
    asking: t.listen,
    turn: answered ? t.nextTurn : t.yourTurn,
    recording: `${seconds} / ${MAX_ANSWER_SECONDS}`,
    thinking: t.thinking,
    film: t.ready,
    call: t.onCall,
  }[phase];

  return (
    <main className={styles.street} data-phase={phase}>
      <div className={styles.shop}>
        <canvas ref={canvas} role="img" aria-label={status || t.sign} />
        {(talking || phase === "call") && (
          <div className={styles.bar}>
            <button onClick={phase === "call" ? leaveCall : closeShop} aria-label={t.leave} title={t.leave}>
              <Icon name="close" />
            </button>
            <p>{sells}</p>
            {phase === "call" ? <span /> : (
              <button disabled={phase !== "turn"} onClick={hearAgain} aria-label={t.replay} title={t.replay}>
                <Icon name="replay" />
              </button>
            )}
          </div>
        )}
        {phase === "coming" && (
          <p className={styles.title} aria-hidden="true">
            <small>{t.today}</small>
            {sells}
          </p>
        )}
        {talking && (
          <div className={styles.counter}>
            {heardLast && (
              <div className={styles.check} data-asks={goingBack}>
                {goingBack ? (
                  <>
                    <p>{t.backAsk}</p>
                    <button onClick={answerAgain}>{t.backYes}</button>
                    <button onClick={() => setGoingBack(false)}>{t.backNo}</button>
                  </>
                ) : (
                  <>
                    <p>
                      <small>{lines.at(-2)!.read ? t.toldHer : t.heardYou}</small> {heardLast}
                    </p>
                    {noisy && <p className={styles.loud}>{t.noisy}</p>}
                    <button onClick={() => setGoingBack(true)}>{t.fix}</button>
                  </>
                )}
              </div>
            )}
            <p role="status" className={styles.status} data-problem={!!problem}>{problem || status}</p>
            {typing && phase === "turn" ? (
              <form
                className={styles.type}
                onSubmit={(e) => {
                  e.preventDefault();
                  sendWriting();
                }}
              >
                <textarea
                  id="typed"
                  aria-label={t.typeLabel}
                  aria-describedby="typed-why"
                  rows={2}
                  value={typed}
                  maxLength={MAX_TYPED}
                  placeholder={t.typeHint}
                  enterKeyHint="send"
                  autoFocus={wide()}
                  onChange={(e) => setTyped(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
                    e.preventDefault();
                    sendWriting();
                  }}
                />
                <button aria-label={t.send} title={t.send} disabled={!readTyped(typed)}>
                  <Icon name="send" size={28} />
                </button>
                <small id="typed-why">{t.typeWhy}</small>
              </form>
            ) : (
              <button
                ref={meter}
                className={styles.mic}
                data-on={phase === "recording"}
                data-busy={phase === "thinking" || phase === "coming"}
                disabled={phase !== "turn" && phase !== "recording"}
                onClick={phase === "recording" ? finishAnswer : startAnswer}
              >
                <span><Icon name={phase === "recording" ? "stop" : "mic"} size={36} /></span>
                {phase === "recording" ? t.done : t.speak}
              </button>
            )}
            {phase === "turn" && (
              <button
                className={styles.swap}
                onClick={() => {
                  setProblem("");
                  setTyping(!typing);
                }}
              >
                {typing ? t.speakInstead : t.typeInstead}
              </button>
            )}
          </div>
        )}
        {phase === "call" && (
          <div className={styles.call}>
            <p role="status" className={styles.status} data-problem={!!problem}>
              {problem ||
                (callStage === "connecting"
                  ? t.calling
                  : callStage === "speaking"
                    ? t.callShe
                    : callStage === "listening"
                      ? t.callYou
                      : callStage === "ended"
                        ? t.callEnded
                        : t.onCall)}
            </p>
            {callStage !== "ended" ? (
              <button className={styles.mic} data-on="true" disabled={callStage === "connecting"} onClick={() => void endCall()}>
                <span><Icon name="hang" size={36} /></span>
                {t.hangUp}
              </button>
            ) : (
              <button className={styles.main} onClick={leaveCall}>{t.callBack}</button>
            )}
          {phase === "call" && callSaid.length > 0 && (
            <section className={styles.heard} aria-live="polite">
              <h2>{t.callHeard}</h2>
              <ol>
                {callSaid.map((line, i) => (
                  <li key={i} data-by={line.by}>{line.text}</li>
                ))}
              </ol>
              {callStage === "ended" && callSaid.some((line) => line.by === "customer") && (
                <>
                  <p>{t.callPick}</p>
                  <div className={styles.examples}>
                    {callSaid.filter((line) => line.by === "customer").map((line, i) => (
                      <button key={i} type="button" onClick={() => void reelFromCall(line.text.slice(0, 120))}>
                        {line.text}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </section>
          )}
  
          </div>
        )}
        {phase === "film" && (
          <button className={styles.play} data-on={playing} onClick={togglePlay} aria-label={playing ? t.pause : t.play}>
            <span><Icon name={playing ? "pause" : "play"} size={36} /></span>
          </button>
        )}
      </div>

      {phase === "shut" && (
        <section className={styles.intro}>
          <header className={styles.head}>
            <h1 className={styles.sign}>
              <span lang="hi">{t.sign}</span>
              <small>{t.under}</small>
            </h1>
            <button className={styles.tongue} lang={tongue === "en" ? "hi" : "en"} onClick={() => setTongue(tongue === "en" ? "hi" : "en")}>
              {t.other}
            </button>
          </header>
          <form
            className={styles.ask}
            onSubmit={(e) => {
              e.preventDefault();
              void openShop();
            }}
          >
            <p className={styles.promise}>{t.promise}</p>
            <label htmlFor="sells">{t.sells}</label>
            <div className={styles.goods}>
              <input
                id="sells"
                value={sells}
                maxLength={60}
                placeholder={saying === "on" ? t.sayHelp : t.sellsHint}
                autoComplete="off"
                onChange={(e) => {
                  setSells(e.target.value);
                  setPrice("");
                }}
              />
              <button type="button" data-on={saying === "on"} disabled={saying === "wait" || reading} onClick={saying === "on" ? finishSaying : startSaying}>
                <Icon name={saying === "on" ? "stop" : "mic"} size={22} />
                {saying === "on" ? t.sayDone : saying === "wait" ? t.sayWait : t.say}
              </button>
            </div>
            <div className={styles.examples} data-row="true">
              {(items.length > 0 ? items : t.examples.map((name) => ({ name, price: "" }))).map((item) => (
                <button key={item.name} type="button" aria-pressed={sells === item.name} onClick={() => choose(item)}>
                  {item.name}
                  {item.price && <b>₹{item.price}</b>}
                </button>
              ))}
            </div>
            <div className={styles.speaks}>
              <label htmlFor="language">{t.language}</label>
              <select id="language" value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {nameOf(l)}
                  </option>
                ))}
              </select>
            </div>
            <button aria-describedby="open-how" className={styles.main} disabled={reading || saying !== ""}>
              <Icon name="up" size={26} />
              {t.open}
            </button>
            <p id="open-how" className={styles.how}>{t.openHow}</p>
            <button type="button" className={styles.watch} disabled={sample === "wait" || reading || saying !== ""} onClick={() => void openSample(true)}>
              <Icon name="play" />
              <b>{sample === "wait" ? t.sampleWait : t.sample}</b>
              <small>{t.sampleWhy}</small>
            </button>
            <p role="alert" className={styles.problem}>{problem}</p>
            {kept && <Days kept={kept} onChange={keep} tongue={tongue} />}
            <div className={styles.tiles}>
              <label className={styles.tile} aria-busy={reading}>
                <Icon name="camera" />
                <b>{reading ? t.cardReading : hasCard ? t.cardAgain : t.card}</b>
                {!reading && <small>{hasCard ? t.cardPick : t.cardWhy}</small>}
                <input
                  type="file"
                  accept="image/*"
                  disabled={reading}
                  onChange={(e) => {
                    void openCard(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
              <button
                type="button"
                className={styles.tile}
                disabled={reading || saying !== ""}
                onClick={() => (liveReady ? void takeCall() : say("call_unset"))}
              >
                <Icon name="phone" />
                <b>{t.live}</b>
                <small>{t.liveWhy}</small>
              </button>
            </div>
          </form>
          <p className={styles.small}>{t.noFace}</p>
          <Cowork
            sells={sells}
            price={price}
            language={language}
            tongue={tongue}
            onUse={(doubt) => {
              window.scrollTo({ top: 0, behavior: calm() ? "auto" : "smooth" });
              void openShop(sells, doubt);
            }}
          />
        </section>
      )}

      {(talking || phase === "call") && (
        <div className={styles.side}>
          <h2>
            <small>{t.today}</small>
            {sells}
          </h2>
          {talking && (
            <ol aria-live="polite">
              {lines.map((l, i) => (
                <li key={i} data-by={l.by}>{l.text}</li>
              ))}
            </ol>
          )}
        </div>
      )}

      {phase === "film" && (
        <section className={styles.result}>
          <h2>{sample === "on" ? t.sampleReady : t.ready}</h2>
          {sample === "on" && (
            <div className={styles.sample}>
              <p>{t.sampleNote}</p>
              <button onClick={closeShop}>{t.sampleTry}</button>
            </div>
          )}
          {noisy && <p>{t.noisyFilm}</p>}
          <label className={styles.photo} data-empty={!photo}>
            <Icon name="camera" />
            <b>{photo ? t.photoChange : t.photo}</b>
            {!photo && <small>{t.photoWhy}</small>}
            <input
              type="file"
              accept="image/*"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file) setPhoto(await createImageBitmap(file).catch(() => photo));
              }}
            />
          </label>
          <label htmlFor="shop-name">{t.shop}</label>
          <input id="shop-name" value={shopName} maxLength={28} placeholder={t.shopHint} autoComplete="organization" onChange={(e) => setShopName(e.target.value)} />

          <div className={styles.pair}>
          <div>
          <label htmlFor="second">{t.second}</label>
          <select
            id="second"
            value={second}
            onChange={(e) => {
              setProblem("");
              setSecond(e.target.value as Language | "");
            }}
          >
            <option value="">{t.secondNone}</option>
            {LANGUAGES.filter((l) => l.code !== language).map((l) => (
              <option key={l.code} value={l.code}>{nameOf(l)}</option>
            ))}
          </select>

          </div>
          <div>
          <label htmlFor="voices">{t.voices}</label>
          <select
            id="voices"
            value={voices}
            disabled={dubbing !== null}
            onChange={(e) => {
              setProblem("");
              setVoices(e.target.value as Language | "");
            }}
          >
            <option value="">{t.voicesOwn}</option>
            {LANGUAGES.filter((l) => l.code !== language).map((l) => (
              <option key={l.code} value={l.code}>{nameOf(l)}</option>
            ))}
          </select>

          </div>
          </div>

          <div className={styles.act}>
          {voices && !dubbed ? (
            <>
              <button className={styles.main} disabled={dubbing !== null} onClick={makeDub} style={{ "--done": dubbing ?? 0 } as React.CSSProperties}>
                {dubbing === null ? `${t.dub} ${languageOf(voices).native}` : `${t.dubbing} ${Math.round(dubbing * 100)}%`}
              </button>
              <p className={styles.why}>{t.dubWhy}</p>
            </>
          ) : video ? (
            <div className={styles.row}>
              {canShare && (
                <button className={styles.main} onClick={share}>
                  <Icon name="share" />
                  {t.share}
                </button>
              )}
              <a className={canShare ? styles.plain : styles.main} href={video.url} download={video.name}>
                <Icon name="save" />
                {t.save}
              </a>
            </div>
          ) : (
            <button className={styles.main} disabled={progress !== null || translating} onClick={make} style={{ "--done": progress ?? 0 } as React.CSSProperties}>
              {!translating && progress === null && <Icon name="film" />}
              {translating ? t.secondWait : progress === null ? t.make : `${t.making} ${Math.round(progress * 100)}%`}
            </button>
          )}
          <p role="alert" className={styles.problem}>{problem}</p>
          {video && kept && sample !== "on" && <Days kept={kept} onChange={keep} tongue={tongue} ask />}
          </div>

          {(coaching || advice) && (
            <div className={styles.hooks}>
              <h3>{t.hooks}</h3>
              {coaching && !advice ? (
                <p className={styles.why}>{t.coachWait}</p>
              ) : advice ? (
                <>
                  <div className={styles.styles} role="group" aria-label={t.hooks}>
                    <button type="button" aria-pressed={style === ""} onClick={() => setStyle("")}>{t.hookFirst}</button>
                    {advice.hooks.map((hook) => (
                      <button key={hook.style} type="button" aria-pressed={style === hook.style} onClick={() => setStyle(hook.style)}>
                        {hook.style === "trust" ? t.hookTrust : hook.style === "punchy" ? t.hookPunchy : t.hookPrice}
                        <small>{hook.hook}</small>
                      </button>
                    ))}
                  </div>
                  <p className={styles.coach}><b>{t.coach}.</b> {advice.coach}</p>
                  {advice.tomorrow.length > 0 && !dubbed && (
                    <>
                      <h3>{t.tomorrow}</h3>
                      <div className={styles.examples}>
                        {advice.tomorrow.map((doubt) => (
                          <button key={doubt} type="button" onClick={() => {
                            const goods = sells;
                            // Tomorrow's customer comes for the same goods, also after the sample.
                            own.current = null;
                            closeShop();
                            void openShop(goods, doubt);
                          }}>
                            {doubt}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </>
              ) : null}
            </div>
          )}

          {words && (
            <div className={styles.caption}>
              <h3>{t.caption}</h3>
              <p>{words.caption}</p>
              <button
                className={styles.plain}
                onClick={() =>
                  navigator.clipboard.writeText(words.caption).then(() => {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  })
                }
              >
                {copied ? t.copied : t.copy}
              </button>
            </div>
          )}
          <div className={styles.row}>
            <button className={styles.plain} onClick={answerAgain}>{t.redo}</button>
            <button className={styles.plain} onClick={closeShop}>{t.next}</button>
          </div>
        </section>
      )}
    </main>
  );
}

const COWORK_URL = "https://indus.sarvam.ai/indus";
const CONNECTOR_URL = `${SHUTTER_URL}/api/mcp`;
const SKILL_FILE = "/shutter-cowork-skill.md";

type PlanDay = { day: number; objection: string; angle: string } & Partial<Pick<PlannedDay, "date" | "occasion">>;
/** `note` and `state` come only from the planner agent, and `state` is what lets the owner ask it for a change. */
type PlanState = { status: "idle" | "loading" | "done" | "failed"; days: PlanDay[]; sells: string; language: Language | ""; note?: string; state?: string };
type ChangeState = "idle" | "loading" | "failed";
type CheckState = { status: "idle" | "loading" | "done" | "failed"; tools: ListedTool[] };

/** Asks the Cowork connector on this site for a week of customer doubts. */
async function fetchWeek(sells: string, price: string, language: Language): Promise<PlanDay[]> {
  const response = await fetch("/api/mcp", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "generate_weekly_reel_plan", arguments: { sells, price: price || undefined, language } },
    }),
  });
  const body = (await response.json().catch(() => null)) as { result?: { isError?: boolean; structuredContent?: { days?: PlanDay[] } } } | null;
  const days = body?.result?.structuredContent?.days;
  if (!response.ok || body?.result?.isError || !days || days.length === 0) throw new Error("no plan");
  return days;
}

/** A closed drawer under the form: a week of doubts to preview, and the Cowork reminder, ready to set up. */
function Cowork({
  sells,
  price,
  language,
  tongue,
  onUse,
}: {
  sells: string;
  price: string;
  language: Language;
  tongue: Tongue;
  onUse: (doubt: string) => void;
}) {
  const t = WORDS[tongue];
  const [copied, setCopied] = useState<"" | "url" | "prompt">("");
  const [time, setTime] = useState<ReminderTime>("9 AM");
  const [channel, setChannel] = useState<ReminderChannel>("cowork");
  const [plan, setPlan] = useState<PlanState>({ status: "idle", days: [], sells: "", language: "" });
  const [step, setStep] = useState<PlanStep>("search");
  const [change, setChange] = useState("");
  const [changing, setChanging] = useState<ChangeState>("idle");
  const [hasAgent, setHasAgent] = useState(false);
  const [check, setCheck] = useState<CheckState>({ status: "idle", tools: [] });
  const drawer = useRef<HTMLDetailsElement>(null);
  const week = useRef<HTMLElement>(null);
  const reminder = reminderFor({ sells, price, language }, tongue, time, channel);
  const hasShop = sells.trim().length >= 2;
  // A plan belongs to the shop it was written for.
  const planIsCurrent = plan.sells === sells.trim() && plan.language === language;

  useEffect(() => {
    plannerReady()
      .then(setHasAgent)
      .catch(() => undefined);
  }, []);

  // The browser keeps its place by what is under the plan, so a new or changed week would open at its end.
  useEffect(() => {
    if (plan.state) week.current?.scrollIntoView({ behavior: calm() ? "auto" : "smooth" });
  }, [plan.state]);

  function copy(what: "url" | "prompt", text: string) {
    navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopied(what);
        setTimeout(() => setCopied(""), 1800);
      })
      .catch(() => undefined);
  }

  async function preview() {
    if (!hasShop || plan.status === "loading") return;
    const shop = { sells: sells.trim(), language };
    setPlan({ status: "loading", days: [], ...shop });
    setChanging("idle");
    setStep("search");
    if (hasAgent) {
      try {
        return setPlan({ status: "done", ...(await askPlanner({ ...shop, price }, setStep)), ...shop });
      } catch {
        // The connector can still write a week, without the look at what is coming up.
        setStep("write");
      }
    }
    try {
      const days = await fetchWeek(shop.sells, price, language);
      setPlan({ status: "done", days, ...shop });
    } catch {
      setPlan({ status: "failed", days: [], ...shop });
    }
  }

  async function changePlan() {
    const wish = change.trim();
    if (!plan.state || wish.length < 2 || changing === "loading") return;
    setChanging("loading");
    try {
      const changed = await askPlanner({ state: plan.state, change: wish }, () => undefined);
      setPlan({ ...plan, ...changed });
      setChange("");
      setChanging("idle");
    } catch {
      setChanging("failed");
    }
  }

  async function testConnector() {
    if (check.status === "loading") return;
    setCheck({ status: "loading", tools: [] });
    try {
      setCheck({ status: "done", tools: await checkCoworkConnector() });
    } catch {
      setCheck({ status: "failed", tools: [] });
    }
  }

  function useToday(doubt: string) {
    if (drawer.current) drawer.current.open = false;
    onUse(doubtForTalk(doubt));
  }

  const waiting = !hasAgent ? t.coworkWeekWait : step === "search" ? t.weekSearch : t.weekWrite;
  const dayLabel = (d: PlanDay) =>
    d.date
      ? new Intl.DateTimeFormat(tongue === "hi" ? "hi-IN" : "en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d.date}T00:00:00Z`))
      : `${t.coworkDay} ${d.day}`;

  const timeLabel = (value: ReminderTime) => (tongue === "hi" ? { "8 AM": "सुबह 8", "9 AM": "सुबह 9", "11 AM": "सुबह 11", "7 PM": "शाम 7" }[value] : value);
  const channelLabel = (value: ReminderChannel) => ({ email: t.coworkEmail, slack: t.coworkSlack, cowork: t.coworkHere })[value];

  return (
    <details className={styles.cowork} ref={drawer}>
      <summary>{t.cowork}</summary>
      <p>{t.coworkWhy}</p>

      <section className={styles.week} aria-labelledby="cowork-week" ref={week}>
        <h2 id="cowork-week">{t.coworkWeek}</h2>
        <p>{!hasShop ? t.coworkWeekNeed : hasAgent ? t.weekAgentWhy : t.coworkWeekWhy}</p>
        <button type="button" className={styles.preview} disabled={!hasShop || plan.status === "loading" || changing === "loading"} onClick={() => void preview()}>
          {plan.status === "loading" && planIsCurrent ? waiting : plan.status === "done" && planIsCurrent ? t.coworkWeekAgain : t.coworkWeekPreview}
        </button>
        <p role="status" className={styles.weekStatus}>
          {plan.status === "loading" && planIsCurrent ? waiting : plan.status === "failed" && planIsCurrent ? t.coworkWeekFailed : ""}
        </p>
        {plan.status === "done" && planIsCurrent && (
          <>
            {plan.note && <p className={styles.weekNote}>{plan.note}</p>}
            <ol className={styles.days}>
              {plan.days.map((d) => (
                <li key={d.day}>
                  <small>{dayLabel(d)}</small>
                  {d.occasion && <small className={styles.occasion}>{t.weekFor(d.occasion)}</small>}
                  <p className={styles.dayDoubt}>{d.objection}</p>
                  <p className={styles.dayAngle}>
                    <b>{t.coworkAngle}:</b> {d.angle}
                  </p>
                  <button type="button" onClick={() => useToday(d.objection)}>
                    {t.coworkUseToday}
                  </button>
                </li>
              ))}
            </ol>
            {plan.state && (
              <form
                className={styles.change}
                onSubmit={(e) => {
                  e.preventDefault();
                  void changePlan();
                }}
              >
                <label htmlFor="week-change">{t.weekChange}</label>
                <input id="week-change" value={change} maxLength={MAX_CHANGE} placeholder={t.weekChangeHint} onChange={(e) => setChange(e.target.value)} />
                <button disabled={change.trim().length < 2 || changing === "loading"}>{changing === "loading" ? t.weekChanging : t.weekChangeSend}</button>
                <p role="status" className={styles.weekStatus}>
                  {changing === "loading" ? t.weekChanging : changing === "failed" ? t.weekChangeFailed : ""}
                </p>
              </form>
            )}
          </>
        )}
      </section>

      <section className={styles.connectorCheck} aria-labelledby="cowork-check">
        <h2 id="cowork-check">{t.coworkCheck}</h2>
        <p>{t.coworkCheckWhy}</p>
        <button type="button" className={styles.checkButton} disabled={check.status === "loading"} onClick={() => void testConnector()}>
          {check.status === "loading" ? t.coworkCheckWait : check.status === "done" ? t.coworkCheckAgain : t.coworkCheckButton}
        </button>
        <p role="status" className={styles.weekStatus}>
          {check.status === "loading" ? t.coworkCheckWait : check.status === "done" ? t.coworkCheckOk : check.status === "failed" ? t.coworkCheckFailed : ""}
        </p>
        {check.status === "done" && (
          <ul className={styles.tools}>
            {check.tools.map((tool) => (
              <li key={tool.name}>
                <code>{tool.name}</code>
                <span>{tool.title}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="cowork-setup">
        <h2 id="cowork-setup">{t.coworkSetup}</h2>
        <ol className={styles.steps}>
          <li>
            <b>{t.coworkStep1}</b>
            <div className={styles.copyRow}>
              <input id="cowork-url" aria-label={t.coworkUrl} readOnly value={CONNECTOR_URL} onFocus={(e) => e.currentTarget.select()} />
              <button type="button" onClick={() => copy("url", CONNECTOR_URL)}>
                {copied === "url" ? t.copiedTick : t.copy}
              </button>
            </div>
            <p>{t.coworkStep1Help}</p>
          </li>
          <li>
            <b>{t.coworkStep2}</b>
            <a className={styles.download} href={SKILL_FILE} download="shutter-cowork-skill.md">
              {t.coworkDownload}
            </a>
          </li>
          <li>
            <b>{t.coworkStep3}</b>
            <div className={styles.pills} role="group" aria-label={t.coworkTime}>
              <span>{t.coworkTime}</span>
              {REMINDER_TIMES.map((value) => (
                <button key={value} type="button" aria-pressed={time === value} onClick={() => setTime(value)}>
                  {timeLabel(value)}
                </button>
              ))}
            </div>
            <div className={styles.pills} role="group" aria-label={t.coworkChannel}>
              <span>{t.coworkChannel}</span>
              {REMINDER_CHANNELS.map((value) => (
                <button key={value} type="button" aria-pressed={channel === value} onClick={() => setChannel(value)}>
                  {channelLabel(value)}
                </button>
              ))}
            </div>
            <label htmlFor="cowork-prompt">{t.coworkPrompt}</label>
            <textarea id="cowork-prompt" readOnly rows={4} value={reminder} onFocus={(e) => e.currentTarget.select()} />
            <button type="button" className={styles.copyPrompt} onClick={() => copy("prompt", reminder)}>
              {copied === "prompt" ? t.copiedTick : t.coworkCopyPrompt}
            </button>
          </li>
        </ol>
      </section>

      <a className={styles.openCowork} href={COWORK_URL} target="_blank" rel="noopener noreferrer">
        {t.coworkOpen}
      </a>
    </details>
  );
}
