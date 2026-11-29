"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FileText, Pause, Play, Volume2, X } from "lucide-react";
import { getVipRoomAttachment } from "../server/vip-actions";
import { useLocale } from "./LocaleProvider";

function audioTime(seconds: number) {
  if (!Number.isFinite(seconds)) return "0:00";
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

function CustomerAudioMessage({ src, onReady }: { src: string; onReady?: () => void }) {
  const { t } = useLocale();
  const audioRef = useRef<HTMLAudioElement>(null);
  const onReadyRef = useRef(onReady);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(true);
  const [playbackReady, setPlaybackReady] = useState(false);
  const [waveformReady, setWaveformReady] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [audioError, setAudioError] = useState(false);
  const [waveform, setWaveform] = useState<number[]>(() => Array(42).fill(8));
  const pointerSeekingRef = useRef(false);

  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

  useEffect(() => {
    if (playbackReady && waveformReady) onReadyRef.current?.();
  }, [playbackReady, waveformReady]);

  useEffect(() => {
    let active = true;
    let context: AudioContext | null = null;
    let contextClosed = false;
    const closeContext = () => {
      if (context && !contextClosed) {
        contextClosed = true;
        void context.close().catch(() => {});
      }
    };

    async function readWaveform() {
      try {
        const response = await fetch(src);
        if (!response.ok) throw new Error("Audio could not be decoded.");
        const data = await response.arrayBuffer();
        if (!active) return;
        context = new AudioContext();
        const decoded = await context.decodeAudioData(data);
        const bars = 42;
        const peaks = Array.from({ length: bars }, (_, index) => {
          const start = Math.floor(index * decoded.length / bars);
          const end = Math.max(start + 1, Math.floor((index + 1) * decoded.length / bars));
          const sampleCount = Math.min(64, end - start);
          let peak = 0;
          for (let channel = 0; channel < decoded.numberOfChannels; channel++) {
            const samples = decoded.getChannelData(channel);
            for (let sample = 0; sample < sampleCount; sample++) {
              const sampleIndex = Math.min(end - 1, start + Math.floor(sample * (end - start) / sampleCount));
              peak = Math.max(peak, Math.abs(samples[sampleIndex]));
            }
          }
          return peak;
        });
        const maximum = Math.max(...peaks, 0.001);
        if (active) setWaveform(peaks.map((peak) => 8 + (peak / maximum) * 92));
      } catch {
        if (active) setWaveform(Array(42).fill(8));
      } finally {
        if (active) setWaveformReady(true);
        closeContext();
      }
    }

    void readWaveform().catch(() => {});
    return () => {
      active = false;
      closeContext();
    };
  }, [src]);

  const progress = duration > 0 ? Math.min(currentTime / duration, 1) : 0;

  function seekWaveform(event: React.PointerEvent<HTMLDivElement>) {
    const audio = audioRef.current;
    if (!audio || !duration) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    audio.currentTime = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)) * duration;
    setCurrentTime(audio.currentTime);
  }

  function startWaveformSeek(event: React.PointerEvent<HTMLDivElement>) {
    pointerSeekingRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    seekWaveform(event);
  }

  function moveWaveformSeek(event: React.PointerEvent<HTMLDivElement>) {
    if (pointerSeekingRef.current) seekWaveform(event);
  }

  function endWaveformSeek(event: React.PointerEvent<HTMLDivElement>) {
    pointerSeekingRef.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }

  function handleWaveformKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (!duration) return;
    const audio = audioRef.current;
    if (!audio) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      audio.currentTime = Math.max(0, Math.min(duration, audio.currentTime + (event.key === "ArrowRight" ? 5 : -5)));
      setCurrentTime(audio.currentTime);
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      audio.currentTime = event.key === "End" ? duration : 0;
      setCurrentTime(audio.currentTime);
    }
  }

  async function togglePlayback() {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      setLoading(true);
      try {
        if (duration && audio.currentTime >= duration) audio.currentTime = 0;
        await audio.play();
        setPlaying(true);
        setLoading(false);
      } catch {
        setAudioError(true);
        setLoading(false);
      }
    } else {
      audio.pause();
      setPlaying(false);
    }
  }

  return (
    <div className="client-room-audio-player">
      <audio ref={audioRef} src={src} preload={onReady ? "auto" : "metadata"} onLoadedMetadata={(event) => { setDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0); setLoading(false); }} onDurationChange={(event) => setDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0)} onCanPlay={() => { setLoading(false); setPlaybackReady(true); }} onWaiting={() => setLoading(true)} onPlaying={() => { setPlaying(true); setLoading(false); }} onPause={() => setPlaying(false)} onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)} onEnded={(event) => { setPlaying(false); setCurrentTime(event.currentTarget.duration); }} onError={() => { setAudioError(true); setLoading(false); setPlaybackReady(true); }} />
      <button type="button" className="client-room-audio-play" onClick={() => void togglePlayback()} aria-label={t(playing ? "Pause voice update" : "Play voice update")} disabled={audioError}>{playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}</button>
      <div className="client-room-audio-content">
        {audioError ? <span className="client-room-audio-error">{t("Audio could not be played. Download the file to try another player.")}</span> : loading ? <span className="client-room-audio-loading">{t("Loading audio…")}</span> : <div className="client-room-audio-controls"><span>{audioTime(currentTime)}</span><div className="client-room-audio-waveform" role="slider" tabIndex={0} aria-label={t("Voice update progress")} aria-valuemin={0} aria-valuemax={Math.round(duration)} aria-valuenow={Math.round(currentTime)} aria-valuetext={`${audioTime(currentTime)} / ${audioTime(duration)}`} onPointerDown={startWaveformSeek} onPointerMove={moveWaveformSeek} onPointerUp={endWaveformSeek} onPointerCancel={endWaveformSeek} onKeyDown={handleWaveformKeyDown}>{waveform.map((height, index) => <i key={index} className={index / waveform.length <= progress ? "is-played" : ""} style={{ height: `${height}%` }} />)}</div><span>{audioTime(duration)}</span><Volume2 size={15} /><input className="client-room-audio-volume" aria-label={t("Voice update volume")} type="range" min="0" max="1" step="0.05" defaultValue="1" onChange={(event) => { if (audioRef.current) audioRef.current.volume = Number(event.target.value); }} /></div>}
      </div>
    </div>
  );
}

export default function VipAttachmentDownload({ id, filename, mimeType, onReady }: { id: string; filename: string; mimeType: string; onReady?: () => void }) {
  const { t } = useLocale();
  const onReadyRef = useRef(onReady);
  const [url, setUrl] = useState("");
  const [pending, setPending] = useState(true);
  const [error, setError] = useState("");
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const imageButtonRef = useRef<HTMLButtonElement>(null);
  const lightboxCloseRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

  useEffect(() => setPortalReady(true), []);

  useEffect(() => {
    let active = true;
    void getVipRoomAttachment(id).then((attachment) => {
      if (!active) return;
      const raw = atob(attachment.bytes);
      const bytes = Uint8Array.from(raw, (character) => character.charCodeAt(0));
      setUrl(URL.createObjectURL(new Blob([bytes], { type: attachment.mimeType })));
    }).catch((reason) => {
      if (active) {
        setError(reason instanceof Error ? reason.message : "Media could not be loaded.");
        onReadyRef.current?.();
      }
    }).finally(() => {
      if (!active) return;
      setPending(false);
      if (!mimeType.startsWith("image/") && !mimeType.startsWith("audio/")) onReadyRef.current?.();
    });
    return () => { active = false; };
  }, [id]);

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setLightboxOpen(false); };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    lightboxCloseRef.current?.focus();
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
      imageButtonRef.current?.focus();
    };
  }, [lightboxOpen]);

  if (pending) return <span className="client-media-loading">{t("Loading media…")}</span>;
  if (error) return <span className="client-media-error">{error}</span>;
  if (mimeType.startsWith("image/")) {
    if (imageError) return <span className="client-media-error">{t("Image could not be displayed.")}</span>;
    const lightbox = lightboxOpen && <div className="client-room-lightbox" role="dialog" aria-modal="true" aria-label={filename} onClick={(event) => { if (event.target === event.currentTarget) setLightboxOpen(false); }}><button ref={lightboxCloseRef} type="button" aria-label={t("Close image viewer")} onClick={() => setLightboxOpen(false)}><X size={20} /></button><img src={url} alt={filename} /></div>;
    return <><button ref={imageButtonRef} className="client-room-image" type="button" onClick={() => setLightboxOpen(true)} aria-label={t("View image full size")}><img src={url} alt={filename} loading={onReady ? "eager" : "lazy"} onLoad={() => onReadyRef.current?.()} onError={() => { setImageError(true); onReadyRef.current?.(); }} /></button>{portalReady && lightbox ? createPortal(lightbox, document.body) : null}</>;
  }
  if (mimeType.startsWith("audio/")) return <CustomerAudioMessage src={url} onReady={() => onReadyRef.current?.()} />;
  return <a className="inline-flex min-h-10 items-center gap-2 border border-[#172019]/10 px-3 text-xs font-semibold transition hover:bg-[#f4f5f1]" href={url} download={filename}><FileText size={14} />{filename}</a>;
}