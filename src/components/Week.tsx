import { useEffect, useState } from "react";
import { checkCoworkConnector, type ListedTool } from "@/lib/cowork-check";
import type { Kept } from "@/lib/days";
import type { Install } from "@/lib/install";
import type { Language } from "@/lib/languages";
import { SHUTTER_URL } from "@/lib/link";
import { doubtForTalk, REMINDER_CHANNELS, REMINDER_TIMES, reminderFor, type ReminderChannel, type ReminderTime } from "@/lib/reminder";
import { MAX_CHANGE, askPlanner, plannerReady, type PlannedDay, type PlanStep } from "@/lib/week";
import { WORDS, type Tongue } from "@/lib/words";
import { Days } from "./Days";
import { Icon } from "./Icon";
import { Page } from "./Page";
import how from "./How.module.css";
import ui from "./Ui.module.css";
import styles from "./Week.module.css";

const COWORK_URL = "https://indus.sarvam.ai/indus";
const CONNECTOR_URL = `${SHUTTER_URL}/api/mcp`;
const SKILL_FILE = "/shutter-cowork-skill.md";

type PlanDay = { day: number; objection: string; angle: string } & Partial<Pick<PlannedDay, "date" | "occasion">>;
/** `note` and `state` come only from the planner agent, and `state` is what lets the owner ask it for a change. */
type PlanState = { status: "idle" | "loading" | "done" | "failed"; days: PlanDay[]; sells: string; language: Language | ""; note?: string; state?: string };
type ChangeState = "idle" | "loading" | "failed";
type CheckState = { status: "idle" | "loading" | "done" | "failed"; tools: ListedTool[] };

export type WeekView = "week" | "plan" | "remind";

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

/**
 * My week: the New Year promise, seven planned videos, and the morning reminder. It stays loaded behind the
 * other screens, so a plan is still there after a talk.
 */
export function Week({
  view,
  onView,
  sells,
  onSells,
  price,
  language,
  tongue,
  kept,
  onKept,
  onUse,
  install,
}: {
  /** Null while another screen is open. */
  view: WeekView | null;
  onView: (view: WeekView) => void;
  sells: string;
  onSells: (sells: string) => void;
  price: string;
  language: Language;
  tongue: Tongue;
  kept: Kept | null;
  onKept: (kept: Kept) => void;
  onUse: (doubt: string) => void;
  install: Install;
}) {
  const t = WORDS[tongue];
  const [copied, setCopied] = useState<"" | "url" | "prompt">("");
  const [time, setTime] = useState<ReminderTime>("9 AM");
  const [channel, setChannel] = useState<ReminderChannel>("cowork");
  const [plan, setPlan] = useState<PlanState>({ status: "idle", days: [], sells: "", language: "" });
  const [step, setStep] = useState<PlanStep>("search");
  /** The one day that shows how to answer. */
  const [open, setOpen] = useState<number | null>(null);
  const [change, setChange] = useState("");
  const [changing, setChanging] = useState<ChangeState>("idle");
  const [hasAgent, setHasAgent] = useState(false);
  const [needs, setNeeds] = useState(false);
  const [check, setCheck] = useState<CheckState>({ status: "idle", tools: [] });
  const reminder = reminderFor({ sells, price, language }, tongue, time, channel);
  const hasShop = sells.trim().length >= 2;
  // A plan belongs to the shop it was written for.
  const planned = plan.status === "done" && plan.sells === sells.trim() && plan.language === language;

  useEffect(() => {
    plannerReady()
      .then(setHasAgent)
      .catch(() => undefined);
  }, []);

  function copy(what: "url" | "prompt", text: string) {
    navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopied(what);
        setTimeout(() => setCopied(""), 1800);
      })
      .catch(() => undefined);
  }

  function show(made: Omit<PlanState, "status">) {
    setPlan({ status: "done", ...made });
    setOpen(made.days[0]?.day ?? null);
    window.scrollTo(0, 0);
  }

  async function makePlan() {
    if (!hasShop) return setNeeds(true);
    onView("plan");
    if (plan.status === "loading") return;
    const shop = { sells: sells.trim(), language };
    setPlan({ status: "loading", days: [], ...shop });
    setChanging("idle");
    setChange("");
    setStep("search");
    if (hasAgent) {
      try {
        return show({ ...(await askPlanner({ ...shop, price }, setStep)), ...shop });
      } catch {
        // The connector can still write a week, without the look at what is coming up.
        setStep("write");
      }
    }
    try {
      show({ days: await fetchWeek(shop.sells, price, language), ...shop });
    } catch {
      setPlan({ status: "failed", days: [], ...shop });
    }
  }

  async function changePlan() {
    const wish = change.trim();
    if (!plan.state || wish.length < 2 || changing === "loading") return;
    setChanging("loading");
    try {
      show({ ...plan, ...(await askPlanner({ state: plan.state, change: wish }, () => undefined)) });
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

  const waiting = !hasAgent ? t.planWait : step === "search" ? t.planSearch : t.planWrite;
  const place = tongue === "hi" ? "hi-IN" : "en-IN";
  const part = (date: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(place, { ...options, timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
  const timeLabel = (value: ReminderTime) => (tongue === "hi" ? { "8 AM": "सुबह 8", "9 AM": "सुबह 9", "11 AM": "सुबह 11", "7 PM": "शाम 7" }[value] : value);
  const channelLabel = (value: ReminderChannel) => ({ email: t.remindEmail, slack: t.remindSlack, cowork: t.remindHere })[value];

  if (view === "week") {
    return (
      <Page key="week" title={t.week} tongue={tongue}>
        {kept && <Days kept={kept} onChange={onKept} tongue={tongue} />}

        <form
          className={styles.plan}
          onSubmit={(e) => {
            e.preventDefault();
            if (planned) onView("plan");
            else void makePlan();
          }}
        >
          <h3>{t.plan}</h3>
          <p>{t.planWhy}{hasAgent && <> {t.planAgentWhy}</>}</p>
          <div className={ui.box}>
            <input
              aria-label={t.sells}
              value={sells}
              maxLength={60}
              placeholder={t.sells}
              autoComplete="off"
              onChange={(e) => {
                setNeeds(false);
                onSells(e.target.value);
              }}
            />
          </div>
          <p role="alert" className={ui.problem}>{needs && !hasShop ? t.planNeed : ""}</p>
          <button className={ui.big}>
            <Icon name="week" />
            {planned ? t.planSee : t.planMake}
          </button>
        </form>

        <button type="button" className={styles.row} onClick={() => onView("remind")}>
          <Icon name="bell" size={26} />
          <span>
            <b>{t.remind}</b>
            <small>{t.remindWith}</small>
          </span>
          <Icon name="next" />
        </button>
        {install.how === "ask" && (
          <button type="button" className={styles.row} onClick={install.ask}>
            <Icon name="install" size={26} />
            <span>
              <b>{t.install}</b>
              <small>{t.installWhy}</small>
            </span>
            <Icon name="next" />
          </button>
        )}
        {install.how === "apple" && (
          <p className={styles.row}>
            <Icon name="install" size={26} />
            <span>
              <b>{t.install}</b>
              <small>{t.installApple}</small>
            </span>
          </p>
        )}
      </Page>
    );
  }

  if (view === "plan") {
    return (
      <Page key="plan" title={t.planFor(plan.sells)} tongue={tongue} onBack={() => onView("week")}>
        <p role="status" className={styles.status}>
          {plan.status === "loading" ? waiting : ""}
        </p>
        {plan.status === "loading" && (
          <div className={styles.blank} aria-hidden="true">
            {Array.from({ length: 7 }, (_, i) => <i key={i} />)}
          </div>
        )}
        {plan.status === "failed" && <p role="alert" className={ui.problem}>{t.planFailed}</p>}
        {plan.status === "done" && (
          <>
            {plan.note && <p className={styles.note}>{plan.note}</p>}
            <ol className={styles.days}>
              {plan.days.map((d) => (
                <li key={d.day} data-open={open === d.day}>
                  <button type="button" aria-expanded={open === d.day} onClick={() => setOpen(open === d.day ? null : d.day)}>
                    <span className={styles.date}>
                      {d.date ? part(d.date, { day: "numeric" }) : d.day}
                      <small>{d.date ? part(d.date, { weekday: "short" }) : t.planDay}</small>
                    </span>
                    <span>
                      {d.occasion && <small className={styles.occasion}>{t.planOccasion(d.occasion)}</small>}
                      <b>{d.objection}</b>
                    </span>
                    <Icon name="down" size={22} />
                  </button>
                  {open === d.day && (
                    <div>
                      <p><b>{t.planAngle}:</b> {d.angle}</p>
                      <button type="button" onClick={() => onUse(doubtForTalk(d.objection))}>{t.planUse}</button>
                    </div>
                  )}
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
                <label htmlFor="week-change">{t.planChange}</label>
                <div className={ui.box}>
                  <input id="week-change" value={change} maxLength={MAX_CHANGE} placeholder={t.planChangeHint} autoComplete="off" onChange={(e) => setChange(e.target.value)} />
                  <button className={ui.act} data-send aria-label={t.send} title={t.send} disabled={change.trim().length < 2 || changing === "loading"}>
                    <Icon name="send" />
                  </button>
                </div>
                <p role="status" className={styles.status}>
                  {changing === "loading" ? t.planChanging : changing === "failed" ? t.planChangeFailed : ""}
                </p>
              </form>
            )}
          </>
        )}
        {plan.status !== "loading" && (
          <button type="button" className={ui.quiet} disabled={changing === "loading"} onClick={() => void makePlan()}>
            <Icon name="replay" size={20} />
            {t.planAgain}
          </button>
        )}
      </Page>
    );
  }

  if (view === "remind") {
    return (
      <Page key="remind" title={t.remindTitle} tongue={tongue} onBack={() => onView("week")}>
        <p className={styles.lead}>{t.remindWhy}</p>
        <ol className={`${how.steps} ${styles.guide}`}>
          <li>
            <b>{t.remindStep1}</b>
            {t.remindStep1How}
            <div className={styles.copy}>
              <input aria-label={t.remindUrl} readOnly value={CONNECTOR_URL} onFocus={(e) => e.currentTarget.select()} />
              <button type="button" className={ui.line} onClick={() => copy("url", CONNECTOR_URL)}>{copied === "url" ? t.copied : t.copy}</button>
            </div>
            <details>
              <summary>{t.remindStuck}</summary>
              <p>{t.remindStuckHow}</p>
            </details>
          </li>
          <li>
            <b>{t.remindStep2}</b>
            {t.remindStep2How}
            <a className={ui.line} href={SKILL_FILE} download="shutter-cowork-skill.md">{t.remindSkill}</a>
          </li>
          <li>
            <b>{t.remindStep3}</b>
            <div className={`${ui.pills} ${styles.when}`} role="group" aria-label={t.remindTime}>
              {REMINDER_TIMES.map((value) => (
                <button key={value} type="button" aria-pressed={time === value} onClick={() => setTime(value)}>{timeLabel(value)}</button>
              ))}
            </div>
            <div className={`${ui.pills} ${styles.when}`} role="group" aria-label={t.remindChannel}>
              {REMINDER_CHANNELS.map((value) => (
                <button key={value} type="button" aria-pressed={channel === value} onClick={() => setChannel(value)}>{channelLabel(value)}</button>
              ))}
            </div>
            {t.remindStep3How}
            <button type="button" className={ui.line} onClick={() => copy("prompt", reminder)}>{copied === "prompt" ? t.copied : t.remindCopy}</button>
            <details>
              <summary>{t.remindSee}</summary>
              <p>{reminder}</p>
            </details>
          </li>
        </ol>
        <a className={ui.big} href={COWORK_URL} target="_blank" rel="noopener noreferrer">{t.remindOpen}</a>

        <button type="button" className={styles.row} disabled={check.status === "loading"} onClick={() => void testConnector()}>
          <Icon name="link" size={26} />
          <span>
            <b>{t.check}</b>
            <small>{t.checkWhy}</small>
          </span>
          <Icon name="next" />
        </button>
        <p role="status" className={styles.status}>
          {check.status === "loading" ? t.checkWait : check.status === "done" ? t.checkOk : check.status === "failed" ? t.checkFailed : ""}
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
      </Page>
    );
  }

  return null;
}
