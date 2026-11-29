"use client";

import Link from "next/link";
import EmojiPicker, { EmojiStyle } from "emoji-picker-react";
import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft, ArrowUpRight, CalendarDays, Check, ChevronLeft, ChevronRight, CircleCheck, Clock3, Copy, Crown, Ellipsis, FileAudio, ImagePlus, Info, LayoutGrid, List, LockKeyhole,
  MessageSquareText, Mic, Pause, Pencil, Pin, PinOff,
  Play, Plus, Search, Send, Settings, ShieldCheck, Smile, Trash2, UserMinus, Users, X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import type { getPlatformRoomData } from "../server/platform-queries";
import {
  assignPlatformRoomCustomers,
  deletePlatformRoomPost,
  editPlatformRoomPost,
  getPlatformRoomEligibleCustomers,
  getPlatformRoomMembers,
  getPlatformRoomAttachment,
  publishPlatformRoomPost,
  removePlatformRoomCustomer,
  removePlatformRoomCustomers,
  togglePlatformRoomPostPin,
  type PlatformRoomMemberFilters,
  type PlatformRoomActionState,
} from "../server/platform-room-actions";

const initialState: PlatformRoomActionState = { success: false, message: "" };
type Room = Awaited<ReturnType<typeof getPlatformRoomData>>;
type RoomPost = Room["posts"][number];
type MemberPage = Awaited<ReturnType<typeof getPlatformRoomMembers>>;
type EligiblePage = Awaited<ReturnType<typeof getPlatformRoomEligibleCustomers>>;
type RoomMember = MemberPage["items"][number];
type EligibleCustomer = EligiblePage["items"][number];
type MemberPageSize = 10 | 20 | 50 | 100;

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(value));
}

function timeLabel(value: string) {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(new Date(value));
}

function audioTime(seconds: number) {
  if (!Number.isFinite(seconds)) return "0:00";
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

function membershipLabel(value: string) {
  return value === "OUR_BROKER" ? "Our broker" : value === "OWN_BROKER" ? "Own broker" : value.replaceAll("_", " ").toLowerCase();
}

function accessLabel(value: string) {
  return value.toLowerCase().replaceAll("_", " ");
}

let activeRoomAudio: HTMLAudioElement | null = null;

function RoomAudioPlayer({ src, filename }: { src: string; filename: string }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [waveform, setWaveform] = useState<number[]>(() => Array(38).fill(8));

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const updateTime = () => setCurrentTime(audio.currentTime);
    const updateDuration = () => setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    const updatePlaying = () => {
      const isPlaying = !audio.paused && !audio.ended;
      setPlaying(isPlaying);
      if (!isPlaying && activeRoomAudio === audio) activeRoomAudio = null;
    };
    const syncPlayback = () => {
      updateTime();
      updatePlaying();
    };
    const handlePlayRequest = () => setLoading(true);
    const handlePlaybackStarted = () => {
      setLoading(false);
      syncPlayback();
    };
    const handleBuffering = () => {
      if (!audio.paused) {
        setLoading(true);
        setPlaying(false);
      }
    };
    const handlePause = () => {
      setLoading(false);
      updatePlaying();
    };
    const stopPlayback = () => {
      if (activeRoomAudio === audio) activeRoomAudio = null;
      setLoading(false);
      setPlaying(false);
      setCurrentTime(Number.isFinite(audio.duration) ? audio.duration : audio.currentTime);
    };
    const handleMediaError = () => {
      setLoading(false);
      setPlaying(false);
      if (activeRoomAudio === audio) activeRoomAudio = null;
    };
    audio.addEventListener("timeupdate", updateTime);
    audio.addEventListener("seeking", updateTime);
    audio.addEventListener("seeked", updateTime);
    audio.addEventListener("loadedmetadata", updateDuration);
    audio.addEventListener("durationchange", updateDuration);
    audio.addEventListener("play", handlePlayRequest);
    audio.addEventListener("playing", handlePlaybackStarted);
    audio.addEventListener("waiting", handleBuffering);
    audio.addEventListener("stalled", handleBuffering);
    audio.addEventListener("pause", handlePause);
    audio.addEventListener("ended", stopPlayback);
    audio.addEventListener("error", handleMediaError);
    return () => {
      audio.removeEventListener("timeupdate", updateTime);
      audio.removeEventListener("seeking", updateTime);
      audio.removeEventListener("seeked", updateTime);
      audio.removeEventListener("loadedmetadata", updateDuration);
      audio.removeEventListener("durationchange", updateDuration);
      audio.removeEventListener("play", handlePlayRequest);
      audio.removeEventListener("playing", handlePlaybackStarted);
      audio.removeEventListener("waiting", handleBuffering);
      audio.removeEventListener("stalled", handleBuffering);
      audio.removeEventListener("pause", handlePause);
      audio.removeEventListener("ended", stopPlayback);
      audio.removeEventListener("error", handleMediaError);
      if (activeRoomAudio === audio) {
        activeRoomAudio = null;
        audio.pause();
      }
    };
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (activeRoomAudio === audio) {
      activeRoomAudio = null;
      audio?.pause();
    }
    setPlaying(false);
    setLoading(false);
    setCurrentTime(0);
    setDuration(0);
  }, [src]);

  useEffect(() => {
    if (!playing) return;
    const interval = window.setInterval(() => {
      const audio = audioRef.current;
      if (audio && !audio.paused) setCurrentTime(audio.currentTime);
    }, 50);
    return () => window.clearInterval(interval);
  }, [playing]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    let audioContext: AudioContext | null = null;
    setWaveform(Array(38).fill(8));

    async function readWaveform() {
      try {
        const response = await fetch(src, { signal: controller.signal });
        if (!response.ok) throw new Error("Audio could not be decoded.");
        const data = await response.arrayBuffer();
        if (!active) return;
        audioContext = new AudioContext();
        const decoded = await audioContext.decodeAudioData(data);
        const bars = 38;
        const peaks = Array.from({ length: bars }, (_, index) => {
          const start = Math.floor(index * decoded.length / bars);
          const end = Math.max(start + 1, Math.floor((index + 1) * decoded.length / bars));
          const sampleCount = Math.min(48, end - start);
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
        if (active) setWaveform(Array(38).fill(8));
      }
    }

    void readWaveform();
    return () => {
      active = false;
      controller.abort();
      if (audioContext) void audioContext.close();
    };
  }, [src]);

  async function togglePlayback() {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      if (activeRoomAudio && activeRoomAudio !== audio) activeRoomAudio.pause();
      activeRoomAudio = audio;
      setLoading(true);
      try {
        await audio.play();
      } catch {
        if (activeRoomAudio === audio) activeRoomAudio = null;
        setLoading(false);
        setPlaying(false);
      }
    } else {
      audio.pause();
      setLoading(false);
      setPlaying(false);
    }
  }

  const progress = duration ? Math.min((currentTime / duration) * 100, 100) : 0;

  return (
    <div className="room-audio-player">
      <audio ref={audioRef} src={src} preload="metadata" />
      <button className={`room-audio-play ${loading ? "is-loading" : ""}`} type="button" onClick={() => void togglePlayback()} aria-label={loading ? "Loading audio" : playing ? "Pause audio" : "Play audio"} aria-busy={loading}>
        {loading ? <span className="room-audio-spinner" aria-hidden="true" /> : playing ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
      </button>
      <div className="room-audio-main">
        <div className="room-audio-waveform" aria-hidden="true">{waveform.map((height, index) => <i className={progress >= ((index + 1) / waveform.length) * 100 ? "is-played" : undefined} key={index} style={{ height: `${height}%` }} />)}</div>
        <input className="room-audio-scrubber" type="range" min="0" max={duration || 0} step="0.01" value={Math.min(currentTime, duration || 0)} style={{ background: `linear-gradient(90deg, #00d68f ${progress}%, rgba(161, 197, 173, .16) ${progress}%)` }} aria-label="Audio playback position" onChange={(event) => { const time = Number(event.target.value); if (audioRef.current) audioRef.current.currentTime = time; setCurrentTime(time); }} />
        <div className="room-audio-times"><span>{audioTime(currentTime)}</span><span>{audioTime(duration)}</span></div>
      </div>
    </div>
  );
}

function RoomAttachment({ attachment }: { attachment: { id: string; filename: string; mimeType: string } }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void getPlatformRoomAttachment(attachment.id).then((media) => {
      if (!active) return;
      const raw = atob(media.bytes);
      const bytes = Uint8Array.from(raw, (character) => character.charCodeAt(0));
      setUrl(URL.createObjectURL(new Blob([bytes], { type: media.mimeType })));
    }).catch((reason) => {
      if (active) setError(reason instanceof Error ? reason.message : "Media could not be loaded.");
    }).finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [attachment.id]);

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  useEffect(() => {
    if (!lightboxOpen) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setLightboxOpen(false);
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [lightboxOpen]);

  if (loading) return <div className="room-media-loading">Loading media…</div>;
  if (error) return <div className="room-media-error">{error}</div>;
  if (attachment.mimeType.startsWith("image/")) {
    return <>
      <button className="room-image-preview" type="button" onClick={() => setLightboxOpen(true)} aria-label={`Preview ${attachment.filename}`}><img src={url} alt={attachment.filename} /><span><ArrowUpRight size={14} />Expand image</span></button>
      {lightboxOpen && <div className="room-lightbox" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setLightboxOpen(false); }}><div role="dialog" aria-modal="true" aria-label={`Image preview: ${attachment.filename}`}><button type="button" onClick={() => setLightboxOpen(false)} aria-label="Close image preview"><X size={18} /></button><img src={url} alt={attachment.filename} /><span>{attachment.filename}</span></div></div>}
    </>;
  }
  if (attachment.mimeType.startsWith("audio/")) {
    return <RoomAudioPlayer src={url} filename={attachment.filename} />;
  }
  return <a className="room-file-link" href={url} download={attachment.filename}>{attachment.filename}</a>;
}

function LocalImagePreview({ file, onRemove }: { file: File; onRemove: () => void }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);
  return <div className="room-image-chip">{url && <img src={url} alt={file.name} />}<button type="button" onClick={onRemove} aria-label={`Remove ${file.name}`}><X size={13} /></button></div>;
}

function LocalAudioPreview({ file, onRemove }: { file: File; onRemove: () => void }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);
  return <div className="room-composer-audio-preview">{url && <RoomAudioPlayer src={url} filename={file.name} />}<button type="button" onClick={onRemove} aria-label={`Remove ${file.name}`}><X size={15} /></button></div>;
}

export function PrivateRoomWorkspace({ room }: { room: Room }) {
  const router = useRouter();
  const [tab, setTab] = useState<"conversations" | "members" | "settings">("conversations");
  const [assignOpen, setAssignOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<RoomPost | null>(null);
  const [deletingPost, setDeletingPost] = useState<RoomPost | null>(null);
  const [removingMember, setRemovingMember] = useState<RoomMember | null>(null);
  const [memberDetails, setMemberDetails] = useState<{ member: RoomMember; section: "membership" | "assignment" } | null>(null);
  const [memberPageData, setMemberPageData] = useState<MemberPage | null>(null);
  const [memberPageLoading, setMemberPageLoading] = useState(false);
  const [memberPageError, setMemberPageError] = useState("");
  const [memberQuery, setMemberQuery] = useState("");
  const [memberStatus, setMemberStatus] = useState<PlatformRoomMemberFilters["status"]>("all");
  const [memberType, setMemberType] = useState<PlatformRoomMemberFilters["membership"]>("all");
  const [memberSort, setMemberSort] = useState<PlatformRoomMemberFilters["sort"]>("recent");
  const [memberPage, setMemberPage] = useState(1);
  const [memberPageSize, setMemberPageSize] = useState<MemberPageSize>(10);
  const [memberView, setMemberView] = useState<"table" | "grid">("table");
  const [selectedAssignmentIds, setSelectedAssignmentIds] = useState<string[]>([]);
  const [removeSelectedOpen, setRemoveSelectedOpen] = useState(false);
  const [memberReload, setMemberReload] = useState(0);
  const [memberActionPending, setMemberActionPending] = useState(false);
  const [memberActionMessage, setMemberActionMessage] = useState("");
  const [activeMemberMenu, setActiveMemberMenu] = useState<{ member: RoomMember; top: number; left: number } | null>(null);
  const [copiedClientId, setCopiedClientId] = useState("");
  const [eligiblePageData, setEligiblePageData] = useState<EligiblePage | null>(null);
  const [eligibleLoading, setEligibleLoading] = useState(false);
  const [eligibleError, setEligibleError] = useState("");
  const [eligibleSearch, setEligibleSearch] = useState("");
  const [eligibleType, setEligibleType] = useState<"all" | string>("all");
  const [eligiblePage, setEligiblePage] = useState(1);
  const [eligiblePageSize, setEligiblePageSize] = useState<MemberPageSize>(10);
  const [selectedMembershipIds, setSelectedMembershipIds] = useState<string[]>([]);
  const [selectedEligibleCustomers, setSelectedEligibleCustomers] = useState<Record<string, EligibleCustomer>>({});
  const memberRequestRef = useRef(0);
  const eligibleRequestRef = useRef(0);
  const memberMenuRef = useRef<HTMLDivElement | null>(null);
  const memberMenuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [postActionMessage, setPostActionMessage] = useState("");
  const [postActionPending, setPostActionPending] = useState(false);
  const [openPostMenuId, setOpenPostMenuId] = useState<string | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [memberSearch, setMemberSearch] = useState("");
  const [text, setText] = useState("");
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [voiceFile, setVoiceFile] = useState<File | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordError, setRecordError] = useState("");
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const feedRef = useRef<HTMLDivElement | null>(null);
  const messageInputRef = useRef<HTMLTextAreaElement | null>(null);
  const conversationPanelRef = useRef<HTMLElement | null>(null);
  const composerRef = useRef<HTMLFormElement | null>(null);
  const [publishState, publishAction, publishing] = useActionState(publishPlatformRoomPost, initialState);
  const [assignState, assignAction, assigning] = useActionState(assignPlatformRoomCustomers, initialState);

  useEffect(() => {
    if (publishState.success) {
      setText("");
      setImageFiles([]);
      setVoiceFile(null);
      composerRef.current?.reset();
    }
  }, [publishState]);

  useEffect(() => {
    if (assignState.success) {
      setAssignOpen(false);
      setSelectedMembershipIds([]);
      setSelectedEligibleCustomers({});
      setEligibleSearch("");
      setEligiblePage(1);
      setMemberReload((value) => value + 1);
      router.refresh();
    }
  }, [assignState, router]);

  useEffect(() => {
    if (tab !== "members") return;
    const requestId = ++memberRequestRef.current;
    const timer = window.setTimeout(() => {
      setMemberPageLoading(true);
      setMemberPageError("");
      void getPlatformRoomMembers({
        roomId: room.id,
        page: memberPage,
        pageSize: memberPageSize,
        search: memberQuery,
        status: memberStatus,
        membership: memberType,
        sort: memberSort,
      }).then((result) => {
        if (requestId !== memberRequestRef.current) return;
        if (memberPage > result.totalPages) {
          setMemberPage(result.totalPages);
          return;
        }
        setMemberPageData(result);
      }).catch((error: unknown) => {
        if (requestId === memberRequestRef.current) setMemberPageError(error instanceof Error ? error.message : "Members could not be loaded.");
      }).finally(() => {
        if (requestId === memberRequestRef.current) setMemberPageLoading(false);
      });
    }, memberQuery ? 250 : 0);
    return () => { window.clearTimeout(timer); memberRequestRef.current += 1; };
  }, [tab, room.id, memberPage, memberPageSize, memberQuery, memberStatus, memberType, memberSort, memberReload]);

  useEffect(() => {
    if (!assignOpen) return;
    const requestId = ++eligibleRequestRef.current;
    const timer = window.setTimeout(() => {
      setEligibleLoading(true);
      setEligibleError("");
      void getPlatformRoomEligibleCustomers({
        roomId: room.id,
        page: eligiblePage,
        pageSize: eligiblePageSize,
        search: eligibleSearch,
        membership: eligibleType as "all" | "OUR_BROKER" | "OWN_BROKER",
      }).then((result) => {
        if (requestId !== eligibleRequestRef.current) return;
        if (eligiblePage > result.totalPages) {
          setEligiblePage(result.totalPages);
          return;
        }
        setEligiblePageData(result);
      }).catch((error: unknown) => {
        if (requestId === eligibleRequestRef.current) setEligibleError(error instanceof Error ? error.message : "Eligible customers could not be loaded.");
      }).finally(() => {
        if (requestId === eligibleRequestRef.current) setEligibleLoading(false);
      });
    }, eligibleSearch ? 250 : 0);
    return () => { window.clearTimeout(timer); eligibleRequestRef.current += 1; };
  }, [assignOpen, room.id, eligiblePage, eligiblePageSize, eligibleSearch, eligibleType]);

  useEffect(() => {
    const mobile = window.matchMedia("(max-width: 620px)");
    const preferCards = () => { if (mobile.matches) setMemberView("grid"); };
    preferCards();
    mobile.addEventListener("change", preferCards);
    return () => mobile.removeEventListener("change", preferCards);
  }, []);

  useEffect(() => {
    if (!activeMemberMenu) return;
    function dismissMenu(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Node) || memberMenuRef.current?.contains(target) || memberMenuTriggerRef.current?.contains(target)) return;
      setActiveMemberMenu(null);
    }
    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setActiveMemberMenu(null);
    }
    function dismissOnViewportChange() {
      setActiveMemberMenu(null);
    }
    document.addEventListener("pointerdown", dismissMenu);
    window.addEventListener("keydown", dismissOnEscape);
    window.addEventListener("scroll", dismissOnViewportChange, true);
    window.addEventListener("resize", dismissOnViewportChange);
    return () => {
      document.removeEventListener("pointerdown", dismissMenu);
      window.removeEventListener("keydown", dismissOnEscape);
      window.removeEventListener("scroll", dismissOnViewportChange, true);
      window.removeEventListener("resize", dismissOnViewportChange);
    };
  }, [activeMemberMenu]);

  useEffect(() => {
    const panel = conversationPanelRef.current;
    const composer = composerRef.current;
    const feed = feedRef.current;
    if (!panel || !composer || !feed) return;

    function updateComposerPosition() {
      const bounds = panel.getBoundingClientRect();
      feed.style.paddingBottom = `${composer.getBoundingClientRect().height + 12}px`;
      composer.style.left = `${bounds.left}px`;
      composer.style.width = `${bounds.width}px`;
      composer.style.visibility = bounds.bottom > 0 && bounds.top < window.innerHeight ? "visible" : "hidden";
    }

    updateComposerPosition();
    const resizeObserver = new ResizeObserver(updateComposerPosition);
    resizeObserver.observe(panel);
    resizeObserver.observe(composer);
    window.addEventListener("scroll", updateComposerPosition, true);
    window.addEventListener("resize", updateComposerPosition);
    return () => {
      resizeObserver.disconnect();
      window.removeEventListener("scroll", updateComposerPosition, true);
      window.removeEventListener("resize", updateComposerPosition);
    };
  }, [tab]);

  const pinned = room.posts.filter((post) => post.isPinned);
  const regular = room.posts.filter((post) => !post.isPinned).reverse();

  useEffect(() => {
    const feed = feedRef.current;
    if (feed) feed.scrollTop = feed.scrollHeight;
  }, [regular.length]);

  const activeMemberCount = room.activeMembersCount;
  const performanceTotals = room.transactions.reduce((totals, transaction) => {
    totals[transaction.currency] = (totals[transaction.currency] || 0) + transaction.amount;
    return totals;
  }, {} as Record<string, number>);

  const filteredMembers = useMemo(() => room.members.filter((member) => {
    const search = memberSearch.toLowerCase();
    const matchesSearch = !search || member.name.toLowerCase().includes(search) || member.email?.toLowerCase().includes(search) || member.clientId.toLowerCase().includes(search);
    return matchesSearch;
  }), [room.members, memberSearch]);

  function stopRecording(finalize: boolean) {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    if (finalize && recorderRef.current?.state === "recording") recorderRef.current.stop();
    else if (recorderRef.current && recorderRef.current.state !== "inactive") recorderRef.current.stop();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setRecording(false);
  }

  async function startRecording() {
    setRecordError("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setRecordError("Voice recording is not supported by this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => { if (event.data.size) chunksRef.current.push(event.data); };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        if (blob.size) setVoiceFile(new File([blob], `voice-${Date.now()}.webm`, { type: blob.type }));
        stream.getTracks().forEach((track) => track.stop());
      };
      recorder.start(500);
      setRecordSeconds(0);
      setRecording(true);
      timerRef.current = setInterval(() => setRecordSeconds((seconds) => seconds + 1), 1000);
    } catch (reason) {
      setRecordError(reason instanceof Error ? reason.message : "Microphone access was denied.");
    }
  }

  function submitPost(formData: FormData) {
    formData.delete("attachments");
    if (voiceFile) formData.append("attachments", voiceFile);
    imageFiles.forEach((file) => formData.append("attachments", file));
    publishAction(formData);
  }

  function insertEmoji(emoji: string) {
    const input = messageInputRef.current;
    const start = input?.selectionStart ?? text.length;
    const end = input?.selectionEnd ?? text.length;
    setText((current) => `${current.slice(0, start)}${emoji}${current.slice(end)}`);
    setEmojiOpen(false);
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  }

  async function saveEditedPost(formData: FormData) {
    setPostActionPending(true);
    const result = await editPlatformRoomPost(initialState, formData);
    setPostActionPending(false);
    setPostActionMessage(result.message);
    if (result.success) {
      setEditingPost(null);
      router.refresh();
    }
  }

  async function deletePost() {
    if (!deletingPost) return;
    const formData = new FormData();
    formData.set("postId", deletingPost.id);
    setPostActionPending(true);
    const result = await deletePlatformRoomPost(initialState, formData);
    setPostActionPending(false);
    setPostActionMessage(result.message);
    if (result.success) {
      setDeletingPost(null);
      router.refresh();
    }
  }

  async function removeMember() {
    if (!removingMember) return;
    const formData = new FormData();
    formData.set("roomId", room.id);
    formData.set("assignmentId", removingMember.assignmentId);
    setMemberActionPending(true);
    const result = await removePlatformRoomCustomer(initialState, formData);
    setMemberActionPending(false);
    setPostActionMessage(result.message);
    if (result.success) {
      setRemovingMember(null);
      setSelectedAssignmentIds((ids) => ids.filter((id) => id !== removingMember.assignmentId));
      setMemberReload((value) => value + 1);
      router.refresh();
    }
  }

  async function removeSelectedMembers() {
    if (!selectedAssignmentIds.length) return;
    const formData = new FormData();
    formData.set("roomId", room.id);
    selectedAssignmentIds.forEach((id) => formData.append("assignmentIds", id));
    setMemberActionPending(true);
    setMemberActionMessage("");
    const result = await removePlatformRoomCustomers(initialState, formData);
    setMemberActionPending(false);
    setMemberActionMessage(result.message);
    if (result.success) {
      setSelectedAssignmentIds([]);
      setRemoveSelectedOpen(false);
      setMemberReload((value) => value + 1);
      router.refresh();
    }
  }

  async function copyClientId(clientId: string) {
    try {
      await navigator.clipboard.writeText(clientId);
      setCopiedClientId(clientId);
      window.setTimeout(() => setCopiedClientId(""), 1600);
    } catch {
      setMemberActionMessage("Client ID could not be copied by this browser.");
    }
  }

  function togglePageSelection(checked: boolean) {
    const pageIds = memberPageData?.items.map(({ assignmentId }) => assignmentId) ?? [];
    setSelectedAssignmentIds((current) => checked
      ? [...new Set([...current, ...pageIds])].slice(0, 100)
      : current.filter((id) => !pageIds.includes(id)));
  }

  function toggleMemberMenu(member: RoomMember, trigger: HTMLButtonElement) {
    if (activeMemberMenu?.member.assignmentId === member.assignmentId) {
      setActiveMemberMenu(null);
      return;
    }
    const bounds = trigger.getBoundingClientRect();
    const menuWidth = 208;
    const menuHeight = 160;
    const top = bounds.bottom + menuHeight > window.innerHeight - 8
      ? Math.max(8, bounds.top - menuHeight - 6)
      : bounds.bottom + 6;
    const left = Math.min(window.innerWidth - menuWidth - 8, Math.max(8, bounds.right - menuWidth));
    memberMenuTriggerRef.current = trigger;
    setActiveMemberMenu({ member, top, left });
  }

  function closeMemberMenu() {
    setActiveMemberMenu(null);
    memberMenuTriggerRef.current = null;
  }

  function toggleMemberSelection(assignmentId: string, checked: boolean) {
    setSelectedAssignmentIds((ids) => checked
      ? ids.length < 100 ? [...new Set([...ids, assignmentId])] : ids
      : ids.filter((id) => id !== assignmentId));
  }

  const pageCount = memberPageData?.totalPages ?? 1;
  const pageNumbers: Array<number | "ellipsis-start" | "ellipsis-end"> = [];
  const pageSet = new Set([1, pageCount, memberPage - 1, memberPage, memberPage + 1].filter((page) => page >= 1 && page <= pageCount));
  let lastPageNumber = 0;
  for (const number of [...pageSet].sort((first, second) => first - second)) {
    if (lastPageNumber && number - lastPageNumber > 1) pageNumbers.push(lastPageNumber === 1 ? "ellipsis-start" : "ellipsis-end");
    pageNumbers.push(number);
    lastPageNumber = number;
  }

  function renderMemberPagination() {
    const total = memberPageData?.total ?? 0;
    const start = total ? (memberPage - 1) * memberPageSize + 1 : 0;
    const end = Math.min(memberPage * memberPageSize, total);
    return <footer className="room-members-pagination">
      <span className="room-members-range">Showing {start}–{end} of {total.toLocaleString()} members</span>
      <label className="room-page-size">Rows <select value={memberPageSize} onChange={(event) => { setMemberPageSize(Number(event.target.value) as MemberPageSize); setMemberPage(1); }} aria-label="Members per page"><option value={10}>10</option><option value={20}>20</option><option value={50}>50</option><option value={100}>100</option></select></label>
      <nav className="room-page-controls" aria-label="Members pagination">
        <button type="button" title="First page" aria-label="First page" disabled={memberPage <= 1} onClick={() => setMemberPage(1)}><ChevronLeft size={14} /><ChevronLeft className="room-double-chevron" size={14} /></button>
        <button type="button" title="Previous page" aria-label="Previous page" disabled={memberPage <= 1} onClick={() => setMemberPage((page) => Math.max(1, page - 1))}><ChevronLeft size={15} /></button>
        {pageNumbers.map((entry) => typeof entry === "number"
          ? <button className={entry === memberPage ? "is-current" : ""} type="button" key={entry} aria-current={entry === memberPage ? "page" : undefined} onClick={() => setMemberPage(entry)}>{entry}</button>
          : <span key={entry} aria-hidden="true">…</span>)}
        <button type="button" title="Next page" aria-label="Next page" disabled={memberPage >= pageCount} onClick={() => setMemberPage((page) => Math.min(pageCount, page + 1))}><ChevronRight size={15} /></button>
        <button type="button" title="Last page" aria-label="Last page" disabled={memberPage >= pageCount} onClick={() => setMemberPage(pageCount)}><ChevronRight size={14} /><ChevronRight className="room-double-chevron" size={14} /></button>
      </nav>
    </footer>;
  }

  async function togglePin(postId: string) {
    const formData = new FormData();
    formData.set("postId", postId);
    setPostActionPending(true);
    const result = await togglePlatformRoomPostPin(initialState, formData);
    setPostActionPending(false);
    setPostActionMessage(result.message);
    if (result.success) router.refresh();
  }

  return (
    <main className="platform-page private-room-workspace">
      <header className="room-workspace-header">
        <div className="room-workspace-cover">
          {room.coverImage ? <img src={room.coverImage} alt="" /> : <div className="room-cover-fallback"><Crown size={30} /></div>}
        </div>
        <div className="room-workspace-heading">
          <div className="room-header-eyebrow"><span><LockKeyhole size={12} />Private Room</span><i />{room.category}</div>
          <div className="room-title-line"><h1>{room.name}</h1><span className={`room-live-status ${room.isPublished ? "is-live" : ""}`}><i />{room.isPublished ? "Published" : "Unpublished"}</span></div>
          <p>{room.description || "No room description has been added."}</p>
          <div className="room-header-metrics">
            <div><Users size={15} /><strong>{room.membersCount}</strong><span>Members</span><small>{activeMemberCount} active</small></div>
            <div><MessageSquareText size={15} /><strong>{room.posts.length}</strong><span>Posts</span></div>
            <div><CalendarDays size={15} /><strong>{dateLabel(room.updatedAt)}</strong><span>Last updated</span></div>
          </div>
        </div>
        <div className="room-workspace-actions">
          <Link className="room-outline-button" href="/dashboard/rooms"><ArrowLeft size={15} />Manage Room</Link>
          <Link className="room-outline-button" href={`/dashboard/rooms/${room.slug}/edit`}><Pencil size={15} />Edit Room</Link>
          <button className="room-primary-button" type="button" onClick={() => { setTab("conversations"); requestAnimationFrame(() => { composerRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); messageInputRef.current?.focus(); }); }}><Plus size={16} />New Post</button>
        </div>
      </header>

      <nav className="room-workspace-tabs" aria-label="Room sections" role="tablist">
        <button role="tab" aria-selected={tab === "conversations"} className={tab === "conversations" ? "is-active" : ""} type="button" onClick={() => setTab("conversations")}><MessageSquareText size={16} />Conversations<span>{room.posts.length}</span></button>
        <button role="tab" aria-selected={tab === "members"} className={tab === "members" ? "is-active" : ""} type="button" onClick={() => setTab("members")}><Users size={16} />Members<span>{room.membersCount}</span></button>
        <button role="tab" aria-selected={tab === "settings"} className={tab === "settings" ? "is-active" : ""} type="button" onClick={() => setTab("settings")}><Settings size={16} />Settings</button>
      </nav>

      {tab === "conversations" && (
        <section className="room-conversation-layout">
          <aside className="room-member-rail">
            <div className="room-panel-heading"><div><span>Room members</span><strong>{room.membersCount}</strong></div><button type="button" onClick={() => setAssignOpen(true)} aria-label="Assign members"><Plus size={16} /></button></div>
            <p className="room-rail-summary"><CircleCheck size={13} />{activeMemberCount} active memberships</p>
            <label className="room-member-search"><Search size={14} /><input value={memberSearch} onChange={(event) => setMemberSearch(event.target.value)} placeholder="Find a member" /></label>
            <div className="room-member-list">
              {filteredMembers.map((member) => <Link href={`/dashboard/users/${member.id}`} className="room-member-row" key={member.assignmentId}><span className="room-avatar">{member.name.slice(0, 1).toUpperCase()}</span><div><strong>{member.name}</strong><small><i className={member.isEligible ? "is-active" : ""} />{member.isEligible ? "Active" : member.status === "ACTIVE" ? "Expired" : member.status.toLowerCase()}</small><small className="room-member-expiry">Until {dateLabel(member.expiresAt)}</small></div><ArrowUpRight size={13} /></Link>)}
              {!filteredMembers.length && <div className="room-rail-empty">No members match this search.</div>}
            </div>
            <div className="room-rail-actions"><button className="room-rail-secondary" type="button" onClick={() => setTab("members")}>Manage members<ArrowUpRight size={13} /></button><button className="room-rail-action" type="button" onClick={() => setAssignOpen(true)}><Plus size={15} />Assign Members</button></div>
          </aside>

          <section className="room-conversation-panel" ref={conversationPanelRef}>
            {pinned.length > 0 && <section className="room-pinned-section" aria-label="Pinned announcements"><header><span><Pin size={14} />Pinned announcement</span><small>{pinned.length} pinned</small></header>{pinned.map((post) => <article className="room-pinned-message" key={post.id}><div className="room-pinned-copy"><div><strong>{post.author?.username || "Ayoub Trader"}</strong><time>{timeLabel(post.publishedAt || post.createdAt)}</time></div><p>{post.body || post.title}</p>{post.attachments.length > 0 && <div className="room-post-media">{post.attachments.map((attachment) => <RoomAttachment key={attachment.id} attachment={attachment} />)}</div>}</div><button type="button" onClick={() => void togglePin(post.id)} title="Unpin announcement" aria-label="Unpin announcement" disabled={postActionPending}><PinOff size={15} /></button></article>)}</section>}
            <div className="room-feed" ref={feedRef}>
              {regular.map((post, index) => {
                const previousPost = regular[index - 1];
                const postTime = new Date(post.publishedAt || post.createdAt).getTime();
                const previousPostTime = previousPost ? new Date(previousPost.publishedAt || previousPost.createdAt).getTime() : 0;
                const grouped = Boolean(
                  previousPost &&
                  previousPost.author?.username === post.author?.username &&
                  Math.abs(postTime - previousPostTime) <= 60_000
                );
                return <article className={`room-feed-message ${grouped ? "is-grouped" : ""}`} key={post.id}>
                  <span className="room-feed-avatar">{grouped ? "" : post.author?.username?.slice(0, 1).toUpperCase() || "A"}</span>
                  <div className="room-feed-content">
                    <div className="room-feed-meta">
                      <div>{!grouped && <><strong>{post.author?.username || "Ayoub Trader"}</strong><span>Room admin</span></>}<time>{timeLabel(post.publishedAt || post.createdAt)}</time></div>
                      <details className="room-post-menu" open={openPostMenuId === post.id}>
                        <summary aria-label="Message actions" aria-expanded={openPostMenuId === post.id} onClick={(event) => {
                          event.preventDefault();
                          setOpenPostMenuId((current) => current === post.id ? null : post.id);
                        }}><Ellipsis size={17} /></summary>
                        <div>
                          <button type="button" onClick={() => { setOpenPostMenuId(null); void togglePin(post.id); }} disabled={postActionPending}>{post.isPinned ? <PinOff size={14} /> : <Pin size={14} />}{post.isPinned ? "Unpin" : "Pin"}</button>
                          {post.body && <button type="button" onClick={() => { setOpenPostMenuId(null); setEditingPost(post); setPostActionMessage(""); }}><Pencil size={14} />Edit text</button>}
                          <button className="is-destructive" type="button" onClick={() => { setOpenPostMenuId(null); setDeletingPost(post); setPostActionMessage(""); }}><Trash2 size={14} />Delete</button>
                        </div>
                      </details>
                    </div>
                    {post.body && <p>{post.body}</p>}
                    {post.attachments.length > 0 && <div className="room-post-media">{post.attachments.map((attachment) => <RoomAttachment key={attachment.id} attachment={attachment} />)}</div>}
                  </div>
                </article>;
              })}
              {!regular.length && !pinned.length && <div className="room-feed-empty"><MessageSquareText size={26} /><strong>The room is ready for its first update</strong><span>Share a market note, a voice message, or an image with members.</span></div>}
            </div>

            <form id="room-composer" className="room-composer" ref={composerRef} action={submitPost}>
              {(imageFiles.length > 0 || voiceFile || recording) && <div className="room-composer-staging">
                {imageFiles.length > 0 && <div className="room-composer-previews">{imageFiles.map((file, index) => <LocalImagePreview key={`${file.name}-${index}`} file={file} onRemove={() => setImageFiles((files) => files.filter((_, itemIndex) => itemIndex !== index))} />)}</div>}
                {voiceFile && <LocalAudioPreview file={voiceFile} onRemove={() => setVoiceFile(null)} />}
                {recording && <div className="room-recording"><span className="room-recording-dot" /><strong>Recording voice note</strong><span>{audioTime(recordSeconds)}</span><div className="room-recording-waveform" aria-hidden="true">{Array.from({ length: 18 }, (_, index) => <i key={index} style={{ height: `${18 + Math.abs(Math.sin(index * 9.17)) * 82}%` }} />)}</div><button type="button" onClick={() => stopRecording(true)}><Check size={14} />Finish</button></div>}
              </div>}
              {recordError && <p className="room-composer-error" role="alert">{recordError}</p>}
              <div className="room-composer-row">
                <label className="room-composer-tool" title="Attach images"><ImagePlus size={18} /><input type="file" name="attachments" accept="image/jpeg,image/png,image/webp,image/gif" multiple onChange={(event) => setImageFiles(Array.from(event.target.files || []))} /></label>
                <label className="room-composer-tool" title="Upload audio"><FileAudio size={18} /><input type="file" accept="audio/*" onChange={(event) => setVoiceFile(event.target.files?.[0] || null)} /></label>
                <button className={`room-composer-tool ${recording ? "is-recording" : ""}`} type="button" title={recording ? "Stop recording" : "Record voice"} aria-label={recording ? "Stop recording" : "Record voice"} onClick={recording ? () => stopRecording(true) : () => void startRecording()}><Mic size={18} /></button>
                <textarea ref={messageInputRef} name="body" value={text} onChange={(event) => setText(event.target.value)} onKeyDown={(event) => {
                  if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
                  event.preventDefault();
                  if (!publishing && !recording && (text.trim() || voiceFile || imageFiles.length)) event.currentTarget.form?.requestSubmit();
                }} maxLength={20000} rows={1} placeholder="Write an update for your room…" />
                <div className="room-emoji-wrap">
                  <button className="room-composer-tool" type="button" aria-label="Insert emoji" title="Insert emoji" onClick={() => setEmojiOpen((open) => !open)}><Smile size={18} /></button>
                  {emojiOpen && <div className="room-emoji-picker"><EmojiPicker className="room-emoji-picker-ui" colorScheme="dark" emojiStyle={EmojiStyle.NATIVE} width="min(320px, calc(100vw - 1rem))" height={400} lazyLoadEmojis onEmojiClick={(emoji) => insertEmoji(emoji.emoji)} /></div>}
                </div>
                <input type="hidden" name="roomId" value={room.id} />
                <input type="hidden" name="kind" value={voiceFile ? (imageFiles.length ? "MIXED" : "VOICE") : imageFiles.length ? "IMAGE" : "TEXT"} />
                <button className="room-send-button" type="submit" aria-label="Publish update" disabled={publishing || recording || (!text.trim() && !imageFiles.length && !voiceFile)}>{publishing ? <span className="room-send-spinner" /> : <Send size={18} />}</button>
              </div>
              <details className="room-notification-translations"><summary>Notification preview translations</summary><div><label>French preview<textarea name="notificationMessageFr" rows={2} maxLength={20000} placeholder="Leave blank to reuse the post text" /></label><label>Arabic preview<textarea name="notificationMessageAr" dir="rtl" rows={2} maxLength={20000} placeholder="اتركه فارغاً لاستخدام نص المنشور" /></label></div></details>
              <div className="room-composer-footer"><span>{publishState.message || (publishing ? "Publishing to the room…" : `${activeMemberCount} active members can see this update`)}</span><span>{text.length.toLocaleString()} / 20,000</span></div>
              {publishState.message && <p className={publishState.success ? "room-composer-success" : "room-composer-error"} role="status">{publishState.message}</p>}
            </form>
          </section>

          <aside className="room-info-rail">
            <div className="room-identity-card">{room.coverImage && <img src={room.coverImage} alt="" />}<div className="room-identity-overlay"><span><Crown size={14} />PRIVATE COMMUNITY</span><strong>{room.name}</strong><small>{room.category} · {activeMemberCount} active</small></div></div>
            <section className="room-info-card"><h3><Info size={15} />Room Information</h3><p>{room.description || "No description added."}</p></section>
            <section className="room-info-card"><h3><LockKeyhole size={15} />Access Configuration</h3><p>Assigned members with active, unexpired memberships can access this room.</p></section>
            <section className="room-info-card"><h3><ShieldCheck size={15} />Membership Rules</h3><p>Assignments are limited to eligible memberships. Expired access is not available to customers.</p></section>
            <section className="room-performance"><header><h3>Completed profit</h3><span>Recorded totals</span></header>{Object.entries(performanceTotals).length ? Object.entries(performanceTotals).map(([currency, total]) => <div key={currency}><span>{currency}</span><strong>{total.toLocaleString()}</strong></div>) : <div className="room-performance-empty"><span><Clock3 size={15} /></span><strong>No completed profit yet</strong><small>Completed profit transactions will appear here.</small></div>}</section>
            <section className="room-quick-actions"><h3>Quick actions</h3><button type="button" onClick={() => setAssignOpen(true)}><Users size={15} />Add Members</button><button type="button" onClick={() => setTab("members")}><UserMinus size={15} />Remove Members</button><button type="button" onClick={() => { setTab("conversations"); feedRef.current?.scrollTo({ top: feedRef.current.scrollHeight, behavior: "smooth" }); }}><MessageSquareText size={15} />Manage Posts</button></section>
          </aside>
        </section>
      )}

      {tab === "members" && (
        <section className="room-members-panel">
          <header className="room-members-toolbar">
            <div><span className="room-section-eyebrow">ACCESS MANAGEMENT</span><h2>Members Management</h2><p>Manage room members, assign new users and control access.</p></div>
            <button className="room-primary-button" type="button" onClick={() => setAssignOpen(true)}><Plus size={16} />Assign Members</button>
          </header>
          <div className="room-member-stats">
            <article><span>Total assigned</span><strong>{(memberPageData?.stats.total ?? room.membersCount).toLocaleString()}</strong><small>Current room assignments</small></article>
            <article><span>Active access</span><strong>{(memberPageData?.stats.activeAccess ?? activeMemberCount).toLocaleString()}</strong><small>Membership active and unexpired</small></article>
            <article><span>Expired memberships</span><strong>{(memberPageData?.stats.expiredMemberships ?? "—").toLocaleString?.() ?? "—"}</strong><small>Room assignment retained</small></article>
            <article><span>Eligible customers</span><strong>{room.eligibleCustomersCount.toLocaleString()}</strong><small>Ready to be assigned</small></article>
          </div>
          <div className="room-members-toolbar-controls">
            <label className="room-members-search"><Search size={16} /><input value={memberQuery} onChange={(event) => { setMemberQuery(event.target.value); setMemberPage(1); }} placeholder="Search name, email, or client ID" aria-label="Search room members" /></label>
            <div className="room-members-filter-selects">
              <select value={memberStatus} onChange={(event) => { setMemberStatus(event.target.value as PlatformRoomMemberFilters["status"]); setMemberPage(1); }} aria-label="Filter by access status"><option value="all">All statuses</option><option value="active">Active</option><option value="expired">Expired</option><option value="suspended">Suspended</option></select>
              <select value={memberType} onChange={(event) => { setMemberType(event.target.value as PlatformRoomMemberFilters["membership"]); setMemberPage(1); }} aria-label="Filter by membership type"><option value="all">All memberships</option>{memberPageData?.membershipTypes.map((type) => <option value={type} key={type}>{membershipLabel(type)}</option>)}</select>
              <select value={memberSort} onChange={(event) => { setMemberSort(event.target.value as PlatformRoomMemberFilters["sort"]); setMemberPage(1); }} aria-label="Sort members"><option value="recent">Recently joined</option><option value="oldest">Oldest joined</option><option value="name">Customer name</option><option value="expiration">Membership expiration</option><option value="assigned">Most recent assignment</option></select>
            </div>
            <div className="room-member-view-switch" role="group" aria-label="Member display mode">
              <button type="button" className={memberView === "table" ? "is-active" : ""} aria-pressed={memberView === "table"} onClick={() => setMemberView("table")} title="Table view"><List size={16} /><span>Table</span></button>
              <button type="button" className={memberView === "grid" ? "is-active" : ""} aria-pressed={memberView === "grid"} onClick={() => setMemberView("grid")} title="Grid view"><LayoutGrid size={16} /><span>Grid</span></button>
            </div>
          </div>
          {selectedAssignmentIds.length > 0 && <div className="room-member-bulk-bar"><div><strong>{selectedAssignmentIds.length}</strong> selected members <small> · up to 100 per operation</small></div><button type="button" onClick={() => setSelectedAssignmentIds([])}>Clear selection</button><button className="room-bulk-remove" type="button" onClick={() => { setMemberActionMessage(""); setRemoveSelectedOpen(true); }}><UserMinus size={15} />Remove selected</button></div>}
          {memberActionMessage && !removeSelectedOpen && !removingMember && <p className="room-member-notice" role="status">{memberActionMessage}</p>}
          {memberPageError ? <div className="room-members-state is-error" role="alert"><Info size={22} /><strong>Members could not be loaded</strong><span>{memberPageError}</span><button type="button" onClick={() => setMemberReload((value) => value + 1)}>Try again</button></div>
            : memberPageLoading && !memberPageData ? <div className="room-members-state"><span className="room-send-spinner" /><strong>Loading room members</strong></div>
              : memberPageData?.total === 0 ? <div className="room-members-state"><Users size={24} /><strong>{memberPageData.stats.total ? "No members match these filters" : "No members assigned yet"}</strong><span>{memberPageData.stats.total ? "Try a different search or filter." : "Assign eligible customers to give them access to this room."}</span>{!memberPageData.stats.total && <button className="room-primary-button" type="button" onClick={() => setAssignOpen(true)}><Plus size={15} />Assign Members</button>}</div>
                : memberView === "table" ? <div className="room-member-table-scroll" aria-busy={memberPageLoading}>
                  <table className="room-members-table">
                    <thead><tr><th><input type="checkbox" aria-label="Select all members on this page" checked={Boolean(memberPageData?.items.length && memberPageData.items.every(({ assignmentId }) => selectedAssignmentIds.includes(assignmentId)))} onChange={(event) => togglePageSelection(event.target.checked)} /></th><th>Customer</th><th>Email</th><th>Client ID</th><th>Membership</th><th>Access status</th><th>Assigned date</th><th>Expiration</th><th>Actions</th></tr></thead>
                    <tbody>{memberPageData?.items.map((member) => <tr key={member.assignmentId}>
                      <td><input type="checkbox" aria-label={`Select ${member.name}`} checked={selectedAssignmentIds.includes(member.assignmentId)} disabled={selectedAssignmentIds.length >= 100 && !selectedAssignmentIds.includes(member.assignmentId)} onChange={(event) => toggleMemberSelection(member.assignmentId, event.target.checked)} /></td>
                      <td><Link className="room-member-table-customer" href={`/dashboard/users/${member.customerId}`}><span className="room-avatar">{member.name.slice(0, 1).toUpperCase()}</span><strong>{member.name}</strong></Link></td>
                      <td className="room-table-email" title={member.email || "No email address"}>{member.email || "No email"}</td>
                      <td><span className="room-client-id" title={member.clientId}>{member.clientId}</span><button className="room-copy-id" type="button" title={copiedClientId === member.clientId ? "Copied" : "Copy full client ID"} aria-label={`Copy client ID ${member.clientId}`} onClick={() => void copyClientId(member.clientId)}>{copiedClientId === member.clientId ? <Check size={13} /> : <Copy size={13} />}</button></td>
                      <td><span className="room-membership-badge">{membershipLabel(member.membershipType)}</span></td>
                      <td><span className={`room-member-status-badge is-${member.accessStatus.toLowerCase()}`}><i />{accessLabel(member.accessStatus)}</span></td>
                      <td>{dateLabel(member.assignedAt)}</td><td>{dateLabel(member.expiresAt)}</td>
                      <td><button className="room-member-menu-trigger" type="button" aria-label={`Actions for ${member.name}`} aria-haspopup="menu" aria-expanded={activeMemberMenu?.member.assignmentId === member.assignmentId} onClick={(event) => toggleMemberMenu(member, event.currentTarget)}><Ellipsis size={17} /></button></td>
                    </tr>)}</tbody>
                  </table>
                </div> : <div className="room-member-grid" aria-busy={memberPageLoading}>{memberPageData?.items.map((member) => <article className="room-member-card" key={member.assignmentId}>
                  <header><input type="checkbox" aria-label={`Select ${member.name}`} checked={selectedAssignmentIds.includes(member.assignmentId)} disabled={selectedAssignmentIds.length >= 100 && !selectedAssignmentIds.includes(member.assignmentId)} onChange={(event) => toggleMemberSelection(member.assignmentId, event.target.checked)} /><Link href={`/dashboard/users/${member.customerId}`} className="room-member-card-person"><span className="room-avatar">{member.name.slice(0, 1).toUpperCase()}</span><span><strong>{member.name}</strong><small>{member.email || "No email"}</small></span></Link><button className="room-member-menu-trigger" type="button" aria-label={`Actions for ${member.name}`} aria-haspopup="menu" aria-expanded={activeMemberMenu?.member.assignmentId === member.assignmentId} onClick={(event) => toggleMemberMenu(member, event.currentTarget)}><Ellipsis size={17} /></button></header>
                  <div className="room-member-card-badges"><span className="room-membership-badge">{membershipLabel(member.membershipType)}</span><span className={`room-member-status-badge is-${member.accessStatus.toLowerCase()}`}><i />{accessLabel(member.accessStatus)}</span></div>
                  <dl><div><dt>Client ID</dt><dd title={member.clientId}>{member.clientId}<button className="room-copy-id" type="button" aria-label={`Copy client ID ${member.clientId}`} onClick={() => void copyClientId(member.clientId)}>{copiedClientId === member.clientId ? <Check size={13} /> : <Copy size={13} />}</button></dd></div><div><dt>Assigned</dt><dd>{dateLabel(member.assignedAt)}</dd></div><div><dt>Membership expires</dt><dd>{dateLabel(member.expiresAt)}</dd></div></dl>
                </article>)}</div>}
          {!memberPageError && memberPageData?.total ? renderMemberPagination() : null}
        </section>
      )}

      {tab === "settings" && (
        <section className="room-settings-grid">
          <div className="room-settings-main">
            <section className="room-settings-section"><header><div><span className="room-section-eyebrow">ROOM PROFILE</span><h2>General information</h2></div><Link href={`/dashboard/rooms/${room.slug}/edit`}><Pencil size={14} />Edit details</Link></header><div className="room-settings-profile"><div className="room-settings-cover">{room.coverImage ? <img src={room.coverImage} alt="" /> : <Crown size={24} />}</div><div><h3>{room.name}</h3><span>{room.category}</span><p>{room.description || "No description has been added."}</p></div></div><dl><div><dt>Room name</dt><dd>{room.name}</dd></div><div><dt>Category</dt><dd>{room.category}</dd></div><div><dt>Cover image</dt><dd>{room.coverImage ? "Configured" : "Not configured"}</dd></div><div><dt>Created</dt><dd>{dateLabel(room.createdAt)}</dd></div></dl></section>
            <section className="room-settings-section"><header><div><span className="room-section-eyebrow">ACCESS POLICY</span><h2>Membership rules</h2></div><ShieldCheck size={18} /></header><div className="room-policy-row"><span><LockKeyhole size={16} /></span><div><strong>Assigned members only</strong><p>Room access requires an active assignment and an unexpired membership.</p></div></div><div className="room-policy-row"><span><Users size={16} /></span><div><strong>Eligible customers</strong><p>{room.eligibleCustomersCount} customers currently meet the room's assignment requirements.</p></div></div></section>
          </div>
          <aside className="room-settings-side"><section className="room-settings-section"><header><div><span className="room-section-eyebrow">VISIBILITY</span><h2>Availability</h2></div></header><div className={`room-availability ${room.isPublished ? "is-live" : ""}`}><i />{room.isPublished ? "Published" : "Unpublished"}</div><p className="room-settings-note">{room.isPublished ? "Members with current assignments can access published room content." : "Publish this room from its edit page before assigning members or posting updates."}</p><Link className="room-settings-edit" href={`/dashboard/rooms/${room.slug}/edit`}><Pencil size={14} />Edit room settings</Link></section><section className="room-settings-section"><header><div><span className="room-section-eyebrow">ACTIVITY</span><h2>Room statistics</h2></div></header><dl><div><dt>Assigned members</dt><dd>{room.membersCount}</dd></div><div><dt>Active access</dt><dd>{activeMemberCount}</dd></div><div><dt>Published posts</dt><dd>{room.posts.length}</dd></div><div><dt>Last updated</dt><dd>{dateLabel(room.updatedAt)}</dd></div></dl></section></aside>
        </section>
      )}

      {assignOpen && typeof document !== "undefined" && createPortal(<div className="room-modal-backdrop room-assignment-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setAssignOpen(false); }}>
        <section className="room-assignment-drawer" role="dialog" aria-modal="true" aria-labelledby="room-assign-title">
          <header className="room-assignment-header"><div className="room-assignment-heading"><span className="room-section-eyebrow">ROOM ACCESS</span><h2 id="room-assign-title">Assign members</h2><p>Select eligible customers for <strong>{room.name}</strong></p></div><div className="room-assignment-header-stat"><span>Eligible customers</span><strong>{(eligiblePageData?.total ?? room.eligibleCustomersCount).toLocaleString()}</strong><small>Active and unexpired memberships</small></div><button type="button" aria-label="Close assignment" onClick={() => setAssignOpen(false)}><X size={18} /></button></header>
          {!room.isPublished && <div className="room-assignment-warning"><Info size={16} />Publish this room before assigning customers.</div>}
          <div className="room-assignment-filters"><label><Search size={16} /><input value={eligibleSearch} onChange={(event) => { setEligibleSearch(event.target.value); setEligiblePage(1); }} placeholder="Search name, email, or client ID" aria-label="Search eligible customers" /></label><select value={eligibleType} onChange={(event) => { setEligibleType(event.target.value); setEligiblePage(1); }} aria-label="Filter by membership type"><option value="all">All memberships</option>{eligiblePageData?.membershipTypes.map((type) => <option value={type} key={type}>{membershipLabel(type)}</option>)}</select></div>
          <form action={assignAction} className="room-assignment-form"><input type="hidden" name="roomId" value={room.id} />{selectedMembershipIds.map((id) => <input type="hidden" name="membershipIds" value={id} key={id} />)}
            <div className="room-assignment-content"><div className="room-eligible-list" aria-busy={eligibleLoading}>
              <div className="room-eligible-list-head"><strong>Available customers</strong><span>{eligibleLoading ? "Updating results…" : `${(eligiblePageData?.total ?? room.eligibleCustomersCount).toLocaleString()} eligible`}</span></div>
              {eligibleError ? <div className="room-assignment-empty is-error" role="alert"><Info size={20} /><strong>Customers could not be loaded</strong><span>{eligibleError}</span><button type="button" onClick={() => setEligiblePage((page) => page)}>Try again</button></div>
                : eligibleLoading && !eligiblePageData ? <div className="room-assignment-empty"><span className="room-send-spinner" /><strong>Loading eligible customers</strong></div>
                  : eligiblePageData?.total === 0 ? <div className="room-assignment-empty"><Users size={22} /><strong>No eligible customers</strong><span>Only customers with active, unexpired memberships can be assigned.</span></div>
                    : eligiblePageData?.items.map((customer) => {
                      const selected = selectedMembershipIds.includes(customer.membershipId);
                      return <label className={`room-eligible-customer ${selected ? "is-selected" : ""}`} key={customer.membershipId}>
                        <input type="checkbox" checked={selected} disabled={!room.isPublished || (!selected && selectedMembershipIds.length >= 100)} onChange={(event) => {
                          if (event.target.checked) {
                            setSelectedMembershipIds((ids) => [...new Set([...ids, customer.membershipId])]);
                            setSelectedEligibleCustomers((items) => ({ ...items, [customer.membershipId]: customer }));
                          } else {
                            setSelectedMembershipIds((ids) => ids.filter((id) => id !== customer.membershipId));
                            setSelectedEligibleCustomers((items) => { const next = { ...items }; delete next[customer.membershipId]; return next; });
                          }
                        }} />
                        <span className="room-avatar">{customer.name.slice(0, 1).toUpperCase()}</span><span className="room-eligible-customer-copy"><strong>{customer.name}</strong><small>{customer.email || "No email"}</small><small className="room-eligible-client-id">{customer.clientId}</small></span>
                        <span className="room-eligible-membership"><strong>{membershipLabel(customer.membershipType)}</strong><small>{accessLabel(customer.membershipStatus)}</small><small>Expires {dateLabel(customer.expiresAt)}</small></span>
                      </label>;
                    })}
              {eligiblePageData && eligiblePageData.total > 0 && <div className="room-eligible-pagination"><span>{eligiblePageData.total.toLocaleString()} eligible customers</span><div><label>Rows <select value={eligiblePageSize} onChange={(event) => { setEligiblePageSize(Number(event.target.value) as MemberPageSize); setEligiblePage(1); }} aria-label="Eligible customers per page"><option value={10}>10</option><option value={20}>20</option><option value={50}>50</option><option value={100}>100</option></select></label><button type="button" disabled={eligiblePage <= 1} onClick={() => setEligiblePage(1)} aria-label="First eligible page"><ChevronLeft size={13} /><ChevronLeft className="room-double-chevron" size={13} /></button><button type="button" disabled={eligiblePage <= 1} onClick={() => setEligiblePage((page) => page - 1)} aria-label="Previous eligible page"><ChevronLeft size={14} /></button><span>Page {eligiblePage} of {eligiblePageData.totalPages}</span><button type="button" disabled={eligiblePage >= eligiblePageData.totalPages} onClick={() => setEligiblePage((page) => page + 1)} aria-label="Next eligible page"><ChevronRight size={14} /></button><button type="button" disabled={eligiblePage >= eligiblePageData.totalPages} onClick={() => setEligiblePage(eligiblePageData.totalPages)} aria-label="Last eligible page"><ChevronRight size={13} /><ChevronRight className="room-double-chevron" size={13} /></button></div></div>}
            </div>
            <aside className="room-assignment-review"><span className="room-section-eyebrow">ASSIGNMENT SUMMARY</span><strong>{selectedMembershipIds.length} selected</strong><p>Eligible memberships only. Assignment grants access to this room and does not change the customer's account.</p>
              {selectedMembershipIds.length > 0 ? <ul>{selectedMembershipIds.map((id) => { const customer = selectedEligibleCustomers[id]; return <li key={id}><span className="room-avatar">{customer?.name.slice(0, 1).toUpperCase() || "?"}</span><span><strong>{customer?.name || "Selected customer"}</strong><small>{customer ? `${membershipLabel(customer.membershipType)} · expires ${dateLabel(customer.expiresAt)}` : "Eligible membership selected"}</small></span></li>; })}</ul> : <div className="room-assignment-review-empty">Selected customers will appear here.</div>}
              {selectedMembershipIds.length >= 100 && <small className="room-assignment-limit">You can assign up to 100 customers at a time.</small>}
            </aside></div>
            {assignState.message && <p className={assignState.success ? "room-composer-success" : "room-composer-error"} role="status">{assignState.message}</p>}
            <footer><span>{selectedMembershipIds.length} selected · {eligiblePageData?.total ?? room.eligibleCustomersCount} eligible</span><button type="button" onClick={() => setAssignOpen(false)}>Cancel</button><button className="room-primary-button" type="submit" disabled={assigning || !selectedMembershipIds.length || !room.isPublished}>{assigning ? "Assigning…" : <><Plus size={15} />Assign selected members</>}</button></footer>
          </form>
        </section>
      </div>, document.body)}

      {editingPost && <div className="room-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditingPost(null); }}><section className="room-confirmation-modal" role="dialog" aria-modal="true" aria-labelledby="room-edit-post-title"><header><span className="room-section-eyebrow">POST MANAGEMENT</span><button type="button" onClick={() => setEditingPost(null)} aria-label="Close edit message"><X size={17} /></button></header><h2 id="room-edit-post-title">Edit message</h2><p>Update the text shown to members in this room.</p><form onSubmit={(event) => { event.preventDefault(); const formData = new FormData(event.currentTarget); formData.set("postId", editingPost.id); void saveEditedPost(formData); }}><label>Message<textarea name="body" key={editingPost.id} defaultValue={editingPost.body} maxLength={20000} required autoFocus /></label>{postActionMessage && <p className="room-composer-error" role="alert">{postActionMessage}</p>}<footer><button type="button" onClick={() => setEditingPost(null)}>Cancel</button><button className="room-primary-button" type="submit" disabled={postActionPending}>{postActionPending ? "Saving…" : "Save changes"}</button></footer></form></section></div>}

      {deletingPost && <div className="room-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDeletingPost(null); }}><section className="room-confirmation-modal" role="alertdialog" aria-modal="true" aria-labelledby="room-delete-post-title"><header><span className="room-section-eyebrow">PERMANENT ACTION</span><button type="button" onClick={() => setDeletingPost(null)} aria-label="Close delete confirmation"><X size={17} /></button></header><h2 id="room-delete-post-title">Delete this update?</h2><p>This message and its stored attachments will be removed for room members. This cannot be undone.</p>{postActionMessage && <p className="room-composer-error" role="alert">{postActionMessage}</p>}<footer><button type="button" onClick={() => setDeletingPost(null)}>Keep message</button><button className="room-danger-button" type="button" onClick={() => void deletePost()} disabled={postActionPending}>{postActionPending ? "Deleting…" : "Delete update"}</button></footer></section></div>}

      {memberDetails && <div className="room-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setMemberDetails(null); }}><section className="room-confirmation-modal room-member-detail-modal" role="dialog" aria-modal="true" aria-labelledby="room-member-detail-title"><header><span className="room-section-eyebrow">{memberDetails.section === "membership" ? "MEMBERSHIP DETAILS" : "ROOM ASSIGNMENT"}</span><button type="button" onClick={() => setMemberDetails(null)} aria-label="Close member details"><X size={17} /></button></header><h2 id="room-member-detail-title">{memberDetails.member.name}</h2><p>{memberDetails.section === "membership" ? "Membership status and validity for this customer's room access." : `Assignment history for ${room.name}.`}</p><dl><div><dt>Client ID</dt><dd>{memberDetails.member.clientId}</dd></div><div><dt>Membership</dt><dd>{membershipLabel(memberDetails.member.membershipType)}</dd></div><div><dt>Membership status</dt><dd>{accessLabel(memberDetails.member.membershipStatus)}</dd></div><div><dt>Access status</dt><dd>{accessLabel(memberDetails.member.accessStatus)}</dd></div><div><dt>Membership starts</dt><dd>{dateLabel(memberDetails.member.startsAt)}</dd></div><div><dt>Membership expires</dt><dd>{dateLabel(memberDetails.member.expiresAt)}</dd></div><div><dt>Assigned to room</dt><dd>{dateLabel(memberDetails.member.assignedAt)}</dd></div></dl><footer><button type="button" onClick={() => setMemberDetails(null)}>Close</button><Link className="room-primary-button" href={`/dashboard/users/${memberDetails.member.customerId}`}>View customer profile <ArrowUpRight size={14} /></Link></footer></section></div>}

      {removeSelectedOpen && <div className="room-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setRemoveSelectedOpen(false); }}><section className="room-confirmation-modal" role="alertdialog" aria-modal="true" aria-labelledby="room-bulk-remove-title"><header><span className="room-section-eyebrow">MEMBER ACCESS</span><button type="button" onClick={() => setRemoveSelectedOpen(false)} aria-label="Close bulk removal confirmation"><X size={17} /></button></header><h2 id="room-bulk-remove-title">Remove {selectedAssignmentIds.length} selected members?</h2><p>This revokes their assignments to {room.name}. Customer accounts, memberships, and unrelated financial history will not be deleted or changed.</p>{memberActionMessage && <p className="room-composer-error" role="alert">{memberActionMessage}</p>}<footer><button type="button" onClick={() => setRemoveSelectedOpen(false)}>Cancel</button><button className="room-danger-button" type="button" onClick={() => void removeSelectedMembers()} disabled={memberActionPending}>{memberActionPending ? "Removing…" : `Remove ${selectedAssignmentIds.length} members`}</button></footer></section></div>}

      {removingMember && <div className="room-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setRemovingMember(null); }}><section className="room-confirmation-modal" role="alertdialog" aria-modal="true" aria-labelledby="room-remove-member-title"><header><span className="room-section-eyebrow">MEMBER ACCESS</span><button type="button" onClick={() => setRemovingMember(null)} aria-label="Close member removal confirmation"><X size={17} /></button></header><h2 id="room-remove-member-title">Remove {removingMember.name} from {room.name}?</h2><p>The room assignment will be revoked. The customer account, membership, and financial history will remain unchanged.</p>{postActionMessage && <p className="room-composer-error" role="alert">{postActionMessage}</p>}<footer><button type="button" onClick={() => setRemovingMember(null)}>Cancel</button><button className="room-danger-button" type="button" onClick={() => void removeMember()} disabled={memberActionPending}>{memberActionPending ? "Removing…" : "Remove from room"}</button></footer></section></div>}

      {activeMemberMenu && typeof document !== "undefined" && createPortal(<div className="room-member-menu-popover" ref={memberMenuRef} role="menu" style={{ top: activeMemberMenu.top, left: activeMemberMenu.left }}>
        <Link role="menuitem" href={`/dashboard/users/${activeMemberMenu.member.customerId}`} onClick={closeMemberMenu}><ArrowUpRight size={14} />View customer profile</Link>
        <button role="menuitem" type="button" onClick={() => { setMemberDetails({ member: activeMemberMenu.member, section: "membership" }); closeMemberMenu(); }}><ShieldCheck size={14} />View membership details</button>
        <button role="menuitem" type="button" onClick={() => { setMemberDetails({ member: activeMemberMenu.member, section: "assignment" }); closeMemberMenu(); }}><Info size={14} />View room assignment</button>
        <button role="menuitem" className="is-destructive" type="button" onClick={() => { setRemovingMember(activeMemberMenu.member); setPostActionMessage(""); closeMemberMenu(); }}><UserMinus size={14} />Remove from room</button>
      </div>, document.body)}
    </main>
  );
}
