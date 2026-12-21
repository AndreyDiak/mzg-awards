import React, { useEffect, useRef, useState } from "react";
import "./team.css";

export function CreateUserDialog({ request, onCreated, onClose, limitReached }) {
  const dialog = useRef(null);
  const [password, setPassword] = useState("");
  const [generated, setGenerated] = useState(false);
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
    setPassword(Array.from(crypto.getRandomValues(new Uint8Array(16)), value => value.toString(16).padStart(2, "0")).join(""));
    setGenerated(true);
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
      <label className="field"><span>Пароль · от 12 символов</span><input name="password" type={generated ? "text" : "password"}
        value={password} onChange={event => setPassword(event.target.value)} minLength={12} maxLength={128} required
        disabled={saving} autoComplete="new-password" spellCheck={false} autoCapitalize="none" /></label>
      <button type="button" className="secondary" disabled={saving} onClick={generatePassword}>Сгенерировать пароль</button>
      {error && <p className="message error" role="alert">{error}</p>}
      {limitReached && <p role="status">В команде уже 15 участников.</p>}
      <div className="create-user-actions"><button type="button" className="secondary" disabled={saving} onClick={onClose}>Отмена</button>
        <button disabled={saving || limitReached}>{saving ? "Добавляем…" : "Добавить пользователя"}</button></div>
    </form>
  </dialog>;
}
