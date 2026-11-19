import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from '@/bt/router'
import {
  ArrowLeft,
  Check,
  CheckCheck,
  CircleUserRound,
  Flag,
  MessagesSquare,
  Paperclip,
  Search,
  Send,
  ShieldBan,
  Users,
  X,
} from 'lucide-react'
import { api, useMarket } from '../data'
import type { Market, Message } from '../data/types'
import { ReportDialog } from './Details'
import {
  Dialog,
  Empty,
  Heading,
  Initials,
  niceDate,
  useNotice,
  useTask,
} from './ui'

export function unreadMessages(m: Market, id: string) {
  const member = m.conversationMembers.find(
    (x) => x.userId === m.user?.id && x.conversationId === id,
  )
  if (!member) return 0
  return m.messages.filter(
    (x) =>
      x.conversationId === id &&
      x.senderId !== m.user?.id &&
      Date.parse(x.createdAt) > (Date.parse(member.lastRead) || 0),
  ).length
}
function Attachment({ attachment }: { attachment: string }) {
  const [url, setUrl] = useState(''),
    { busy, run } = useTask()
  return url ? (
    <a
      className="bt-attach"
      href={url}
      download
      rel="noreferrer"
      target="_blank"
    >
      <Paperclip size={14} />
      Open attachment
    </a>
  ) : (
    <button
      className="bt-attach"
      disabled={busy}
      onClick={() =>
        void run(async () => {
          const value = await api.attachmentUrl(attachment)
          if (
            !/^(https?:|blob:|data:(application\/pdf|image\/(png|jpeg|webp));base64,)/i.test(
              value,
            )
          )
            throw new Error('Attachment unavailable.')
          setUrl(value)
        })
      }
    >
      <Paperclip size={14} />
      Get attachment
    </button>
  )
}
export function Messages() {
  const m = useMarket(),
    [params, setParams] = useSearchParams(),
    id = params.get('conversation') || '',
    [search, setSearch] = useState(''),
    [draft, setDraft] = useState(''),
    [file, setFile] = useState<File | null>(null)
  const [reportId, setReportId] = useState(''),
    [blockId, setBlockId] = useState(''),
    notify = useNotice(),
    { busy, run } = useTask(),
    tail = useRef<HTMLDivElement>(null)
  const ownIds = m.conversationMembers
    .filter((r) => r.userId === m.user?.id)
    .map((r) => r.conversationId)
  const convs = m.conversations.filter((c) => ownIds.includes(c.id)),
    current = convs.find((c) => c.id === id)
  const memberRows = m.conversationMembers.filter(
    (r) => r.conversationId === id && r.userId !== m.user?.id,
  )
  const peer = current?.kind === 'direct' ? memberRows[0]?.userId : ''
  const last = (cid: string) =>
    m.messages
      .filter((x) => x.conversationId === cid)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0]
  function name(cid: string) {
    const c = convs.find((x) => x.id === cid)
    const other = m.conversationMembers.find(
      (r) => r.conversationId === cid && r.userId !== m.user?.id,
    )
    return c?.kind === 'direct'
      ? m.profiles.find((p) => p.id === other?.userId)?.name || c.title
      : c?.title || 'Conversation'
  }
  const messages = m.messages
    .filter(
      (x) => x.conversationId === id && !m.blockedUsers.includes(x.senderId),
    )
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
  const lastId = messages.at(-1)?.id,
    unread = current ? unreadMessages(m, id) : 0
  useEffect(() => {
    if (current && unread)
      api
        .readConversation(id)
        .catch((e: unknown) =>
          notify(
            e instanceof Error ? e.message : 'Read status unavailable',
            true,
          ),
        )
  }, [id, unread, current?.id, notify])
  useEffect(() => {
    setDraft('')
    setFile(null)
  }, [id])
  useEffect(() => {
    const el = tail.current?.parentElement
    if (el) el.scrollTop = el.scrollHeight
  }, [lastId, id])
  function sentRead(message: Message) {
    return memberRows.some(
      (r) => (Date.parse(r.lastRead) || 0) >= Date.parse(message.createdAt),
    )
  }
  const blocked = !!peer && m.blockedUsers.includes(peer)
  return (
    <>
      <Heading
        kicker="Community"
        title="Messages"
        sub="Coordinate purchases privately with your groups and fellow buyers."
      />
      <div className={'bt-inbox ' + (current ? 'has-current' : '')}>
        <aside className="bt-threads">
          <label className="bt-search">
            <Search size={16} />
            <input
              placeholder="Find a conversation"
              aria-label="Search conversations"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          {convs
            .filter((c) =>
              name(c.id).toLowerCase().includes(search.trim().toLowerCase()),
            )
            .sort(
              (a, b) =>
                Date.parse(last(b.id)?.createdAt || b.createdAt) -
                Date.parse(last(a.id)?.createdAt || a.createdAt),
            )
            .map((c) => {
              const message = last(c.id),
                unreadCount = unreadMessages(m, c.id)
              return (
                <button
                  key={c.id}
                  className={'bt-thread ' + (c.id === id ? 'active' : '')}
                  onClick={() => setParams({ conversation: c.id })}
                >
                  <Initials small name={name(c.id)} />
                  <span>
                    <strong>{name(c.id)}</strong>
                    <small>
                      {message?.body ||
                        (message?.attachment
                          ? 'Attachment'
                          : 'Start the conversation')}
                    </small>
                  </span>
                  {unreadCount > 0 && <b>{unreadCount}</b>}
                </button>
              )
            })}
          {!convs.length && (
            <p className="bt-sub">
              Open a discussion from an offer or group you have joined.
            </p>
          )}
        </aside>
        <section className="bt-chat">
          {current ? (
            <>
              <header>
                <button
                  aria-label="Return to conversations"
                  className="bt-icon bt-chat-back"
                  onClick={() => setParams({})}
                >
                  <ArrowLeft size={18} />
                </button>
                {current.kind === 'direct' ? (
                  <CircleUserRound size={23} />
                ) : (
                  <Users size={23} />
                )}
                <div>
                  <h3>{name(id)}</h3>
                  <small>
                    {current.kind === 'direct'
                      ? 'Direct conversation'
                      : 'Member discussion'}
                  </small>
                </div>
                {peer && (
                  <div className="bt-row">
                    <button
                      className="bt-icon"
                      aria-label="Report user"
                      onClick={() => setReportId(peer)}
                    >
                      <Flag size={16} />
                    </button>
                    <button
                      className="bt-icon"
                      aria-label="Block user"
                      disabled={blocked}
                      onClick={() => setBlockId(peer)}
                    >
                      <ShieldBan size={16} />
                    </button>
                  </div>
                )}
              </header>
              <div
                className="bt-chat-log"
                role="log"
                aria-label="Messages"
                aria-live="polite"
              >
                {messages.length ? (
                  messages.map((msg) => {
                    const mine = msg.senderId === m.user?.id,
                      author = m.profiles.find((p) => p.id === msg.senderId)
                    return (
                      <div
                        className={'bt-message ' + (mine ? 'mine' : '')}
                        key={msg.id}
                      >
                        {!mine && <small>{author?.name || 'Member'}</small>}
                        <div className="bt-bubble">
                          {msg.body && <p>{msg.body}</p>}
                          {msg.attachment && (
                            <Attachment attachment={msg.attachment} />
                          )}
                        </div>
                        <time dateTime={msg.createdAt}>
                          {niceDate(msg.createdAt)} ·{' '}
                          {new Date(msg.createdAt).toLocaleTimeString('en-IN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                          {mine &&
                            (sentRead(msg) ? (
                              <CheckCheck size={13} aria-label="Read" />
                            ) : (
                              <Check size={13} aria-label="Sent" />
                            ))}
                        </time>
                        {!mine && current.kind !== 'direct' && (
                          <button
                            className="bt-msg-report"
                            onClick={() => setReportId(msg.senderId)}
                          >
                            Report sender
                          </button>
                        )}
                      </div>
                    )
                  })
                ) : (
                  <p className="bt-sub">
                    Start the conversation with a product question or a proposed
                    meeting place.
                  </p>
                )}
                <div ref={tail} />
              </div>
              {blocked ? (
                <p className="bt-info">
                  You blocked this member.{' '}
                  <Link to="/dashboard/settings">Manage blocked users</Link>
                </p>
              ) : (
                <form
                  className="bt-compose"
                  onSubmit={async (e) => {
                    e.preventDefault()
                    if (!draft.trim() && !file) return
                    await run(async () => {
                      const attachment = file
                        ? await api.upload(file, 'attachments')
                        : undefined
                      await api.sendMessage(id, draft.trim(), attachment)
                      setDraft('')
                      setFile(null)
                    })
                  }}
                >
                  {file && (
                    <div className="bt-file-name">
                      {file.name}
                      <button
                        aria-label="Remove attachment"
                        type="button"
                        onClick={() => setFile(null)}
                      >
                        <X size={14} />
                      </button>
                    </div>
                  )}
                  <div className="bt-row">
                    <label
                      className="bt-icon bt-attach-input"
                      aria-label="Attach a file"
                    >
                      <Paperclip size={19} />
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,application/pdf"
                        onChange={(e) => {
                          const f = e.target.files?.[0]
                          if (
                            f &&
                            (f.size > 5 * 1024 * 1024 ||
                              ![
                                'image/png',
                                'image/jpeg',
                                'image/webp',
                                'application/pdf',
                              ].includes(f.type))
                          ) {
                            notify(
                              'Choose a PNG, JPEG, WebP or PDF under 5 MB.',
                              true,
                            )
                          } else setFile(f || null)
                          e.target.value = ''
                        }}
                      />
                    </label>
                    <input
                      aria-label="Message"
                      placeholder="Write a message…"
                      maxLength={4000}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                    />
                    <button
                      className="bt-btn bt-primary"
                      disabled={busy || (!draft.trim() && !file)}
                      aria-label="Send message"
                    >
                      <Send size={16} />
                    </button>
                  </div>
                </form>
              )}
            </>
          ) : (
            <Empty
              title="Choose a conversation"
              action={
                <Link className="bt-btn" to="/dashboard/my-groups">
                  <MessagesSquare size={16} /> My buying groups
                </Link>
              }
            >
              Select a thread, or visit a listing to start chatting with its
              members.
            </Empty>
          )}
        </section>
      </div>
      {reportId && (
        <ReportDialog kind="user" id={reportId} close={() => setReportId('')} />
      )}
      {blockId && (
        <Dialog title="Block this member?" close={() => setBlockId('')}>
          <p>
            Their messages will be hidden, and direct messaging will be
            disabled.
          </p>
          <div className="bt-row">
            <button className="bt-btn" onClick={() => setBlockId('')}>
              Cancel
            </button>
            <button
              className="bt-btn bt-danger"
              disabled={busy}
              onClick={async () => {
                if (await run(() => api.block(blockId), 'Member blocked'))
                  setBlockId('')
              }}
            >
              Block member
            </button>
          </div>
        </Dialog>
      )}
    </>
  )
}
