"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Item } from "@/lib/card";
import { startLiveCall, type LiveCall, type Said } from "@/lib/call";
import { dayOf, loadKept, mark, noon, saveKept, type Kept } from "@/lib/days";
import { useInstall } from "@/lib/install";
import { LANGUAGES, languageOf, type Language } from "@/lib/languages";
import { readPrefill } from "@/lib/link";
import { shrink } from "@/lib/photo";
import { Mic, MicError, MAX_ANSWER_SECONDS, audioContext, openAnswer, openLine, toWav } from "@/lib/sound";
import type { Video } from "@/lib/scene/export";
import type { Fonts } from "@/lib/scene/frame";
import { bell } from "@/lib/scene/effects";
import { LiveShop, type Hello } from "@/lib/scene/live";
import { openWorld } from "@/lib/world/open";
import { RATE, guessWords, layOut, timeWords, type Film, type Spoken } from "@/lib/scene/timeline";
import { SAMPLE } from "@/lib/sample";
import type { ShopKind } from "@/lib/shops";
import { TalkError, askForCoach, askForPost, askForShop, askForSubtitles, callCustomer, dub, fetchSample, liveCallReady, readCard, sayGoods, sendAnswer, sendTyped, sheGreets } from "@/lib/talk";
import { MAX_TYPED, readTyped } from "@/lib/typed";
import { useBack } from "@/lib/back";
import { ANSWERS, type Coach, type CustomerLine, type HookStyle, type Post, type TalkAnswered, type Voice, type Who } from "@/lib/types";
import { PROBLEMS, WORDS, type Tongue } from "@/lib/words";
import { Days } from "./Days";
import { How } from "./How";
import { Icon, type IconName } from "./Icon";
import { Sheet } from "./Sheet";
import { Week, type WeekView } from "./Week";
import styles from "./Shop.module.css";
import ui from "./Ui.module.css";

/** Her voice was picked by ear from four. The uncle is drawn and voiced too. */
const WHO: Who = "aunty";

/** English brings in buyers from other states. A talk in English gets Hindi. */
const otherLanguage = (spoken: Language): Language => (spoken === "en-IN" ? "hi-IN" : "en-IN");

const nameOf = (l: (typeof LANGUAGES)[number]) => (l.native === l.name ? l.name : `${l.native} (${l.name})`);

/** The page's own part of a language's name, for the short lists on the video. */
const plainName = (code: Language) => languageOf(code).native;

/** Naming the goods takes a few seconds. */
const MAX_SAY_MS = 9000;
/** A pause this long while typing means the goods are named. */
const TYPED_MS = 700;
/** The sample opens without its own goods on the shelves when they take longer than this. */
const SHELVES_MS = 2500;
const SHOP_TRIES = 5;
const SHOP_REST_MS = 1500;

type Dub = { lines: Spoken[]; post: Post | null };

type Phase = "shut" | "coming" | "asking" | "turn" | "recording" | "thinking" | "film" | "call";

/** What the visitor sees before a talk: the shop, the week, or how it all works. */
type View = "today" | "how" | WeekView;

/** What is open over the finished video. */
type Open = "" | "name" | "headline" | "captions" | "voices" | "made" | "after";

type CallStage = "connecting" | "live" | "speaking" | "listening" | "ended";

/** A laptop, or a tablet on its side. The same line as in the style sheets. */
const wide = () => window.matchMedia("(min-width: 860px) and (min-height: 541px)").matches;
/** A phone held upright, where another page hides the shop. */
const upright = () => !wide() && !window.matchMedia("(min-width: 560px) and (max-height: 540px) and (orientation: landscape)").matches;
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
  const [view, setView] = useState<View>("today");
  const [open, setOpen] = useState<Open>("");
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
  const goods = useRef<HTMLInputElement>(null);
  const writing = useRef<HTMLTextAreaElement>(null);
  const saidLast = useRef<HTMLLIElement>(null);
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
  /** Goods that already have their shop, and the goods the shelves are being filled for. */
  const kinds = useRef(new Map<string, ShopKind>());
  const filling = useRef("");

  const t = WORDS[tongue];
  const say = useCallback((key: keyof (typeof PROBLEMS)["en"]) => setProblem(PROBLEMS[tongue][key]), [tongue]);

  useEffect(() => {
    if (/^(hi|mr)\b/.test(navigator.language)) setTongue("hi");
  }, []);
  useEffect(() => {
    document.documentElement.lang = tongue;
  }, [tongue]);
  /** Makes the shop look like one that sells these goods. Anything unclear gets the general store. */
  const fillShop = useCallback(async (selling: string) => {
    const what = selling.trim();
    filling.current = what;
    let kind = what.length < 2 ? "general" : kinds.current.get(what);
    // On a weak connection the general store stands in while the page asks again.
    for (let tries = 0; !kind && tries < SHOP_TRIES; tries++) {
      if (tries) {
        void live.current?.stock("general");
        await new Promise((r) => setTimeout(r, SHOP_REST_MS));
      }
      if (filling.current !== what) return;
      kind = await askForShop(what).catch(() => undefined);
    }
    if (kind) kinds.current.set(what, kind);
    if (filling.current === what) await live.current?.stock(kind ?? "general");
  }, []);
  useEffect(() => {
    const picked = !sells.trim() || items.some((i) => i.name === sells) || t.examples.some((e) => e === sells);
    const soon = setTimeout(() => void fillShop(sells), picked ? 0 : TYPED_MS);
    return () => clearTimeout(soon);
  }, [sells, items, t.examples, fillShop]);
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
  // On a phone held upright the other pages lie over the shop, so it rests behind them.
  useEffect(() => {
    if (live.current) live.current.covered = view !== "today";
  }, [view]);
  // The newest words of a live call stay in sight.
  useEffect(() => {
    // Newer browsers return a promise from scrollIntoView, so the effect must not hand it back to React.
    saidLast.current?.scrollIntoView({ block: "nearest" });
  }, [callSaid]);
  useEffect(() => {
    void hasMic().then((found) => {
      if (!found) setTyping(true);
    });
  }, []);

  const install = useInstall();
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
      shop.upright = upright();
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
    setOpen("");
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
    setView("today");
    setSample("wait");
    try {
      const shelves = Promise.race([fillShop(SAMPLE.sells), new Promise((r) => setTimeout(r, SHELVES_MS))]);
      const { voices, state: signed, before: earlier } = await fetchSample();
      const spoken = await Promise.all(SAMPLE.lines.map((line, i) => aiSpoken(line.by, line, voices[i]!)));
      await loadFonts(fonts.current!, SAMPLE.lines.map((l) => l.text + l.english).join(" ") + SAMPLE.post.hook);
      await shelves;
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
      void fillShop(sells);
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

  /** She can't doubt nothing, so the box is where the visitor goes next. */
  function askGoods() {
    say("bad_request");
    goods.current?.focus();
  }

  async function openShop(selling = sells, doubt?: string) {
    const what = selling.trim();
    if (what.length < 2) return askGoods();
    audioContext();
    const mine = ++visit.current;
    const shop = live.current!;
    setProblem("");
    setSample("");
    setLines([]);
    setPost(null);
    setView("today");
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
    let shown = 0;
    let last = began;
    let raf = requestAnimationFrame(function follow(now) {
      // The ring swells and settles with the voice. Following every syllable, it would flash.
      const heard = level();
      shown += (heard - shown) * (1 - Math.exp((Math.min(0, last - now) / 1000) * (heard > shown ? 9 : 2.5)));
      last = now;
      meter.current?.style.setProperty("--level", shown.toFixed(3));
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
    setOpen("");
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
      setOpen("made");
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
      setOpen("after");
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
    if (what.length < 2) return askGoods();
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

  /** One step back, the way the phone's own Back button moves through an app. */
  function stepBack() {
    if (open) setOpen(open === "after" && video ? "made" : "");
    else if (phase === "call") leaveCall();
    else if (phase !== "shut") closeShop();
    else setView(view === "plan" || view === "remind" ? "week" : "today");
  }
  useBack(open !== "" || phase !== "shut" || view !== "today", stepBack);

  const talking = phase !== "shut" && phase !== "film" && phase !== "call";
  /** What was written down from the last answer, shown before it goes into the video. */
  const answered = phase === "turn" && lines.length > 2;
  const heardLast = answered && (!lines.at(-2)!.read || rewritten) ? lines.at(-2)!.text : "";
  /** Which of the owner's answers is on. */
  const turn = Math.min(ANSWERS, lines.filter((l) => l.by === "owner").length + 1);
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
  const saysOnCall = { connecting: t.calling, speaking: t.callShe, listening: t.callYou, live: t.onCall, ended: t.callEnded }[callStage];
  /** One line under the big button says what is going on. */
  const note = saying === "on" ? t.sayHelp : saying === "wait" ? t.sayWait : reading ? t.cardReading : sample === "wait" ? t.sampleWait : hasCard ? t.cardPick : t.note;
  const busy = reading || saying !== "" || sample === "wait";
  const today = dayOf(new Date());
  const todayUp = !!kept?.days.includes(today);
  const dayName = new Intl.DateTimeFormat(tongue === "hi" ? "hi-IN" : "en-IN", { weekday: "long", timeZone: "UTC" }).format(noon(today));

  const flip = (
    <button className={styles.chip} lang={tongue === "en" ? "hi" : "en"} onClick={() => setTongue(tongue === "en" ? "hi" : "en")}>
      {t.other}
    </button>
  );
  const alert = <p role="alert" className={`${ui.problem} ${styles.under}`}>{problem}</p>;

  /** Changes to the video, along its edge on a phone and as a list on a laptop. */
  const tools: { open: Open; icon: IconName; label: string; value: string; on: boolean }[] = [
    { open: "name", icon: "shop", label: t.shop, value: shopName.trim() || t.add, on: !!shopName.trim() },
    { open: "headline", icon: "headline", label: t.headline, value: words?.hook ?? "", on: !!style },
    { open: "captions", icon: "captions", label: t.captions, value: second ? plainName(second) : t.secondNone, on: false },
    { open: "voices", icon: "voice", label: t.voices, value: voices ? plainName(voices) : t.voicesOwn, on: !!voices },
  ];

  /** The one thing to do next with the video. */
  const makeIt =
    voices && !dubbed ? (
      <button className={ui.big} disabled={dubbing !== null} onClick={makeDub} style={{ "--done": dubbing ?? 0 } as React.CSSProperties}>
        {dubbing === null ? `${t.dub} ${plainName(voices)}` : `${t.dubbing} ${Math.round(dubbing * 100)}%`}
      </button>
    ) : video ? (
      <button className={ui.big} onClick={() => setOpen("made")}>
        <Icon name="share" />
        {t.posting}
      </button>
    ) : (
      <button className={ui.big} disabled={progress !== null || translating} onClick={make} style={{ "--done": progress ?? 0 } as React.CSSProperties}>
        {!translating && progress === null && <Icon name="film" />}
        {translating ? t.secondWait : progress === null ? t.make : `${t.making} ${Math.round(progress * 100)}%`}
      </button>
    );

  const pickLanguage = (none: string, chosen: Language | "", choose: (to: Language | "") => void, disabled = false) => (
    <div className={ui.pills}>
      <button type="button" aria-pressed={chosen === ""} disabled={disabled} onClick={() => choose("")}>{none}</button>
      {LANGUAGES.filter((l) => l.code !== language).map((l) => (
        <button key={l.code} type="button" lang={l.code} aria-label={nameOf(l)} aria-pressed={chosen === l.code} disabled={disabled} onClick={() => choose(l.code)}>
          {l.native}
        </button>
      ))}
    </div>
  );

  return (
    <main className={styles.street} data-phase={phase} data-inner={view === "how" || view === "plan" || view === "remind"} data-paper={view !== "today"}>
      <div className={styles.shop}>
        <canvas ref={canvas} role="img" aria-label={status || t.under || t.sign} />
        {phase === "shut" && view === "today" && (
          <label className={styles.speaks}>
            <span>{t.speaks} <b lang={language}>{plainName(language)}</b></span>
            <Icon name="down" size={18} />
            <select aria-label={t.language} value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>{nameOf(l)}</option>
              ))}
            </select>
          </label>
        )}
        {(talking || phase === "call") && (
          <div className={styles.bar}>
            <button className={styles.chip} onClick={phase === "call" ? leaveCall : closeShop} aria-label={t.leave} title={t.leave}>
              <Icon name="close" />
            </button>
            <p>{sells}</p>
            {talking && phase !== "coming" ? <span className={styles.chip} role="img" aria-label={t.turn(turn, ANSWERS)}>{turn}/{ANSWERS}</span> : <i />}
          </div>
        )}
        {phase === "coming" && (
          <p className={styles.title} aria-hidden="true">
            <small>{t.visitor}</small>
            {sells}
          </p>
        )}
        {talking && (
          <div className={styles.counter}>
            {heardLast && (
              <div className={styles.said} data-asks={goingBack}>
                {goingBack ? (
                  <>
                    <p>{t.backAsk}</p>
                    <button onClick={answerAgain}>{t.backYes}</button>
                    <button onClick={() => setGoingBack(false)}>{t.backNo}</button>
                  </>
                ) : (
                  <>
                    <small>{lines.at(-2)!.read ? t.toldHer : t.heardYou}</small>
                    <button onClick={() => setGoingBack(true)}>{t.fix}</button>
                    <p>{heardLast}</p>
                    {noisy && <p className={styles.loud}>{t.noisy}</p>}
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
                <button
                  type="button"
                  className={styles.chip}
                  aria-label={t.speakInstead}
                  title={t.speakInstead}
                  onClick={() => {
                    setProblem("");
                    setTyping(false);
                  }}
                >
                  <Icon name="mic" />
                </button>
                <textarea
                  ref={writing}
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
                <button className={styles.send} aria-label={t.send} title={t.send} disabled={!readTyped(typed)}>
                  <Icon name="send" size={28} />
                </button>
                <p>
                  <small id="typed-why">{t.typeWhy}</small>
                  <button type="button" onClick={hearAgain} aria-label={t.replay}>
                    <Icon name="replay" size={18} />
                    {t.hear}
                  </button>
                </p>
              </form>
            ) : (
              <div className={styles.trio}>
                {phase === "turn" && (
                  <button
                    onClick={() => {
                      setProblem("");
                      // In the same tap, or a phone won't open its keyboard.
                      flushSync(() => setTyping(true));
                      writing.current?.focus();
                    }}
                  >
                    <span><Icon name="keys" /></span>
                    {t.type}
                  </button>
                )}
                <button
                  ref={meter}
                  className={styles.mic}
                  data-on={phase === "recording"}
                  data-busy={phase === "thinking" || phase === "coming"}
                  disabled={phase !== "turn" && phase !== "recording"}
                  onClick={phase === "recording" ? finishAnswer : startAnswer}
                >
                  <span><Icon name={phase === "recording" ? "stop" : "mic"} size={38} /></span>
                  {phase === "recording" ? t.done : t.speak}
                </button>
                {phase === "turn" && (
                  <button onClick={hearAgain} aria-label={t.replay}>
                    <span><Icon name="replay" /></span>
                    {t.hear}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
        {phase === "call" && callStage !== "ended" && (
          <div className={styles.counter}>
            {callSaid.length > 0 && (
              <ol className={styles.heard} aria-label={t.callHeard} aria-live="polite">
                {callSaid.map((line, i) => (
                  <li key={i} ref={i === callSaid.length - 1 ? saidLast : undefined} data-by={line.by}>{line.text}</li>
                ))}
              </ol>
            )}
            <p role="status" className={styles.status} data-problem={!!problem}>{problem || saysOnCall}</p>
            <div className={styles.trio}>
              <button className={styles.mic} data-on="true" disabled={callStage === "connecting"} onClick={() => void endCall()}>
                <span><Icon name="hang" size={38} /></span>
                {t.hangUp}
              </button>
            </div>
          </div>
        )}
        {phase === "call" && callStage === "ended" && (
          <div className={styles.ended}>
            {callSaid.some((line) => line.by === "customer") ? (
              <>
                <h2>{t.callPick}</h2>
                <div className={ui.choices}>
                  {callSaid.filter((line) => line.by === "customer").map((line, i) => (
                    <button key={i} type="button" onClick={() => void reelFromCall(line.text.slice(0, 120))}>
                      <small>{line.text}</small>
                    </button>
                  ))}
                </div>
                <details>
                  <summary>{t.callHeard}</summary>
                  <ol className={styles.heard}>
                    {callSaid.map((line, i) => (
                      <li key={i} data-by={line.by}>{line.text}</li>
                    ))}
                  </ol>
                </details>
              </>
            ) : (
              <h2 role="status">{t.callEnded}</h2>
            )}
            <button className={ui.quiet} onClick={leaveCall}>{t.callBack}</button>
          </div>
        )}
        {phase === "film" && (
          <button className={styles.play} data-on={playing} data-open={!!open} onClick={togglePlay} aria-label={playing ? t.pause : t.play}>
            <span><Icon name={playing ? "pause" : "play"} size={40} /></span>
          </button>
        )}
      </div>

      <header className={styles.top}>
        <p className={styles.sign} lang="hi">
          {t.sign}
          {t.under && <small lang="en">{t.under}</small>}
        </p>
        {phase === "shut" && (
          <>
            <nav className={styles.tabs} aria-label={t.pages}>
              <button aria-current={view === "today" || view === "how" ? "page" : undefined} onClick={() => setView("today")}>
                <Icon name="shop" />
                {t.today}
              </button>
              <button aria-current={view !== "today" && view !== "how" ? "page" : undefined} onClick={() => setView("week")}>
                <Icon name="week" />
                {t.week}
              </button>
            </nav>
            <button className={styles.chip} aria-label={t.how} title={t.how} onClick={() => setView("how")}>?</button>
            {flip}
          </>
        )}
      </header>

      {phase === "shut" && view === "today" && (
        <section className={styles.home}>
          <h1>{t.title}</h1>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void openShop();
            }}
          >
            <div className={ui.box}>
              <input
                ref={goods}
                aria-label={t.sells}
                value={sells}
                maxLength={60}
                placeholder={t.sells}
                autoComplete="off"
                onChange={(e) => {
                  setSells(e.target.value);
                  setPrice("");
                }}
              />
              <button
                type="button"
                className={ui.act}
                data-on={saying === "on"}
                disabled={saying === "wait" || reading}
                aria-label={saying === "on" ? t.sayDone : t.say}
                title={saying === "on" ? t.sayDone : t.say}
                onClick={saying === "on" ? finishSaying : startSaying}
              >
                <Icon name={saying === "on" ? "stop" : "mic"} />
              </button>
              <label className={ui.act} aria-busy={reading} title={t.card}>
                <Icon name="camera" />
                <input
                  className={ui.file}
                  type="file"
                  accept="image/*"
                  aria-label={t.card}
                  disabled={busy}
                  onChange={(e) => {
                    void openCard(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
            <div className={`${ui.pills} ${styles.goods}`}>
              {(items.length > 0 ? items : t.examples.map((name) => ({ name, price: "" }))).map((item) => (
                <button key={item.name} type="button" aria-pressed={sells === item.name} onClick={() => choose(item)}>
                  {item.name}
                  {item.price && <b>₹{item.price}</b>}
                </button>
              ))}
            </div>
            <button aria-describedby="note" className={ui.big} disabled={busy}>
              <Icon name="up" size={26} />
              {t.open}
            </button>
            <p id="note" role="status" className={styles.note} hidden={!!problem}>{note}</p>
            {alert}
          </form>
          <div className={styles.ways}>
            <button className={ui.quiet} disabled={busy} onClick={() => void openSample(true)}>
              <Icon name="play" size={20} />
              {t.sample}
            </button>
            <button className={ui.quiet} disabled={busy} onClick={() => (liveReady ? void takeCall() : say("call_unset"))}>
              <Icon name="phone" size={20} />
              {t.live}
            </button>
          </div>
        </section>
      )}

      {phase === "shut" && view === "how" && <How tongue={tongue} onBack={() => setView("today")} onSample={() => void openSample(true)} />}

      <Week
        view={phase === "shut" && view !== "today" && view !== "how" ? view : null}
        onView={setView}
        sells={sells}
        onSells={(what) => {
          setSells(what);
          setPrice("");
        }}
        price={price}
        language={language}
        tongue={tongue}
        kept={kept}
        onKept={keep}
        onUse={(doubt) => void openShop(sells, doubt)}
        install={install}
      />

      {(talking || phase === "call") && (
        <div className={styles.side}>
          <h2>
            <small>{t.visitor}</small> {sells}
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
        <section className={styles.film} data-open={!!open}>
          <h2>{sample === "on" ? t.sampleReady : t.ready}</h2>
          {sample === "on" && <p className={styles.sampleNote}>{t.sampleNote}</p>}
          <div className={styles.over}>
            <button className={styles.chip} onClick={closeShop} aria-label={t.next} title={t.next}>
              <Icon name="close" />
              <span>{t.next}</span>
            </button>
            {sample === "on" && <p className={styles.made}>{t.sampleChip}</p>}
            <button className={styles.chip} disabled={progress !== null || dubbing !== null} onClick={answerAgain} aria-label={t.redo} title={t.redo}>
              {sample === "on" && <Icon name="replay" />}
              <span data-short={sample === "on"}>{t.redo}</span>
            </button>
          </div>

          <div className={styles.rail}>
            <label data-on={!!photo} title={t.photoWhy}>
              <i><Icon name="camera" /></i>
              <b>{t.photo}</b>
              <em>{photo ? t.added : t.add}</em>
              <input
                className={ui.file}
                type="file"
                accept="image/*"
                aria-label={`${t.photo}. ${t.photoWhy}`}
                disabled={progress !== null}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file) setPhoto(await createImageBitmap(file).catch(() => photo));
                }}
              />
            </label>
            {tools.map((tool) => (
              <button
                key={tool.open}
                data-on={tool.on || open === tool.open}
                aria-expanded={open === tool.open}
                disabled={progress !== null}
                onClick={() => {
                  setProblem("");
                  setOpen(open === tool.open ? "" : tool.open);
                }}
              >
                <i><Icon name={tool.icon} /></i>
                <b>{tool.label}</b>
                <em>{tool.value}</em>
              </button>
            ))}
          </div>

          <div className={styles.foot}>
            {!open && problem && <p role="alert" className={styles.status} data-problem="true">{problem}</p>}
            {noisy && !problem && !video && <p className={styles.status}>{t.noisyFilm}</p>}
            {sample === "on" && !video && progress === null ? (
              <>
                <button className={ui.big} onClick={closeShop}>{t.sampleTry}</button>
                <button className={styles.second} disabled={translating} onClick={voices && !dubbed ? () => setOpen("voices") : make}>{translating ? t.secondWait : t.sampleMake}</button>
              </>
            ) : (
              makeIt
            )}
          </div>

          {open === "name" && (
            <Sheet title={t.shopTitle} done={t.done} onClose={() => setOpen("")}>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setOpen("");
                }}
              >
                <div className={ui.box}>
                  <input data-first aria-label={t.shopTitle} value={shopName} maxLength={28} placeholder={t.shopHint} autoComplete="organization" enterKeyHint="done" onChange={(e) => setShopName(e.target.value)} />
                </div>
              </form>
            </Sheet>
          )}
          {open === "headline" && (
            <Sheet title={t.hooks} done={t.done} onClose={() => setOpen("")}>
              {advice && <p className={styles.coach}><b>{t.coach}:</b> {advice.coach}</p>}
              <div className={ui.choices}>
                {written && (
                  <button type="button" aria-pressed={style === ""} onClick={() => setStyle("")}>
                    {t.hookFirst}
                    <small>{written.hook}</small>
                  </button>
                )}
                {advice?.hooks.map((hook) => (
                  <button key={hook.style} type="button" aria-pressed={style === hook.style} onClick={() => setStyle(hook.style)}>
                    {hook.style === "trust" ? t.hookTrust : hook.style === "punchy" ? t.hookPunchy : t.hookPrice}
                    <small>{hook.hook}</small>
                  </button>
                ))}
              </div>
              {!advice && <p role="status" className={ui.why}>{coaching || dubbed ? t.coachWait : t.coachNone}</p>}
            </Sheet>
          )}
          {open === "captions" && (
            <Sheet title={t.second} done={t.done} onClose={() => setOpen("")}>
              {pickLanguage(t.secondNone, second, (to) => {
                setProblem("");
                setSecond(to);
              })}
              {translating && <p role="status" className={`${ui.why} ${styles.under}`}>{t.secondWait}</p>}
              {alert}
            </Sheet>
          )}
          {open === "voices" && (
            <Sheet title={t.voicesTitle} done={t.done} onClose={() => setOpen("")}>
              {pickLanguage(
                t.voicesOwn,
                voices,
                (to) => {
                  setProblem("");
                  setVoices(to);
                },
                dubbing !== null,
              )}
              {voices && !dubbed && (
                <>
                  <p className={`${ui.why} ${styles.under}`}>{t.dubWhy}</p>
                  {makeIt}
                </>
              )}
              {alert}
            </Sheet>
          )}
          {open === "made" && video && (
            <Sheet title={t.posting} done={t.back} onClose={() => setOpen("")}>
              <div className={styles.post}>
                {canShare && (
                  <button data-first className={ui.big} onClick={share}>
                    <Icon name="share" />
                    {t.share}
                  </button>
                )}
                <a className={canShare ? ui.plain : ui.big} href={video.url} download={video.name}>
                  <Icon name="save" />
                  {t.save}
                </a>
              </div>
              {alert}
              {words && (
                <div className={styles.words}>
                  <h3>{t.caption}</h3>
                  <p>{words.caption}</p>
                  <button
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
              <button className={`${ui.quiet} ${styles.on}`} onClick={() => setOpen("after")}>
                {t.after}
                <Icon name="next" size={20} />
              </button>
            </Sheet>
          )}
          {open === "after" && (
            <Sheet title={sample !== "on" && todayUp ? t.dayUp(dayName) : t.after} done={t.back} onClose={() => setOpen(video ? "made" : "")}>
              {kept && sample !== "on" && <Days kept={kept} onChange={keep} tongue={tongue} after />}
              {coach && coach.tomorrow.length > 0 && (
                <>
                  <h3 className={styles.tomorrow}>{t.tomorrow}</h3>
                  <div className={ui.choices}>
                    {coach.tomorrow.map((doubt) => (
                      <button
                        key={doubt}
                        type="button"
                        onClick={() => {
                          const selling = sells;
                          // Tomorrow's customer comes for the same goods, also after the sample.
                          own.current = null;
                          closeShop();
                          void openShop(selling, doubt);
                        }}
                      >
                        <small>{doubt}</small>
                      </button>
                    ))}
                  </div>
                </>
              )}
              <button className={`${ui.quiet} ${styles.on}`} onClick={closeShop}>{sample === "on" ? t.sampleTry : t.next}</button>
            </Sheet>
          )}
        </section>
      )}
    </main>
  );
}
