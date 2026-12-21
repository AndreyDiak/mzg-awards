import React, { useEffect, useRef, useState } from "react";
import { Avatar, profileUrl, profileCropStyle } from "./Avatar.jsx";

export function ProfilePicker({ user, busy, onClose, onSave }) {
  const dialog = useRef(null);
  const [photos, setPhotos] = useState(null);
  const [error, setError] = useState("");
  const [saveError, setSaveError] = useState("");
  async function save(avatar) {
    setSaveError("");
    try { await onSave(avatar); } catch (error) { setSaveError(error.message); }
  }
  const [attempt, setAttempt] = useState(0);
  useEffect(() => { dialog.current.showModal(); }, []);
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    fetch("/api/admin/profiles", { signal: controller.signal }).then(async response => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Не удалось загрузить фотографии.");
      setPhotos(result);
    }).catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [attempt]);
  return <dialog ref={dialog} className="panel modal profile-picker" aria-labelledby="profile-title"
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <div className="card-top"><div className="profile-picker-person"><Avatar person={user} /><h2 id="profile-title">Фото · {user.name}</h2></div>
      <button type="button" className="secondary" disabled={busy} onClick={onClose} aria-label="Закрыть выбор фотографии">✕</button></div>
    <p>Выбери фотографию для профиля.</p>
    {error ? <div role="alert"><p>{error}</p><button className="secondary" onClick={() => setAttempt(value => value + 1)}>Повторить</button></div>
      : photos === null ? <p role="status">Загружаем фотографии…</p>
      : photos.length === 0 ? <p className="empty-profiles">Пока нет фотографий для выбора.</p>
      : <div className="profile-photo-grid">{photos.map(filename => <button type="button" key={filename} disabled={busy}
        className="profile-photo-option" aria-pressed={user.avatar === filename} onClick={() => save(filename)}>
        <div className="profile-photo-frame"><img src={profileUrl(filename)} style={profileCropStyle(filename)} alt="" loading="lazy" /></div>
        <span>{filename.replace(/\.[^.]+$/, "")}</span>
        {user.avatar === filename && <b aria-label="Текущее фото">✓</b>}
      </button>)}</div>}
    {saveError && <p className="message error" role="alert">{saveError}</p>}
    <div className="profile-picker-actions"><button type="button" className="secondary" disabled={busy} onClick={onClose}>Отмена</button>
      {user.avatar && <button type="button" className="text-button" disabled={busy} onClick={() => save(null)}>Убрать фото</button>}</div>
  </dialog>;
}
