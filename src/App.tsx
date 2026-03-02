import type { FormEvent } from "react";
import { useEffect, useMemo, useState } from "react";
import { callIntakeApi } from "./shared/intakeApi";
import {
  createIntakeFallback,
  createTasks,
  fetchTasksForThisWeek,
  fetchTasksForToday,
  hasSupabaseConfig,
  type Task as SupabaseTask,
} from "./shared/supabaseClient";
import { getCurrentUserId } from "./shared/config";
import "./App.css";

type DisplayTask = {
  id: string;
  title: string;
  notes?: string;
  dueLabel: string;
  chip?: string;
  statusLabel?: string;
};

const todayMockTasks: DisplayTask[] = [
  {
    id: "today-1",
    title: "Confirm summer camp dates",
    notes: "Check email from Redwood Camp about week preferences.",
    dueLabel: "Gentle nudge for today",
    chip: "Kids",
    statusLabel: "Not started",
  },
  {
    id: "today-2",
    title: "Text Mia about her week",
    notes: "You wanted to check in after her presentation.",
    dueLabel: "Tonight is perfect",
    chip: "Friends",
    statusLabel: "Open",
  },
];

const weekMockTasks: DisplayTask[] = [
  {
    id: "week-1",
    title: "Book flights for fall break",
    notes: "Hold a few options so prices don't creep up.",
    dueLabel: "Gently soon · This week",
    chip: "Family",
    statusLabel: "Planning",
  },
  {
    id: "week-2",
    title: "Schedule annual checkup",
    notes: "Pick a morning that feels spacious, not rushed.",
    dueLabel: "Any calm morning this week",
    chip: "You",
    statusLabel: "Open",
  },
];

type CaptureStatus = "idle" | "saving" | "saved";
type DataStatus = "idle" | "loading" | "ready";

function App() {
  const [captureText, setCaptureText] = useState("");
  const [status, setStatus] = useState<CaptureStatus>("idle");
  const hasSupabase = hasSupabaseConfig();
  const [dataStatus, setDataStatus] = useState<DataStatus>(
    hasSupabase ? "idle" : "ready",
  );
  const [todayTasks, setTodayTasks] = useState<DisplayTask[]>(
    hasSupabase ? [] : todayMockTasks,
  );
  const [weekTasks, setWeekTasks] = useState<DisplayTask[]>(
    hasSupabase ? [] : weekMockTasks,
  );

  const isSubmitting = status === "saving";

  const statusMessage = useMemo(() => {
    if (status === "saving") {
      return "I’m holding that for you…";
    }
    if (status === "saved") {
      return "Got it. I’ll keep this safe.";
    }
    return "You don’t have to phrase it perfectly. Just tell me what’s on your mind.";
  }, [status]);

  useEffect(() => {
    if (!hasSupabase) return;

    let cancelled = false;
    const userId = getCurrentUserId();

    async function load() {
      try {
        setDataStatus("loading");
        const [today, week] = await Promise.all([
          fetchTasksForToday(userId),
          fetchTasksForThisWeek(userId),
        ]);
        if (cancelled) return;

        const mapToDisplay = (task: SupabaseTask): DisplayTask => {
          let dueLabel = "Whenever it feels right";
          if (task.scope === "today") {
            dueLabel = "Gentle nudge for today";
          } else if (task.scope === "week") {
            dueLabel = "Any time this week";
          }

          let statusLabel: string | undefined;
          if (task.status === "in_progress") statusLabel = "In progress";
          else if (task.status === "done") statusLabel = "Done";
          else if (task.status === "open" || !task.status)
            statusLabel = "Open";

          return {
            id: task.id,
            title: task.title,
            notes: task.notes ?? undefined,
            dueLabel,
            statusLabel,
          };
        };

        setTodayTasks(today.map(mapToDisplay));
        setWeekTasks(week.map(mapToDisplay));
        setDataStatus("ready");
      } catch {
        if (cancelled) return;
        setTodayTasks(todayMockTasks);
        setWeekTasks(weekMockTasks);
        setDataStatus("ready");
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [hasSupabase]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = captureText.trim();
    if (!trimmed) return;

    setStatus("saving");

    const userId = getCurrentUserId();
    const timestamp = new Date().toISOString();

    try {
      const apiResult = await callIntakeApi({
        userId,
        rawText: trimmed,
        source: "chrome_side_panel",
        timestamp,
      });

      if ("tasks" in apiResult && apiResult.tasks.length > 0) {
        const created = await createTasks(
          userId,
          apiResult.tasks as Omit<
            SupabaseTask,
            "id" | "user_id" | "created_at"
          >[],
        );

        const toDisplay = (created.length ? created : apiResult.tasks).map(
          (task) => {
            const full =
              "id" in task
                ? (task as SupabaseTask)
                : ({
                    ...task,
                    id: crypto.randomUUID(),
                    user_id: userId,
                  } as SupabaseTask);

            let dueLabel = "Whenever it feels right";
            if (full.scope === "today") {
              dueLabel = "Gentle nudge for today";
            } else if (full.scope === "week") {
              dueLabel = "Any time this week";
            }

            let statusLabel: string | undefined;
            if (full.status === "in_progress") statusLabel = "In progress";
            else if (full.status === "done") statusLabel = "Done";
            else if (full.status === "open" || !full.status)
              statusLabel = "Open";

            return {
              id: full.id,
              title: full.title,
              notes: full.notes ?? undefined,
              dueLabel,
              statusLabel,
            } satisfies DisplayTask;
          },
        );

        if (toDisplay.length) {
          setTodayTasks((current) => [...toDisplay, ...current]);
        }
      } else {
        await createIntakeFallback(userId, trimmed);
      }
    } catch {
      await createIntakeFallback(userId, trimmed);
    }

    setStatus("saved");
    setCaptureText("");

    window.setTimeout(() => {
      setStatus("idle");
    }, 1600);
  };

  return (
    <div className="anren-panel">
      <header className="anren-panel-header">
        <div className="anren-panel-title">
          <span className="anren-panel-title-label">Anren</span>
          <h1 className="anren-panel-title-heading">
            Where the mental load rests.
          </h1>
        </div>
        <p className="anren-panel-subcopy">
          A calm side panel beside your calendar that remembers the household
          details, so you don&apos;t have to.
        </p>
      </header>

      <main className="anren-panel-main">
        {hasSupabase && dataStatus === "loading" && (
          <p className="reassuring-text">
            Gathering what you&apos;re already holding for today…
          </p>
        )}
        {hasSupabase &&
          dataStatus === "ready" &&
          todayTasks.length === 0 &&
          weekTasks.length === 0 && (
            <p className="reassuring-text">
              You&apos;re all caught up. Anything new you tell me here will be
              saved for you.
            </p>
          )}
        {!hasSupabase && (
          <p className="reassuring-text">
            These are gentle example cards. Once Supabase is connected, this
            will reflect your real household tasks.
          </p>
        )}
        <section className="anren-section">
          <div className="anren-section-header">
            <span className="anren-section-title">Today</span>
            <span className="anren-section-subtle-meta">
              Gentle priorities for the day
            </span>
          </div>
          <ul className="task-list">
            {todayTasks.map((task) => (
              <li key={task.id} className="task-card">
                <div className="task-title-row">
                  <span className="task-title">{task.title}</span>
                  {task.chip ? (
                    <span className="task-chip">{task.chip}</span>
                  ) : null}
                </div>
                {task.notes ? (
                  <p className="task-subcopy">{task.notes}</p>
                ) : null}
                <div className="task-meta-row">
                  <span className="task-due">{task.dueLabel}</span>
                  {task.statusLabel ? (
                    <span className="task-status-pill">{task.statusLabel}</span>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="anren-section">
          <div className="anren-section-header">
            <span className="anren-section-title">This week</span>
            <span className="anren-section-subtle-meta">
              Things future you will appreciate
            </span>
          </div>
          <ul className="task-list">
            {weekTasks.map((task) => (
              <li key={task.id} className="task-card">
                <div className="task-title-row">
                  <span className="task-title">{task.title}</span>
                  {task.chip ? (
                    <span className="task-chip">{task.chip}</span>
                  ) : null}
                </div>
                {task.notes ? (
                  <p className="task-subcopy">{task.notes}</p>
                ) : null}
                <div className="task-meta-row">
                  <span className="task-due">{task.dueLabel}</span>
                  {task.statusLabel ? (
                    <span className="task-status-pill">{task.statusLabel}</span>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="anren-panel-footer">
        <form className="capture-form" onSubmit={handleSubmit}>
          <span className="capture-label">Intake</span>
          <div className="capture-row">
            <textarea
              id="capture-input"
              className="capture-input"
              placeholder="Tell me everything that’s tumbling around in your head for this week…"
              value={captureText}
              onChange={(event) => setCaptureText(event.target.value)}
              disabled={isSubmitting}
            />
            <button
              type="submit"
              className="capture-button"
              disabled={isSubmitting || !captureText.trim()}
            >
              Hold this
            </button>
          </div>
          <p className="capture-status">{statusMessage}</p>
        </form>
      </footer>
    </div>
  );
}

export default App;

