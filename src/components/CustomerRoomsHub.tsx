"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDownToLine, ArrowLeft, ArrowRight, ChevronRight, Crown, DoorOpen, Download, Expand, LoaderCircle, LockKeyhole, MessageSquareText, MoreHorizontal, Pause, Play, Search, ShieldCheck, SlidersHorizontal, UsersRound, X } from "lucide-react";
import type { getCustomerAppData, getCustomerRoomData } from "../server/workspace-queries";
import { useLocale } from "./LocaleProvider";

type CustomerRoomSummary = Awaited<ReturnType<typeof getCustomerAppData>>["rooms"][number];
type CustomerRoomDetail = Awaited<ReturnType<typeof getCustomerRoomData>>;
type CustomerPost = CustomerRoomDetail["posts"][number];
type CustomerAttachment = CustomerPost["attachments"][number];

function roomDate(value: string | Date, locale: string) {
    const dateLocale = locale === "fr" ? "fr-FR" : locale === "ar" ? "ar" : "en-US";
    return new Intl.DateTimeFormat(dateLocale, { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(value));
}

function groupPosts(posts: CustomerPost[]) {
    const groups: CustomerPost[][] = [];
    for (const post of posts) {
        const currentGroup = groups.at(-1);
        const previousPost = currentGroup?.at(-1);
        const closeInTime = previousPost && new Date(post.createdAt).getTime() - new Date(previousPost.createdAt).getTime() <= 60_000;
        if (currentGroup && closeInTime && previousPost.authorId === post.authorId) currentGroup.push(post);
        else groups.push([post]);
    }
    return groups;
}

function audioTime(seconds: number) {
    const safeSeconds = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
    return `${Math.floor(safeSeconds / 60)}:${String(safeSeconds % 60).padStart(2, "0")}`;
}

function audioDuration(seconds: number | undefined, fallback: number | null | undefined) {
    if (typeof seconds === "number" && Number.isFinite(seconds) && seconds > 0) return seconds;
    if (typeof fallback === "number" && Number.isFinite(fallback) && fallback > 0) return fallback;
    return 0;
}

function fileSize(bytes: number) {
    if (bytes < 1_000_000) return `${Math.max(1, Math.round(bytes / 1_000))} KB`;
    return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

function audioWaveform(buffer: AudioBuffer) {
    const channel = buffer.getChannelData(0);
    const samplesPerBar = Math.max(1, Math.floor(channel.length / 56));
    const peaks = Array.from({ length: 56 }, (_, bar) => {
        const start = bar * samplesPerBar;
        const end = Math.min(channel.length, start + samplesPerBar);
        let peak = 0;
        for (let sample = start; sample < end; sample += 1) peak = Math.max(peak, Math.abs(channel[sample]));
        return peak;
    });
    const maxPeak = Math.max(...peaks, 0.01);
    return peaks.map((peak) => Math.round(4 + (peak / maxPeak) * 28));
}

function CustomerVoiceMessage({ attachment, onReady }: { attachment: CustomerAttachment; onReady: () => void }) {
    const { t } = useLocale();
    const audioRef = useRef<HTMLAudioElement>(null);
    const shouldPlayWhenReady = useRef(false);
    const [source, setSource] = useState<string | null>(null);
    const [waveform, setWaveform] = useState<number[] | null>(null);
    const [playing, setPlaying] = useState(false);
    const [duration, setDuration] = useState(audioDuration(undefined, attachment.durationSec));
    const [currentTime, setCurrentTime] = useState(0);
    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState(false);
    const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;

    useEffect(() => {
        let active = true;
        let objectUrl: string | null = null;
        let audioContext: AudioContext | null = null;

        async function prepareAudio() {
            try {
                const response = await fetch(attachment.url);
                if (!response.ok) throw new Error("Audio download failed.");
                const blob = await response.blob();
                if (!window.AudioContext) throw new Error("Audio decoding is unavailable.");
                audioContext = new AudioContext();
                const buffer = await audioContext.decodeAudioData(await blob.arrayBuffer());
                if (!active) return;
                objectUrl = URL.createObjectURL(blob);
                setWaveform(audioWaveform(buffer));
                setDuration(buffer.duration);
                setSource(objectUrl);
            } catch {
                if (active) setSource(attachment.url);
            } finally {
                if (audioContext?.state !== "closed") await audioContext?.close().catch(() => undefined);
            }
        }

        void prepareAudio();
        return () => {
            active = false;
            if (objectUrl) URL.revokeObjectURL(objectUrl);
            if (audioContext?.state !== "closed") void audioContext?.close().catch(() => undefined);
        };
    }, [attachment.url]);

    function handleCanPlay() {
        const audio = audioRef.current;
        setDuration(audioDuration(audio?.duration, attachment.durationSec ?? duration));
        setLoading(false);
        onReady();
        if (audio && shouldPlayWhenReady.current) {
            shouldPlayWhenReady.current = false;
            void audio.play().catch(() => setFailed(true));
        }
    }

    function togglePlayback() {
        const audio = audioRef.current;
        if (!audio || failed) return;
        if (!source) {
            shouldPlayWhenReady.current = true;
            setLoading(true);
            return;
        }
        if (audio.paused && audio.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) {
            shouldPlayWhenReady.current = true;
            setLoading(true);
            audio.load();
        } else if (audio.paused) void audio.play().catch(() => setFailed(true));
        else audio.pause();
    }

    return <div className={`customer-voice-message${failed ? " is-failed" : ""}${loading ? " is-loading" : ""}`}>
        <audio ref={audioRef} className="customer-voice-audio" src={source ?? undefined} preload="auto" onCanPlay={handleCanPlay} onLoadedMetadata={() => setDuration(audioDuration(audioRef.current?.duration, attachment.durationSec ?? duration))} onWaiting={() => setLoading(true)} onPlaying={() => { setLoading(false); setPlaying(true); }} onTimeUpdate={() => setCurrentTime(audioRef.current?.currentTime ?? 0)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => { setPlaying(false); setCurrentTime(0); if (audioRef.current) audioRef.current.currentTime = 0; }} onError={() => { if (source !== attachment.url) setSource(attachment.url); else { setFailed(true); setLoading(false); onReady(); } }} />
        <button className="customer-voice-play" type="button" onClick={togglePlayback} disabled={failed} aria-label={loading ? t("Loading audio…") : playing ? t("Pause voice update") : t("Play voice update")}>{loading ? <LoaderCircle className="customer-voice-spinner" size={17} /> : playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}</button>
        <div className="customer-voice-track"><div className="customer-voice-waveform" aria-hidden="true">{(waveform ?? Array.from({ length: 56 }, (_, index) => 6 + ((index * 17 + 13) % 20))).map((height, index) => <span className={index / (waveform?.length ?? 56) <= progress ? "is-played" : ""} key={index} style={{ height: `${height}px` }} />)}</div></div>
        <div className="customer-voice-meta"><time className="customer-voice-time">{audioTime(currentTime)} / {audioTime(duration)}</time><span>{fileSize(attachment.sizeBytes)}</span></div>
        <a className="customer-voice-download" href={attachment.url} download={attachment.filename} aria-label={t("Download audio update")}><Download size={17} aria-hidden="true" /></a>
        {failed && <span className="customer-voice-error">{t("Audio could not be played. Download the file to try another player.")}</span>}
    </div>;
}

export default function CustomerRoomsHub({ rooms, selectedRoom }: { rooms: CustomerRoomSummary[]; selectedRoom?: CustomerRoomDetail }) {
    const { locale, t } = useLocale();
    const [search, setSearch] = useState("");
    const [updatesOnly, setUpdatesOnly] = useState(false);
    const visibleRooms = rooms.filter((room) => room.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()) && (!updatesOnly || room._count.posts > 0));
    const posts = selectedRoom ? [...selectedRoom.posts].sort((first, second) => new Date(first.createdAt).getTime() - new Date(second.createdAt).getTime()) : [];
    const mediaAttachments = posts.flatMap((post) => post.attachments);
    const mediaLoadKey = selectedRoom ? `${selectedRoom.id}:${mediaAttachments.map((attachment) => attachment.id).join("|")}` : "";
    const mediaLoadKeyRef = useRef(mediaLoadKey);
    const messageFeedRef = useRef<HTMLDivElement>(null);
    const [mediaLoadState, setMediaLoadState] = useState<{ key: string; readyIds: Set<string> }>({ key: "", readyIds: new Set() });
    const [showLatestButton, setShowLatestButton] = useState(false);
    const [previewImage, setPreviewImage] = useState<{ url: string; alt: string } | null>(null);
    const postGroups = groupPosts(posts);
    mediaLoadKeyRef.current = mediaLoadKey;
    const mediaReady = Boolean(selectedRoom && mediaLoadState.key === mediaLoadKey && (mediaAttachments.length
        ? mediaAttachments.every((attachment) => mediaLoadState.readyIds.has(attachment.id))
        : mediaLoadState.readyIds.has("__empty__")));

    function markMediaReady(id: string, key: string) {
        if (mediaLoadKeyRef.current !== key) return;
        setMediaLoadState((current) => {
            const readyIds = current.key === key ? current.readyIds : new Set<string>();
            if (readyIds.has(id)) return current;
            const nextReadyIds = new Set(readyIds);
            nextReadyIds.add(id);
            return { key, readyIds: nextReadyIds };
        });
    }

    useEffect(() => {
        if (!selectedRoom || mediaAttachments.length) return;
        const frame = window.requestAnimationFrame(() => markMediaReady("__empty__", mediaLoadKey));
        return () => window.cancelAnimationFrame(frame);
    }, [mediaLoadKey, mediaAttachments.length, selectedRoom]);

    useEffect(() => {
        if (!previewImage) return;
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        const closeOnEscape = (event: KeyboardEvent) => {
            if (event.key === "Escape") setPreviewImage(null);
        };
        window.addEventListener("keydown", closeOnEscape);
        return () => {
            document.body.style.overflow = previousOverflow;
            window.removeEventListener("keydown", closeOnEscape);
        };
    }, [previewImage]);

    useLayoutEffect(() => {
        if (!selectedRoom || !messageFeedRef.current) return;
        messageFeedRef.current.scrollTop = messageFeedRef.current.scrollHeight;
        setShowLatestButton(false);
    }, [mediaLoadKey, mediaReady, posts.length, selectedRoom]);

    function returnToLatestPost() {
        const feed = messageFeedRef.current;
        if (feed) feed.scrollTo({ top: feed.scrollHeight, behavior: "smooth" });
    }

    return <section className="customer-room-hub" data-mobile-view={selectedRoom ? "conversation" : "rooms"} aria-label={t("Private rooms and conversations")}>
        <header className="customer-room-hub-toolbar is-profile-style">
            <div className="customer-room-hub-identity"><span className="customer-room-hub-icon" aria-hidden="true"><UsersRound size={32} /><span className="customer-room-hub-crown"><Crown size={14} fill="currentColor" /></span></span><div className="customer-room-hub-copy"><p className="customer-room-kicker">{t("Rooms")}</p><h1>{t("Your rooms")}</h1><p>{t("Manage your trading rooms and connect with the community.")}</p></div></div>
            <div className="customer-room-search-row"><label className="customer-room-search"><Search size={17} aria-hidden="true" /><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t("Search rooms...")} aria-label={t("Search rooms")} />{search && <button type="button" onClick={() => setSearch("")} aria-label={t("Clear search")}><X size={15} /></button>}</label><details className="customer-room-filter"><summary aria-label={t("Filter rooms")}><SlidersHorizontal size={18} aria-hidden="true" /></summary><div role="group" aria-label={t("Filter rooms")}><button type="button" aria-pressed={!updatesOnly} onClick={(event) => { setUpdatesOnly(false); event.currentTarget.closest("details")?.removeAttribute("open"); }}>{t("All rooms")}</button><button type="button" aria-pressed={updatesOnly} onClick={(event) => { setUpdatesOnly(true); event.currentTarget.closest("details")?.removeAttribute("open"); }}>{t("With updates")}</button></div></details></div>
        </header>
        <div className="customer-room-hub-grid">
            <aside className="customer-room-list-panel" aria-label={t("Your rooms")}>
                <div className="customer-room-list-items">
                    {visibleRooms.map((room) => {
                        const latestPost = room.posts[0];
                        const selected = selectedRoom?.slug === room.slug;
                        return <Link className={`customer-room-list-item${selected ? " is-selected" : ""}`} href={`/app/rooms/${room.slug}`} key={room.id} aria-current={selected ? "page" : undefined}>
                            <span className="customer-room-thumb">{room.coverImage ? <img src={room.coverImage} alt="" /> : <DoorOpen size={24} aria-hidden="true" />}</span>
                            <span className="customer-room-vip-badge" role="img" aria-label={t("Private room access")}><Crown size={15} fill="currentColor" aria-hidden="true" /></span>
                            <time className="customer-room-vip-date">{roomDate(latestPost?.createdAt ?? room.createdAt, locale)}</time>
                            <span className="customer-room-item-copy"><strong className="customer-room-item-title">{room.name}</strong><span className="customer-room-item-category"><LockKeyhole size={12} aria-hidden="true" />{t("Private room")}</span><span className="customer-room-item-preview"><MessageSquareText size={12} aria-hidden="true" />{latestPost ? t("Room update") : t("No updates yet")}</span></span>
                            <span className="customer-room-item-trailing">{room._count.posts > 0 && <span className="customer-room-count">{room._count.posts}</span>}<span className="customer-room-arrow"><ChevronRight size={19} aria-hidden="true" /></span></span>
                        </Link>;
                    })}
                    {rooms.length > 0 && !visibleRooms.length && <div className="customer-room-list-empty"><Search size={20} /><strong>{t("No rooms found")}</strong><span>{t("Try a different room name.")}</span></div>}
                    {!rooms.length && <div className="customer-room-list-empty"><LockKeyhole size={20} /><strong>{t("No rooms available")}</strong><span>{t("Rooms assigned to your active membership will appear here.")}</span></div>}
                </div>
                <div className="customer-room-list-foot"><ShieldCheck size={25} /><span><strong>{t("Private membership access")}</strong><small>{t("Only members can access these rooms")}</small></span><ChevronRight size={20} aria-hidden="true" /></div>
            </aside>
            <section className={`customer-room-conversation${!selectedRoom ? " is-unselected" : ""}`} aria-label={selectedRoom ? `${selectedRoom.name} ${t("conversation")}` : t("Room conversation")}>
                {selectedRoom ? <>
                    <header className="customer-room-conversation-head">
                        <Link className="customer-room-back" href="/app/rooms" aria-label={t("Back to room list")}><ArrowLeft size={18} /></Link>
                        <span className="customer-room-conversation-thumb">{selectedRoom.coverImage ? <img src={selectedRoom.coverImage} alt="" /> : <DoorOpen size={19} aria-hidden="true" />}</span>
                        <div className="customer-room-conversation-title"><h2>{selectedRoom.name}</h2><p><span className="customer-room-online-dot" />{t("Private room")} <span aria-hidden="true">·</span> {selectedRoom.postsTotal} {t(selectedRoom.postsTotal === 1 ? "update" : "updates")}</p></div>
                        <details className="customer-room-options"><summary aria-label={t("Room options")}><MoreHorizontal size={20} aria-hidden="true" /></summary><div>{selectedRoom.description || t("Private room")}</div></details>
                    </header>
                    <div ref={messageFeedRef} className="customer-room-message-feed" aria-live="polite" onScroll={(event) => {
                        const feed = event.currentTarget;
                        setShowLatestButton(feed.scrollHeight - feed.scrollTop - feed.clientHeight > 100);
                    }}>
                        {postGroups.length ? postGroups.map((group) => {
                            const firstPost = group[0];
                            const latestPost = group[group.length - 1];
                            return <article className={`customer-room-post${group.some((post) => post.isPinned) ? " is-pinned" : ""}`} key={firstPost.id}>
                                <span className="customer-room-post-avatar" aria-hidden="true">AT</span>
                                <div className="customer-room-post-content"><div className="customer-room-post-meta"><strong>Ayoub Trader</strong><span>{group.some((post) => post.isPinned) ? t("Pinned update") : t("Admin update")}</span><div className="customer-room-post-meta-end"><time dateTime={latestPost.createdAt}>{roomDate(latestPost.createdAt, locale)}</time></div></div>
                                    <div className="customer-room-post-stack">{group.map((post) => <div className={`customer-room-post-card${post.isPinned ? " is-pinned" : ""}`} key={post.id}>{post.isPinned && <span className="customer-room-post-pin">{t("Pinned")}</span>}{post.body && <p>{post.body}</p>}{post.attachments.length > 0 && <div className="customer-room-post-media">{post.attachments.map((attachment) => attachment.mimeType.startsWith("image/") ? <button className="customer-image-preview-trigger" key={attachment.id} type="button" onClick={() => setPreviewImage({ url: attachment.url, alt: t("Room image") })} aria-label={t("Preview full image")}><img src={attachment.url} alt={t("Room image")} loading="eager" onLoad={() => markMediaReady(attachment.id, mediaLoadKey)} onError={() => markMediaReady(attachment.id, mediaLoadKey)} /><span><Expand size={16} />{t("View full image")}</span></button> : <CustomerVoiceMessage key={attachment.id} attachment={attachment} onReady={() => markMediaReady(attachment.id, mediaLoadKey)} />)}</div>}</div>)}</div>
                                </div>
                            </article>;
                        }) : <div className="customer-room-conversation-empty"><MessageSquareText size={28} /><strong>{t("No updates yet")}</strong><span>{t("New updates from Ayoub Trader will appear here.")}</span></div>}
                    </div>
                    {mediaReady && showLatestButton && <button className="customer-room-latest-button" type="button" onClick={returnToLatestPost}><ArrowDownToLine size={15} />{t("Latest update")}</button>}
                    <footer className="customer-room-readonly"><LockKeyhole size={15} /><span>{t("This conversation is read-only. Room updates are posted by the admin team.")}</span></footer>
                </> : <div className="customer-room-conversation-empty is-unselected"><span className="customer-room-empty-illustration" aria-hidden="true"><span className="customer-room-empty-bubble is-first"><i /><i /></span><span className="customer-room-empty-bubble is-second"><i /></span><span className="customer-room-empty-emblem"><MessageSquareText size={28} /></span><span className="customer-room-empty-bubble is-third"><i /><i /><i /></span></span><span className="customer-room-empty-kicker">{t("PRIVATE COMMUNITY")}</span><strong>{rooms.length ? t("No room selected") : t("No rooms available")}</strong><span>{rooms.length ? t("Select a room from the list to view its updates.") : t("Rooms assigned to your active membership will appear here.")}</span>{rooms.length > 0 && <ArrowRight size={17} />}</div>}
            </section>
        </div>
        {previewImage && typeof document !== "undefined" && createPortal(<div className="customer-image-preview-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPreviewImage(null); }}><section className="customer-image-preview-dialog" role="dialog" aria-modal="true" aria-label={t("Image preview")}><button className="customer-image-preview-close" type="button" onClick={() => setPreviewImage(null)} aria-label={t("Close image preview")}><X size={20} /></button><img src={previewImage.url} alt={previewImage.alt} /></section></div>, document.body)}
    </section>;
}