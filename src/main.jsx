import { WinnerPreview } from "./WinnerPreview.jsx";
import { Ceremony } from "./Ceremony.jsx";
import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import "./holiday.css";
import { Avatar } from "./Avatar.jsx";
import { CreateUserDialog } from "./CreateUserDialog.jsx";
import { NominationLeaders } from "./NominationLeaders.jsx";
import { UserPassword } from "./UserPassword.jsx";
import { ProfilePicker } from "./ProfilePicker.jsx";
import { VoterBoard } from "./VoterBoard.jsx";
import { HolidayDecor, HolidayTree, FestiveGarland, LoginDecor } from "./HolidayDecor.jsx";
import { RANK_POINTS } from "../shared/voting-rules.js";
import { ProfilePage } from "./ProfilePage.jsx";
import { Snowfall, useSnowfallPreference } from "./Snowfall.jsx";
import { AdminVotingProgress } from "./AdminVotingProgress.jsx";
import { voterVoteStatus } from "./voting-progress.js";

async function api(path, body, method = "POST") {
  const response = await fetch(
    `/api${path}`,
    body === undefined
      ? { credentials: "same-origin" }
      : {
          method,
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
  );
  const result = await response.json();
  if (!response.ok) {
    const error = new Error(result.error ?? "Не удалось выполнить запрос.");
    error.status = response.status;
    throw error;
  }
  return result;
}
function Brand() {
  return (
    <a className="brand" href="/" aria-label="МозгоОскар — 2026 — главная">
      <img src="/logo.png" alt="" width="56" height="56" />
      <span>
        🏆 МОЗГООСКАР — 2026
      </span>
    </a>
  );
}
function Field({ label, ...props }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input {...props} />
    </label>
  );
}
function VoterVoteStatus({ user, nominationCount }) {
  const status = voterVoteStatus(user, nominationCount);
  const label = status.state === "complete"
    ? `✓ Проголосовал полностью · ${status.count} из ${status.total}`
    : status.state === "partial"
      ? `Голосует: ${status.count} из ${status.total}`
      : status.state === "waiting"
        ? "Номинаций пока нет"
        : "Ещё не голосовал";
  return <small className={`user-vote-status is-${status.state}`}>{label}</small>;
}
function Empty({ title, children }) {
  return (
    <div className="empty">
      <span className="star" aria-hidden="true">
        ✦
      </span>
      <h2>{title}</h2>
      <p>{children}</p>
    </div>
  );
}
function VoteConfirmation({ pending, busy, onCancel, onConfirm }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="vote-title"
      aria-describedby="vote-description"
      className="panel modal"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onCancel();
      }}
    >
      <span className="eyebrow">ТВОЙ ВЫБОР</span>
      <h2 id="vote-title">Твои фавориты</h2>
      <ol className="vote-confirmation-ranking">{pending.ranking.map((person, index) => <li key={person.id}>
        <span>{person.name}</span><strong>{RANK_POINTS[index]} б.</strong>
      </li>)}</ol>
      <p id="vote-description">
        Номинация «{pending.nomination.title}». После отправки изменить голос
        нельзя.
      </p>
      <div className="modal-actions">
        <button
          className="secondary"
          autoFocus
          disabled={busy}
          onClick={onCancel}
        >
          Вернуться
        </button>
        <button disabled={busy} onClick={onConfirm}>
          {busy ? "Отправляем…" : "Подтвердить голос"}
        </button>
      </div>
    </dialog>
  );
}
function App() {
  const [snowEnabled, setSnowEnabled] = useSnowfallPreference();
  const [avatarUser, setAvatarUser] = useState(null);
  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState("nominations");
  const [users, setUsers] = useState([]);
  const [results, setResults] = useState([]);
  const [ceremony, setCeremony] = useState(null);
  const [winnerPreview, setWinnerPreview] = useState(null);
  const [pendingVote, setPendingVote] = useState(null);
  const [creatingUser, setCreatingUser] = useState(false);
  const [page, setPage] = useState(() => window.location.hash === "#profile" ? "profile" : "voting");
  useEffect(() => {
    const navigate = () => setPage(window.location.hash === "#profile" ? "profile" : "voting");
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  useEffect(() => {
    if (state?.user.role !== "root") return;
    let cancelled = false;
    let refreshing = false;
    async function updateAdminData() {
      if (document.hidden || refreshing) return;
      refreshing = true;
      try {
        const [nextUsers, nextResults] = await Promise.all([
          api("/admin/users"),
          api("/admin/results"),
        ]);
        if (!cancelled) {
          setUsers(nextUsers);
          setResults(nextResults);
        }
      } catch (error) {
        if (!cancelled) {
          if (error.status === 401) setState(null);
          else setError(error.message);
        }
      } finally { refreshing = false; }
    }
    const timer = setInterval(updateAdminData, 15000);
    document.addEventListener("visibilitychange", updateAdminData);
    return () => { cancelled = true; clearInterval(timer); document.removeEventListener("visibilitychange", updateAdminData); };
  }, [state?.user.role]);
  async function refresh() {
    const next = await api("/state");
    if (next.user.role === "root") {
      const [nextUsers, nextResults] = await Promise.all([
        api("/admin/users"),
        api("/admin/results"),
      ]);
      setUsers(nextUsers);
      setResults(nextResults);
    }
    setState(next);
  }
  useEffect(() => {
    refresh()
      .catch((error) => {
        if (error.status !== 401) setError(error.message);
      })
      .finally(() => setLoading(false));
  }, []);
  async function run(action, message = "") {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      await refresh();
      setNotice(message);
      return true;
    } catch (error) {
      setPendingVote(null);
      if (error.status === 401) {
        setState(null);
        setPendingVote(null);
      }
      setError(error.message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function login(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    await run(() => api("/login", data));
  }
  async function logout() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api("/logout", {});
      setState(null);
      setUsers([]);
      setResults([]);
      setPendingVote(null);
      setPage("voting");
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  async function resetVotes() {
    const userId = state.user.id;
    const reset = await run(async () => {
      await api("/votes/reset", {});
      setState(previous => previous ? { ...previous, votes: [], voteResetUsed: true, catalogLocked: true } : previous);
      try {
        const prefix = `mzg:ranking:${userId}:`;
        for (let index = localStorage.length - 1; index >= 0; index--) {
          const key = localStorage.key(index);
          if (key?.startsWith(prefix)) localStorage.removeItem(key);
        }
      } catch { /* Server-side reset works even when local storage is unavailable. */ }
    }, "Голоса отменены. Можно проголосовать заново.");
    if (reset) window.location.hash = "";
  }
  async function formAction(event, path, message) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    await run(async () => {
      await api(path, data);
      form.reset();
    }, message);
  }
  const root = state?.user.role === "root";
  const participants = users.filter(user => user.role !== "root");
  const participantLimitReached = participants.length >= 15;
  const catalogLocked = state?.catalogLocked ?? users.some(user => user.votes_count > 0);
  return (
    <>
      <HolidayDecor />
      <Snowfall enabled={snowEnabled} />
      <header className="header">
        <FestiveGarland />
        <Brand />
        {state && (
          <a className="account profile-link" href="#profile" aria-label={`Профиль: ${state.user.name}`}
            aria-current={page === "profile" ? "page" : undefined}>
            <Avatar person={state.user} />
          </a>
        )}
      </header>
      <main className={root && page !== "profile" ? "admin-workspace" : undefined}>
        {error && (
          <div className="message error" role="alert">
            {error}
          </div>
        )}
        {notice && (
          <div className="message success" role="status">
            {notice}
          </div>
        )}
        {loading ? (
          <Empty title="Минуточку…">Готовим твою премию.</Empty>
        ) : !state ? (
          <div className="login-layout">
            <section className="intro">
              <span className="eyebrow login-intro-eyebrow">Скоро закончится 2026 год. Спасибо Вам за работу!</span>
              <h1>Каждый из вас — часть нашей МозгоМанской семьи!</h1>
              <p className="login-intro-copy">
                Выбираем тех, кто делает Мозгоманию особенной.
                <br />
                Твой голос — часть нашей общей истории.
              </p>
              <HolidayTree />
              <div className="intro-bottom">
                <span aria-hidden="true">✦</span> С теплом, от своих — своим
              </div>
            </section>
            <form className="panel login" onSubmit={login}>
              <LoginDecor />
              <span className="eyebrow">МОЗГОМАНИЯ · НОВЫЙ ГОД</span>
              <h2>С праздником, команда!</h2>
              <Field
                label="Логин"
                name="login"
                autoComplete="username"
                maxLength={32}
                required
              />
              <Field
                label="Пароль"
                name="password"
                type="password"
                autoComplete="current-password"
                maxLength={128}
                required
              />
              <button disabled={busy}>
                {busy ? "Входим…" : "Хочу голосовать →"}
              </button>
            </form>
          </div>
        ) : page === "profile" ? (
          <ProfilePage state={state} busy={busy} onLogout={logout} onResetVotes={resetVotes} snowEnabled={snowEnabled} onSnowChange={setSnowEnabled} />
        ) : (
          <>
            {root ? (
              <>
                <div className="toolbar">
                  <nav aria-label="Панель организатора">
                    {[
                      ["nominations", "Номинации", state.nominations.length],
                      [
                        "users",
                        "Участники",
                        users.filter((user) => user.role !== "root").length,
                      ],
                      ["awards", "Награждение", null],
                    ].map(([key, title, count]) => (
                      <button
                        key={key}
                        className={tab === key ? "tab active" : "tab"}
                        aria-current={tab === key ? "page" : undefined}
                        onClick={() => setTab(key)}
                      >
                        {title}
                        {count !== null && <span>{count}</span>}
                      </button>
                    ))}
                  </nav>
                </div>
                <AdminVotingProgress users={users} nominationCount={state.nominations.length} />
                {tab === "users" && (
                    <section className="panel team-panel">
                      <div className="team-heading">
                        <h2>Наша команда <span className="team-count">{participants.length} / 15</span></h2>
                        <button type="button" disabled={busy || participantLimitReached}
                          title={participantLimitReached ? "Максимум 15 участников" : undefined}
                          onClick={() => setCreatingUser(true)}>Добавить пользователя</button>
                      </div>
                      {catalogLocked && <p className="help">Голосование уже началось. Состав участников зафиксирован, удаление недоступно.</p>}
                      {participants.length === 0 ? (
                        <Empty title="Команда ещё собирается">Добавь первого участника.</Empty>
                      ) : (
                        <ul className="user-list">
                          {participants.map((user) => (
                            <li key={user.id}>
                              <Avatar person={user} />
                              <div className="user-name">
                                <strong>{user.name}</strong>
                                <small>
                                  @{user.login}
                                </small>
                                <VoterVoteStatus user={user} nominationCount={state.nominations.length} />
                                <UserPassword user={user} disabled={busy} request={api} onChanged={refresh} />
                              </div>
                              <button type="button" className="secondary user-photo-action" disabled={busy}
                                aria-label={`Выбрать фото для ${user.name}`} onClick={() => setAvatarUser(user)}>
                                {user.avatar ? "Сменить фото" : "Выбрать фото"}
                              </button>
                              {user.role !== "root" && (
                                <button
                                  className="text-button danger"
                                  disabled={busy || catalogLocked}
                                  title={catalogLocked ? "После первого голоса состав участников зафиксирован" : undefined}
                                  aria-label={`Удалить участника ${user.name}`}
                                  onClick={() => {
                                    if (!confirm(`Удалить участника «${user.name}»? Его аккаунт будет удалён из всех номинаций. Это действие нельзя отменить.`)) return;
                                    run(
                                      () =>
                                        api(
                                          `/admin/users/${user.id}`,
                                          {},
                                          "DELETE",
                                        ),
                                      "Участник удалён.",
                                    );
                                  }}
                                >
                                  Удалить
                                </button>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                )}
                {tab === "nominations" && (
                  <div className="admin-grid">
                    <section className="panel">
                      <h2>Новая номинация</h2>
                      <p>
                        Во всех номинациях участвует общий список участников.
                      </p>
                      <form
                        onSubmit={(event) =>
                          formAction(
                            event,
                            "/admin/nominations",
                            "Номинация добавлена.",
                          )
                        }
                      >
                        <Field
                          label="Название"
                          name="title"
                          maxLength={120}
                          required
                        />
                        <label className="field">
                          <span>Описание</span>
                          <textarea
                            name="description"
                            maxLength={1000}
                            rows={3}
                          />
                        </label>
                        <button disabled={busy}>
                          Добавить номинацию
                        </button>
                      </form>
                      <p className="help">
                        После первого голоса состав номинаций и участников
                        фиксируется.
                      </p>
                    </section>
                    <section className="nomination-list">
                      {state.nominations.length === 0 ? (
                        <div className="panel">
                          <Empty title="У каждой звезды будет имя">
                            Номинации появятся здесь. Добавим их, когда
                            определимся со списком.
                          </Empty>
                        </div>
                      ) : (
                        state.nominations.map((nomination, index) => (
                          <article className="panel" key={nomination.id}>
                            <div className="card-top">
                              <span className="eyebrow">
                                НОМИНАЦИЯ {String(index + 1).padStart(2, "0")}
                              </span>
                              <button
                                className="text-button danger"
                                disabled={busy}
                                onClick={() => {
                                  if (
                                    window.confirm(
                                      `Удалить номинацию «${nomination.title}»?`,
                                    )
                                  )
                                    run(
                                      () =>
                                        api(
                                          `/admin/nominations/${nomination.id}`,
                                          {},
                                          "DELETE",
                                        ),
                                      "Номинация удалена.",
                                    );
                                }}
                              >
                                Удалить
                              </button>
                            </div>
                            <h2>{nomination.title}</h2>
                            {nomination.description && (
                              <p>{nomination.description}</p>
                            )}
                            <NominationLeaders results={results} nominationId={nomination.id} />
                          </article>
                        ))
                      )}
                    </section>
                  </div>
                )}
                {tab === "awards" && (
                  <section className="panel ceremony-launch">
                    <span className="eyebrow">МОЗГООСКАР · НАГРАЖДЕНИЕ</span>
                    <h2>У каждого — свой момент.</h2>
                    <div className="ceremony-launch-actions">
                      <button className="secondary" disabled={busy || !state.nominations.length} onClick={() => run(async () => {
                        setCeremony(await api("/admin/rehearsal", {}, "POST"));
                      })}>Тестовое награждение</button>
                      <button className="secondary" disabled={busy || !state.nominations.length} onClick={() => run(async () => {
                        setWinnerPreview(await api("/admin/ceremony"));
                      })}>Проверить победителей</button>
                      <button disabled={busy || !state.nominations.length} onClick={() => run(async () => {
                        setCeremony(await api("/admin/ceremony"));
                      })}>Начать награждение</button>
                    </div>
                    <p className="help">Тестовый показ использует случайные голоса. Официальный — реальные результаты на момент запуска.</p>
                  </section>
                )}
              </>
            ) : (
              <>
                {state.nominations.length === 0 ? (
                  <div className="panel">
                    <Empty title="Готовим что-то особенное">
                      Организаторы скоро добавят номинации. Загляни чуть позже.
                    </Empty>
                  </div>
                ) : (
                  <VoterBoard state={state} busy={busy} onChoose={setPendingVote} />
                )}
                {state.nominations.length > 0 &&
                  state.votes.length === state.nominations.length && (
                    <div className="message success" role="status">
                      Спасибо! Все твои голоса приняты. Теперь ждём результатов
                      премии.
                    </div>
                  )}
              </>
            )}
          </>
        )}
      </main>
      {(!state || root || page === "profile") && <footer>
        <span>Мозгомания</span>
        <span>У каждого есть повод для аплодисментов ✦</span>
      </footer>}
      {creatingUser && <CreateUserDialog request={api} limitReached={participantLimitReached}
        onClose={() => setCreatingUser(false)} onCreated={async () => {
          setCreatingUser(false);
          await run(async () => {}, "Участник добавлен.");
        }} />}
      {winnerPreview && state?.user.role === "root" && <WinnerPreview data={winnerPreview} onClose={() => setWinnerPreview(null)} />}
      {ceremony && state?.user.role === "root" && <Ceremony data={ceremony} onClose={() => setCeremony(null)} />}
      {avatarUser && <ProfilePicker user={avatarUser} busy={busy} onClose={() => setAvatarUser(null)}
        onSave={async avatar => {
          setBusy(true);
          setError("");
          setNotice("");
          try {
            await api(`/admin/users/${avatarUser.id}/avatar`, { avatar }, "PUT");
            await refresh();
            setAvatarUser(null);
            setNotice("Фото профиля обновлено.");
          } finally { setBusy(false); }
        }} />}
      {pendingVote && (
        <VoteConfirmation
          pending={pendingVote}
          busy={busy}
          onCancel={() => setPendingVote(null)}
          onConfirm={() =>
            run(async () => {
              await api("/votes", {
                nominationId: pendingVote.nomination.id,
                ranking: pendingVote.ranking.map(person => person.id),
              });
              setPendingVote(null);
            }, "Твой голос принят. Спасибо!")
          }
        />
      )}
    </>
  );
}

createRoot(document.getElementById("root")).render(<App />);
