"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDownToLine, ArrowLeft, ArrowRight, DoorOpen, Info, LockKeyhole, MessageSquareText, Search, ShieldCheck, X } from "lucide-react";
import { markCustomerRoomRead } from "../server/vip-actions";
import type { getCustomerAppData } from "../server/platform-queries";
import VipAttachmentDownload from "./VipAttachmentDownload";
import { useLocale } from "./LocaleProvider";

type CustomerRoom = Awaited<ReturnType<typeof getCustomerAppData>>["assignedRooms"][number];

function roomDate(value: string, locale: string) {
  return new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(value));
}

function postDate(value: string | null, locale: string) {
  if (!value) return "Published update";
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(value));
}

function latestPost(room: CustomerRoom) {
  return room.posts.reduce<CustomerRoom["posts"][number] | null>((latest, post) => {
    if (!latest) return post;
    return new Date(post.publishedAt ?? post.createdAt) > new Date(latest.publishedAt ?? latest.createdAt) ? post : latest;
  }, null);
}

function wasEdited(post: CustomerRoom["posts"][number]) {
  return new Date(post.updatedAt).getTime() - new Date(post.createdAt).getTime() > 1000;
}

export default function CustomerRoomsExperience({ rooms, initialSlug }: { rooms: CustomerRoom[]; initialSlug?: string }) {
  const { locale, t } = useLocale();
  const router = useRouter();
  const dateLocale = locale === "fr" ? "fr-FR" : locale === "ar" ? "ar" : "en-US";
  const orderedRooms = [...rooms].sort((first, second) => {
    const firstPost = latestPost(first);
    const secondPost = latestPost(second);
    const firstTime = firstPost ? new Date(firstPost.publishedAt ?? firstPost.createdAt).getTime() : 0;
    const secondTime = secondPost ? new Date(secondPost.publishedAt ?? secondPost.createdAt).getTime() : 0;
    return secondTime - firstTime || first.name.localeCompare(second.name);
  });
  const [selectedRoomId, setSelectedRoomId] = useState(() => {
    if (initialSlug) return orderedRooms.find((room) => room.slug === initialSlug)?.id ?? "unavailable";
    return "";
  });
  const [mobileConversationOpen, setMobileConversationOpen] = useState(Boolean(initialSlug));
  const [search, setSearch] = useState("");
  const [roomInfoOpen, setRoomInfoOpen] = useState(false);
  const [showReturnToLatest, setShowReturnToLatest] = useState(false);
  const [mediaLoadState, setMediaLoadState] = useState<{ key: string; readyIds: Set<string> }>({ key: "", readyIds: new Set() });
  const [optimisticReadAtByRoomId, setOptimisticReadAtByRoomId] = useState<Record<string, string>>({});
  const initialReadSlugRef = useRef("");
  const roomsRef = useRef(rooms);
  roomsRef.current = rooms;
  const messageFeedRef = useRef<HTMLDivElement>(null);
  const selectedRoom = orderedRooms.find((room) => room.id === selectedRoomId) ?? null;
  const visibleRooms = orderedRooms.filter((room) => room.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  const posts = selectedRoom ? [...selectedRoom.posts].sort((first, second) => new Date(first.publishedAt ?? first.createdAt).getTime() - new Date(second.publishedAt ?? second.createdAt).getTime()) : [];
  const mediaAttachments = posts.flatMap((post) => post.attachments);
  const mediaLoadKey = `${selectedRoomId}:${mediaAttachments.map((attachment) => attachment.id).join("|")}`;
  const mediaLoadKeyRef = useRef(mediaLoadKey);
  mediaLoadKeyRef.current = mediaLoadKey;
  const mediaReady = mediaAttachments.every((attachment) => mediaLoadState.key === mediaLoadKey && mediaLoadState.readyIds.has(attachment.id));

  async function markRoomAsRead(roomId: string) {
    const optimisticReadAt = new Date().toISOString();
    setOptimisticReadAtByRoomId((current) => ({ ...current, [roomId]: optimisticReadAt }));
    try {
      const readAt = await markCustomerRoomRead(roomId);
      if (!readAt) throw new Error("Room access is no longer available.");
      setOptimisticReadAtByRoomId((current) => ({ ...current, [roomId]: readAt }));
      router.refresh();
    } catch {
      setOptimisticReadAtByRoomId((current) => {
        const next = { ...current };
        delete next[roomId];
        return next;
      });
    }
  }

  useEffect(() => {
    setOptimisticReadAtByRoomId((current) => {
      let changed = false;
      const next = { ...current };
      for (const room of rooms) {
        const optimisticReadAt = next[room.id];
        if (optimisticReadAt && room.lastReadAt && new Date(room.lastReadAt).getTime() >= new Date(optimisticReadAt).getTime()) {
          delete next[room.id];
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }, [rooms]);

  function markAttachmentReady(id: string, key: string) {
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
    const feed = messageFeedRef.current;
    if (!feed || !mediaReady) {
      setShowReturnToLatest(false);
      return;
    }
    feed.scrollTop = feed.scrollHeight;
    setShowReturnToLatest(false);
  }, [mediaReady, selectedRoomId, posts.length]);

  function returnToLatestPost() {
    messageFeedRef.current?.scrollTo({ top: messageFeedRef.current.scrollHeight, behavior: "smooth" });
  }

  useEffect(() => {
    if (initialSlug) {
      const initialRoom = roomsRef.current.find((room) => room.slug === initialSlug);
      setSelectedRoomId(initialRoom?.id ?? "unavailable");
      setMobileConversationOpen(true);
      if (initialRoom && initialReadSlugRef.current !== initialSlug) {
        initialReadSlugRef.current = initialSlug;
        void markRoomAsRead(initialRoom.id);
      }
    } else {
      initialReadSlugRef.current = "";
      setSelectedRoomId("");
      setMobileConversationOpen(false);
    }
    setRoomInfoOpen(false);
  }, [initialSlug]);

  return (
    <section className="customer-room-hub" data-mobile-view={mobileConversationOpen ? "conversation" : "rooms"} aria-label={t("Private rooms and conversations")}>
      <header className="customer-room-hub-toolbar">
        <div>
          <p className="customer-room-kicker">{t("PRIVATE COMMUNITY")}</p>
          <h1>{t("Your rooms")}</h1>
          <p>{t("Manage and access your private rooms.")}</p>
        </div>
        <label className="customer-room-search">
          <Search size={17} aria-hidden="true" />
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t("Search rooms...")} aria-label={t("Search rooms")} />
          {search && <button type="button" onClick={() => setSearch("")} aria-label={t("Clear room search")}><X size={15} /></button>}
        </label>
      </header>

      <div className="customer-room-hub-grid">
        <aside className="customer-room-list-panel" aria-label={t("Your rooms")}>
          <div className="customer-room-list-heading">
            <div><h2>{t("Rooms")}</h2><span>{rooms.length}</span></div>
            <small>{t(rooms.length === 1 ? "Private space" : "Private spaces")}</small>
          </div>
          <div className="customer-room-list-items">
            {visibleRooms.map((room) => {
              const lastPost = latestPost(room);
              const isSelected = selectedRoomId === room.id;
              const optimisticReadAt = optimisticReadAtByRoomId[room.id];
              const isOptimisticallyRead = Boolean(optimisticReadAt && (!room.lastReadAt || new Date(optimisticReadAt).getTime() > new Date(room.lastReadAt).getTime()));
              const unreadCount = isOptimisticallyRead ? 0 : room.unreadCount;
              return (
                <button key={room.id} type="button" className={`customer-room-list-item${isSelected ? " is-selected" : ""}`} aria-pressed={isSelected} onClick={() => { setSelectedRoomId(room.id); setMobileConversationOpen(true); setRoomInfoOpen(false); void markRoomAsRead(room.id); }}>
                  <span className="customer-room-thumb">
                    {room.coverImage ? <img src={room.coverImage} alt="" loading="lazy" /> : <DoorOpen size={19} aria-hidden="true" />}
                  </span>
                  <span className="customer-room-item-copy">
                    <span className="customer-room-item-title">{room.name}</span>
                    <span className="customer-room-item-category">{room.category} {t("room")}</span>
                    <span className="customer-room-item-preview">{lastPost?.title ?? t("No updates yet")}</span>
                  </span>
                  <span className="customer-room-item-trailing">
                    {unreadCount > 0 && <span className="customer-room-unread-count" aria-label={`${unreadCount} ${t("unread")}`}>{unreadCount > 99 ? "99+" : unreadCount}</span>}
                    <time>{roomDate(lastPost ? lastPost.publishedAt ?? lastPost.createdAt : room.createdAt, dateLocale)}</time>
                  </span>
                </button>
              );
            })}
            {rooms.length > 0 && !visibleRooms.length && <div className="customer-room-list-empty"><Search size={20} /><strong>{t("No rooms found")}</strong><span>{t("Try a different room name.")}</span></div>}
            {!rooms.length && <div className="customer-room-list-empty"><LockKeyhole size={20} /><strong>{t("No rooms available")}</strong><span>{t("Rooms assigned to your active membership will appear here.")}</span></div>}
          </div>
          <div className="customer-room-list-foot"><ShieldCheck size={15} /><span>{t("Private membership access")}</span></div>
        </aside>

        <section className={`customer-room-conversation${!selectedRoom && selectedRoomId !== "unavailable" ? " is-unselected" : ""}`} aria-label={selectedRoom ? `${selectedRoom.name} ${t("conversation")}` : t("Room conversation")}>
          {selectedRoom ? <>
            <header className="customer-room-conversation-head">
              <button className="customer-room-back" type="button" onClick={() => setMobileConversationOpen(false)} aria-label={t("Back to room list")}><ArrowLeft size={18} /></button>
              <span className="customer-room-conversation-thumb">
                {selectedRoom.coverImage ? <img src={selectedRoom.coverImage} alt="" /> : <DoorOpen size={19} aria-hidden="true" />}
              </span>
              <div className="customer-room-conversation-title"><h2>{selectedRoom.name}</h2><p><span className="customer-room-online-dot" />{selectedRoom.category} {t("room")} <span aria-hidden="true">·</span> {posts.length} {t(posts.length === 1 ? "update" : "updates")}</p></div>
              <button type="button" className="customer-room-info-button" aria-label={t("Room information")} aria-expanded={roomInfoOpen} onClick={() => setRoomInfoOpen((open) => !open)}><Info size={17} /><span>{t("Room info")}</span></button>
            </header>

            {roomInfoOpen && <div className="customer-room-info-panel"><div><strong>{t("About this room")}</strong><button type="button" onClick={() => setRoomInfoOpen(false)} aria-label={t("Close room information")}><X size={16} /></button></div><p>{selectedRoom.description || t("Private updates from Ayoub Trader.")}</p><small><LockKeyhole size={13} /> {t("Visible to active room members")}</small></div>}

            <div ref={messageFeedRef} className="customer-room-message-feed" aria-live="polite" aria-busy={!mediaReady} aria-hidden={!mediaReady} onScroll={(event) => {
              const feed = event.currentTarget;
              setShowReturnToLatest(feed.scrollTop <= 80 && feed.scrollHeight - feed.clientHeight > 80);
            }}>
              {posts.length ? posts.map((post) => {
                const edited = wasEdited(post);
                const date = edited ? post.updatedAt : post.publishedAt ?? post.createdAt;
                return (
                  <article className={`customer-room-post${post.isPinned ? " is-pinned" : ""}`} key={post.id}>
                    <div className="customer-room-post-avatar" aria-hidden="true">AT</div>
                    <div className="customer-room-post-content">
                      <div className="customer-room-post-meta"><strong>Ayoub Trader <svg className="customer-room-verified-badge" width="14" height="14" viewBox="0 0 90 90" aria-hidden="true"><path d="M 49.66 1.125 L 49.66 1.125 c 4.67 -2.393 10.394 -0.859 13.243 3.548 l 0 0 c 1.784 2.761 4.788 4.495 8.071 4.66 l 0 0 c 5.241 0.263 9.431 4.453 9.694 9.694 v 0 c 0.165 3.283 1.899 6.286 4.66 8.071 l 0 0 c 4.407 2.848 5.941 8.572 3.548 13.242 l 0 0 c -1.499 2.926 -1.499 6.394 0 9.319 l 0 0 c 2.393 4.67 0.859 10.394 -3.548 13.242 l 0 0 c -2.761 1.784 -4.495 4.788 -4.66 8.071 v 0 c -0.263 5.241 -4.453 9.431 -9.694 9.694 h 0 c -3.283 0.165 -6.286 1.899 -8.071 4.66 l 0 0 c -2.848 4.407 -8.572 5.941 -13.242 3.548 l 0 0 c -2.926 -1.499 -6.394 -1.499 -9.319 0 l 0 0 c -4.67 2.393 -10.394 0.859 -13.242 -3.548 l 0 0 c -1.784 -2.761 -4.788 -4.495 -8.071 -4.66 h 0 c -5.241 -0.263 -9.431 -4.453 -9.694 -9.694 l 0 0 c -0.165 -3.283 -1.899 -6.286 -4.66 -8.071 l 0 0 C 0.266 60.054 -1.267 54.33 1.125 49.66 l 0 0 c 1.499 -2.926 1.499 -6.394 0 -9.319 l 0 0 c -2.393 -4.67 -0.859 -10.394 3.548 -13.242 l 0 0 c 2.761 -1.784 4.495 -4.788 4.66 -8.071 l 0 0 c 0.263 -5.241 4.453 -9.431 9.694 -9.694 l 0 0 c 3.283 -0.165 6.286 -1.899 8.071 -4.66 l 0 0 c 2.848 -4.407 8.572 -5.941 13.242 -3.548 l 0 0 C 43.266 2.624 46.734 2.624 49.66 1.125 z" fill="currentColor"/><polygon points="36.94,66.3 36.94,66.3 36.94,46.9 36.94,46.9 62.8,35.34 72.5,45.04" fill="currentColor"/><polygon points="36.94,66.3 17.5,46.87 27.2,37.16 36.94,46.9 60.11,23.7 69.81,33.39" fill="#fff"/></svg></strong><span>{post.isPinned ? t("Pinned update") : String(post.kind).replaceAll("_", " ")}</span><div className="customer-room-post-meta-end">{edited && <span className="customer-room-post-edited">{t("Edited")}</span>}<time dateTime={date}>{postDate(date, dateLocale)}</time></div></div>
                      <div className="customer-room-post-card">
                        
                        <h3>{post.title}</h3>
                        {post.body && <p>{post.body}</p>}
                        {post.attachments.length > 0 && <div className="customer-room-post-media">{post.attachments.map((attachment) => <VipAttachmentDownload key={attachment.id} id={attachment.id} filename={attachment.filename} mimeType={attachment.mimeType} onReady={() => markAttachmentReady(attachment.id, mediaLoadKey)} />)}</div>}
                      </div>
                    </div>
                  </article>
                );
              }) : <div className="customer-room-conversation-empty"><MessageSquareText size={28} /><strong>{t("No updates yet")}</strong><span>{t("New updates from Ayoub Trader will appear here.")}</span></div>}
            </div>

            {!mediaReady && <div className="customer-room-feed-loading" role="status"><span>{t("Loading updates...")}</span><div className="customer-room-feed-skeleton-post" aria-hidden="true"><i className="customer-skeleton customer-room-feed-skeleton-avatar" /><div><div className="customer-room-feed-skeleton-meta"><i className="customer-skeleton customer-room-feed-skeleton-name" /><i className="customer-skeleton customer-room-feed-skeleton-time" /></div><i className="customer-skeleton customer-room-feed-skeleton-card" /></div></div><div className="customer-room-feed-skeleton-post" aria-hidden="true"><i className="customer-skeleton customer-room-feed-skeleton-avatar" /><div><div className="customer-room-feed-skeleton-meta"><i className="customer-skeleton customer-room-feed-skeleton-name" /><i className="customer-skeleton customer-room-feed-skeleton-time" /></div><i className="customer-skeleton customer-room-feed-skeleton-card is-short" /></div></div></div>}

            {showReturnToLatest && <button className="customer-room-latest-button" type="button" onClick={returnToLatestPost}><ArrowDownToLine size={15} />{t("Latest update")}</button>}

            <footer className="customer-room-readonly"><LockKeyhole size={15} /><span>{t("This conversation is read-only. Room updates are posted by the admin team.")}</span></footer>
          </> : selectedRoomId === "unavailable" ? <div className="customer-room-conversation-empty"><LockKeyhole size={28} /><strong>{t("Room access unavailable")}</strong><span>{t("This room is not assigned to an active membership on your account.")}</span><button type="button" onClick={() => { setSelectedRoomId(""); setMobileConversationOpen(false); }}>{t("View available rooms")} <ArrowRight size={14} /></button></div> : <div className="customer-room-conversation-empty is-unselected"><span className="customer-room-empty-illustration" aria-hidden="true"><span className="customer-room-empty-bubble is-first"><i /><i /></span><span className="customer-room-empty-bubble is-second"><i /></span><span className="customer-room-empty-emblem"><MessageSquareText size={28} /></span><span className="customer-room-empty-bubble is-third"><i /><i /><i /></span></span><span className="customer-room-empty-kicker">{t("PRIVATE COMMUNITY")}</span><strong>{rooms.length ? t("No room selected") : t("No rooms available")}</strong><span>{rooms.length ? t("Select a room from the list to view its messages and discussion.") : t("Rooms assigned to your active membership will appear here.")}</span></div>}
        </section>
      </div>
    </section>
  );
}