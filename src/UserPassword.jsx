import React, { useEffect, useRef, useState } from "react";
import "./user-passwords.css";

const generate = () => Array.from(crypto.getRandomValues(new Uint8Array(18)), value => value.toString(16).padStart(2, "0")).join("");

function PasswordEditor({ user, saving, error, onClose, onSave }) {
  const dialog = useRef(null);
  const [password, setPassword] = useState(generate);
  useEffect(() => { dialog.current.showModal(); }, []);
  return <dialog ref={dialog} className="panel modal password-editor" aria-labelledby="password-editor-title"
    onCancel={event => { event.preventDefault(); if (!saving) onClose(); }}>
    <h2 id="password-editor-title">Новый пароль · {user.name}</h2>
    <p>Старый пароль перестанет работать. Голоса пользователя сохранятся.</p>
    <form onSubmit={event => { event.preventDefault(); onSave(password); }}>
      <label className="field"><span>Пароль · от 12 символов</span>
        <input type="text" minLength={12} maxLength={128} required value={password} onChange={event => setPassword(event.target.value)}
          autoComplete="new-password" spellCheck={false} autoCapitalize="none" disabled={saving} /></label>
      <button type="button" className="secondary" disabled={saving} onClick={() => setPassword(generate())}>Сгенерировать другой</button>
      {error && <p className="message error" role="alert">{error}</p>}
      <div className="password-editor-actions"><button type="button" className="secondary" disabled={saving} onClick={onClose}>Отмена</button>
        <button disabled={saving}>{saving ? "Сохраняем…" : "Сохранить пароль"}</button></div>
    </form>
  </dialog>;
}

export function UserPassword({ user, disabled, request, onChanged }) {
  const [password, setPassword] = useState(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [saveError, setSaveError] = useState("");
  const copyTimer = useRef(null);
  useEffect(() => () => clearTimeout(copyTimer.current), []);
  // Clear a revealed value automatically, and whenever the tab becomes hidden.
  useEffect(() => {
    if (!password) return;
    const timer = setTimeout(() => setPassword(null), 30000);
    const hide = () => { if (document.hidden) setPassword(null); };
    document.addEventListener("visibilitychange", hide);
    return () => { clearTimeout(timer); document.removeEventListener("visibilitychange", hide); };
  }, [password]);
  async function reveal(copy = false) {
    setBusy(true); setError("");
    try {
      const value = (await request(`/admin/users/${user.id}/password`)).password;
      if (copy) {
        if (!navigator.clipboard) throw new Error("Покажи пароль и скопируй его вручную.");
        try { await navigator.clipboard.writeText(value); }
        catch { throw new Error("Не удалось скопировать. Покажи пароль и скопируй вручную."); }
        setCopied(true); clearTimeout(copyTimer.current);
        copyTimer.current = setTimeout(() => setCopied(false), 2500);
      } else setPassword(value);
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }
  async function save(value) {
    setBusy(true); setSaveError("");
    try {
      await request(`/admin/users/${user.id}/password`, { password: value }, "PUT");
      setPassword(value); setError(""); setCopied(false);
      await onChanged();
      setEditing(false);
    } catch (error) { setSaveError(error.message); }
    finally { setBusy(false); }
  }
  return <div className="user-password">
    <div className="user-password-value">
      <span className="user-password-label">Пароль:</span>
      {password ? <input className="revealed-password" aria-label={`Пароль пользователя ${user.name}`} readOnly value={password}
        onFocus={event => event.currentTarget.select()} />
        : <span className="password-placeholder">{user.password_available ? "••••••••••••" : "Пока недоступен"}</span>}
    </div>
    <div className="user-password-actions">
      {user.password_available && <>
        <button type="button" className="text-button" disabled={disabled || busy} aria-label={`${password ? "Скрыть" : "Показать"} пароль: ${user.name}`}
          onClick={() => password ? setPassword(null) : reveal()}>{password ? "Скрыть" : "Показать"}</button>
        <button type="button" className="text-button" disabled={disabled || busy} aria-label={`Скопировать пароль: ${user.name}`}
          onClick={() => reveal(true)}>{copied ? "✓ Скопировано" : "Скопировать"}</button>
      </>}
      <button type="button" className="text-button" disabled={disabled || busy} aria-label={`Новый пароль: ${user.name}`}
        onClick={() => { setSaveError(""); setEditing(true); }}>Новый пароль</button>
    </div>
    {error && <span className="password-error" role="alert">{error}</span>}
    <span className="sr-only" role="status">{copied ? "Пароль скопирован" : ""}</span>
    {editing && <PasswordEditor user={user} saving={busy} error={saveError} onClose={() => setEditing(false)} onSave={save} />}
  </div>;
}
