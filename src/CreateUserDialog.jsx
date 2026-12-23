import React, { useEffect, useRef, useState } from "react";
import "./team.css";
import { generatePassword as randomPassword } from "./password.js";

export function CreateUserDialog({ request, onCreated, onClose, limitReached }) {
  const dialog = useRef(null);
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { dialog.current.showModal(); }, []);
  async function submit(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setSaving(true); setError("");
    try {
      await request("/admin/users", data);
      await onCreated();
    } catch (error) { setError(error.message); }
    finally { setSaving(false); }
  }
  function generatePassword() {
    setPassword(randomPassword());
    setPasswordVisible(true);
  }
  return <dialog ref={dialog} className="panel modal create-user-dialog" aria-labelledby="create-user-title"
    onCancel={event => { event.preventDefault(); if (!saving) onClose(); }}>
    <div className="card-top"><h2 id="create-user-title">Новый участник</h2>
      <button type="button" className="secondary" disabled={saving} onClick={onClose} aria-label="Закрыть создание пользователя">✕</button></div>
    <p>Передай логин и пароль участнику лично.</p>
    <form onSubmit={submit}>
      <label className="field"><span>Имя</span><input name="name" maxLength={80} required disabled={saving} autoComplete="off" /></label>
      <label className="field"><span>Логин</span><input name="login" pattern="[a-zA-Z0-9_-]{2,32}" minLength={2} maxLength={32}
        required disabled={saving} autoComplete="off" autoCapitalize="none" spellCheck={false} /></label>
      <div className="field">
        <label htmlFor="create-user-password">Пароль · от 8 символов</label>
        <div className="create-user-password-field">
          <input id="create-user-password" name="password" type={passwordVisible ? "text" : "password"}
            value={password} onChange={event => setPassword(event.target.value)} minLength={8} maxLength={128} required
            disabled={saving} autoComplete="new-password" spellCheck={false} autoCapitalize="none" />
          <button type="button" className="secondary password-visibility" disabled={saving}
            aria-label={passwordVisible ? "Скрыть пароль" : "Показать пароль"}
            title={passwordVisible ? "Скрыть пароль" : "Показать пароль"}
            aria-controls="create-user-password" aria-pressed={passwordVisible}
            onClick={() => setPasswordVisible(visible => !visible)}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
              <circle cx="12" cy="12" r="3" />
              {passwordVisible && <path d="m3 3 18 18" />}
            </svg>
          </button>
        </div>
      </div>
      <button type="button" className="secondary" disabled={saving} onClick={generatePassword}>Сгенерировать пароль</button>
      {error && <p className="message error" role="alert">{error}</p>}
      {limitReached && <p role="status">В команде уже 15 участников.</p>}
      <div className="create-user-actions"><button type="button" className="secondary" disabled={saving} onClick={onClose}>Отмена</button>
        <button disabled={saving || limitReached}>{saving ? "Добавляем…" : "Добавить пользователя"}</button></div>
    </form>
  </dialog>;
}
