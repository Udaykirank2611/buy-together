import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from '@/bt/router'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { historyPage } from '../data/webInbox'
import { roomChatContext } from '../rooms/api'
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  CheckCheck,
  ChevronRight,
  Flag,
  LoaderCircle,
  LockKeyhole,
  MessageCircle,
  MessagesSquare,
  Paperclip,
  Search,
  Send,
  ShieldBan,
  Tag,
  Users,
  X,
} from 'lucide-react'
import {
  api,
  client,
  calculateSavings,
  messageCharacterLimit,
  money,
  parseOfferMessage,
  useMarket,
} from '../data'
import type { Conversation, Market, Message, Offer } from '../data/types'
import { ReportDialog } from './Details'
import { detailLink, ProductImage } from './Marketplace'
import { Dialog, Heading, Initials, niceDate, useNotice, useTask } from './ui'
import './Messages.css'
import { offerPiecePrice } from '../data/offerPieces'

export function unreadMessages(m: Market, id: string) {
  const member = m.conversationMembers.find(
    (row) => row.userId === m.user?.id && row.conversationId === id,
  )
  if (!member) return 0
  if (m.unreadByThread?.[id] !== undefined) return m.unreadByThread[id]
  const readAt = Date.parse(member.lastRead) || 0
  return m.messages.filter(
    (message) =>
      message.conversationId === id &&
      message.senderId !== m.user?.id &&
      !m.blockedUsers.includes(message.senderId) &&
      Date.parse(message.createdAt) > readAt,
  ).length
}

const clockTime = new Intl.DateTimeFormat('en-IN', {
  hour: 'numeric',
  minute: '2-digit',
})

function dayLabel(value: string) {
  const date = new Date(value)
  const today = new Date()
  if (date.toDateString() === today.toDateString()) return 'Today'
  today.setDate(today.getDate() - 1)
  if (date.toDateString() === today.toDateString()) return 'Yesterday'
  return niceDate(value)
}

function Avatar({ thread, offer }: { thread: InboxThread; offer?: Offer }) {
  const [failed, setFailed] = useState('')
  const { person, listingLink, name } = thread
  const picture = person?.avatar && person.avatar !== failed ? (
    <img className="bt-avatar small" src={person.avatar} alt="" referrerPolicy="no-referrer"
      onError={() => setFailed(person.avatar)} />
  ) : person ? (
    <Initials name={person.name} small />
  ) : (
    <span className="bt-chat-avatar-group" aria-hidden>
      <Users size={18} />
    </span>
  )
  const link = listingLink || (offer && detailLink('offer', offer.id))
  if (!link) return picture
  return (
    <Link className="bt-chat-listing-link" to={link} aria-label={'View listing: ' + name} title="View full listing">
      {picture}
    </Link>
  )
}

function Attachment({ attachment }: { attachment: string }) {
  const [url, setUrl] = useState('')
  const { busy, run } = useTask()
  const isPhoto = /\.(?:png|jpe?g|webp)$/i.test(attachment) || url.startsWith('data:image/')
  useEffect(() => () => {
    if (url.startsWith('blob:')) URL.revokeObjectURL(url)
  }, [url])
  if (url && isPhoto) return <img src={url} alt="Chat attachment" style={{ maxWidth: '100%', maxHeight: 260, borderRadius: 12 }} />
  return url ? (
    <a
      className="bt-attach"
      href={url}
      download
      rel="noreferrer"
      target="_blank"
    >
      <Paperclip size={14} /> Open attachment
    </a>
  ) : (
    <>
      <button
        type="button"
        className="bt-attach"
        disabled={busy}
        onClick={() => {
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
        }}
      >
        <Paperclip size={14} /> {busy ? 'Loading attachment…' : 'View attachment'}
      </button>
    </>
  )
}

function OfferCard({ offer }: { offer: Offer }) {
  const cost = calculateSavings(
    offer.originalPrice,
    offer.quantity,
    offer.totalPrice,
    offer.capacity,
  )
  return (
    <div className="bt-chat-offer">
      <ProductImage
        key={offer.id}
        listing={offer}
        className="bt-chat-product"
      />
      <Link to={detailLink('offer', offer.id)} className="bt-chat-offer-copy" aria-label={'View offer: ' + offer.title}>
        <small>{offer.offerType || 'Split offer'}</small>
        <strong>{offer.title}</strong>
        <span>
          {money(offerPiecePrice(offer))} per piece
          {offer.area && ' · ' + offer.area}
        </span>
      </Link>
      <ChevronRight size={17} aria-hidden />
    </div>
  )
}

function Composer({
  id,
  offerId,
  canSuggest,
}: {
  id: string
  offerId?: string
  canSuggest: boolean
}) {
  const [draft, setDraft] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [attachmentPath, setAttachmentPath] = useState('')
  const input = useRef<HTMLTextAreaElement>(null)
  const { busy, run } = useTask()
  const notify = useNotice()
  function chooseFile(value: File | null) {
    setFile(value)
    setAttachmentPath('')
  }
  const send = async () => {
    if (!draft.trim() && !file) return
    const sent = await run(async () => {
      let attachment = attachmentPath
      if (!attachment && file) {
        attachment = await api.upload(file, 'attachments')
        setAttachmentPath(attachment)
      }
      await api.sendMessage(id, draft.trim(), attachment, offerId)
      setDraft('')
      chooseFile(null)
    })
    if (sent) input.current?.focus({ preventScroll: true })
  }
  return (
    <form
      className="bt-compose bt-chat-composer"
      onSubmit={(event) => {
        event.preventDefault()
        void send()
      }}
    >
      {canSuggest && !draft && !file && (
        <div className="bt-chat-prompts" aria-label="Suggested messages">
          {['Is this still available?', 'Where can we meet?'].map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => {
                setDraft(prompt)
                input.current?.focus({ preventScroll: true })
              }}
            >
              {prompt}
            </button>
          ))}
        </div>
      )}
      {file && (
        <div className="bt-file-name">
          <Paperclip size={14} />
          <span>{file.name}</span>
          <button
            type="button"
            disabled={busy}
            aria-label="Remove attachment"
            onClick={() => chooseFile(null)}
          >
            <X size={14} />
          </button>
        </div>
      )}
      <div className="bt-compose-bar">
        <label
          className="bt-icon bt-attach-input"
          title="Attach a checked image"
        >
          <Paperclip size={20} />
          <input
            type="file"
            aria-label="Attach a file"
            disabled={busy}
            accept="image/png,image/jpeg,image/webp"
            onChange={(event) => {
              const selected = event.target.files?.[0]
              event.target.value = ''
              if (!selected) return
              if (
                selected.size > 5 * 1024 * 1024 ||
                !['image/png', 'image/jpeg', 'image/webp'].includes(
                  selected.type,
                )
              ) {
                notify('Choose a PNG, JPEG or WebP image under 5 MB.', true)
                return
              }
              chooseFile(selected)
            }}
          />
        </label>
        <textarea
          aria-label="Message"
          placeholder="Write a message…"
          rows={1}
          maxLength={messageCharacterLimit(offerId)}
          ref={input}
          readOnly={busy}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (
              event.key === 'Enter' &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing &&
              event.nativeEvent.keyCode !== 229
            ) {
              event.preventDefault()
              event.currentTarget.form?.requestSubmit()
            }
          }}
        />
        <button
          className="bt-chat-send"
          type="submit"
          aria-label="Send message"
          title="Send message"
          disabled={busy || (!draft.trim() && !file)}
        >
          {busy ? (
            <LoaderCircle size={18} className="bt-spin" />
          ) : (
            <Send size={17} />
          )}
        </button>
      </div>
    </form>
  )
}

type InboxThread = {
  conversation: Conversation
  name: string
  subtitle: string
  person?: { name: string; avatar: string }
  listingLink?: string
  peerId?: string
  members: Market['conversationMembers']
  messages: Message[]
  unread: number
  offer?: Offer
}

function ThreadView({
  thread,
  requestedOffer,
  back,
}: {
  thread: InboxThread
  requestedOffer?: string
  back: () => void
}) {
  const m = useMarket()
  const { conversation, name, peerId, members, unread } = thread
  const { id, kind } = conversation
  const direct = kind === 'direct'
  const userId = m.user?.id
  const room = useQuery({
    queryKey: ['rooms', 'conversation', userId, id],
    queryFn: () => roomChatContext(id),
    enabled: kind === 'room' && !!userId,
  })
  const notify = useNotice()
  const [reportId, setReportId] = useState('')
  const [block, setBlock] = useState(false)
  const { busy, run } = useTask()
  const log = useRef<HTMLDivElement>(null)
  const pinned = useRef(true)
  const history = useInfiniteQuery({
    queryKey: ['thread-history', userId, id, m.blockedUsers],
    enabled: !!client && !!userId,
    gcTime: 0,
    retry: 1,
    initialPageParam: undefined as Message | undefined,
    queryFn: ({ pageParam }) => historyPage(client, id, m.blockedUsers, pageParam),
    getNextPageParam: page => page.more ? page.rows.at(-1) : undefined,
  })
  const latestPreview = thread.messages.at(-1)?.id
  const lastPreview = useRef(latestPreview)
  useEffect(() => {
    if (!client || latestPreview === lastPreview.current) return
    lastPreview.current = latestPreview
    void history.refetch()
  }, [latestPreview, history.refetch])
  const messages = useMemo(() => {
    if (!history.data) return thread.messages
    const byId = new Map(history.data.pages.flatMap(page => page.rows).reverse().map(row => [row.id, row]))
    for (const row of thread.messages) byId.set(row.id, row)
    return Array.from(byId.values())
  }, [history.data, thread.messages])
  const previousHeight = useRef(0)
  useLayoutEffect(() => {
    const el = log.current
    if (!el || history.isFetchingNextPage) return
    if (previousHeight.current) {
      el.scrollTop += el.scrollHeight - previousHeight.current
      previousHeight.current = 0
    } else if (pinned.current) {
      el.scrollTop = el.scrollHeight
    }
  }, [history.data, history.isFetchingNextPage])
  useEffect(() => {
    if (history.isError) notify('Unable to load earlier messages. Please reopen this conversation.', true)
  }, [history.isError, notify])
  const latest = messages.at(-1)
  const blocked = !!peerId && m.blockedUsers.includes(peerId)
  const offers = new Map(
    m.offers
      .filter((o) => direct && (o.ownerId === peerId || o.ownerId === userId))
      .map((o) => [o.id, o]),
  )
  const parsed = messages.map((message) => {
    const content = direct
      ? parseOfferMessage(message.body)
      : { body: message.body, offerId: undefined }
    return {
      message,
      body: content.body,
      offer: (content.offerId && offers.get(content.offerId)) || undefined,
    }
  })
  const latestOffer = parsed.reduce<Offer | undefined>(
    (last, item) => item.offer || last,
    undefined,
  )
  const offer = thread.offer || (requestedOffer && offers.get(requestedOffer)) || latestOffer
  useEffect(() => {
    if (!unread) return
    let pending = false
    function readVisible() {
      if (document.visibilityState !== 'visible' || pending) return
      pending = true
      void api.readConversation(id).catch((error: unknown) => {
        pending = false
        notify(
          error instanceof Error ? error.message : 'Read status unavailable',
          true,
        )
      })
    }
    readVisible()
    document.addEventListener('visibilitychange', readVisible)
    return () => document.removeEventListener('visibilitychange', readVisible)
  }, [id, unread, latest?.id, notify])
  useEffect(() => {
    const el = log.current
    if (el && (pinned.current || latest?.senderId === userId))
      el.scrollTop = el.scrollHeight
  }, [latest?.id, latest?.senderId, userId])
  return (
    <>
      <header className="bt-chat-peer">
        <button
          type="button"
          aria-label="Return to conversations"
          className="bt-icon bt-chat-back"
          onClick={back}
        >
          <ArrowLeft size={19} />
        </button>
        <Avatar thread={thread} offer={offer} />
        <div className="bt-chat-peer-name">
          <h2>{offer?.title || name}</h2>
          <small>
            {direct || kind === 'room' ? <LockKeyhole size={12} /> : <Users size={13} />}
            <span>{thread.subtitle}</span>
          </small>
        </div>
        {peerId && (
          <div className="bt-chat-tools">
            <button
              type="button"
              className="bt-icon"
              aria-label="Report user"
              title="Report user"
              onClick={() => setReportId(peerId)}
            >
              <Flag size={16} />
            </button>
            <button
              type="button"
              className="bt-icon"
              aria-label="Block user"
              title="Block user"
              disabled={blocked}
              onClick={() => setBlock(true)}
            >
              <ShieldBan size={17} />
            </button>
          </div>
        )}
      </header>
      {offer && <OfferCard offer={offer} />}
      {kind === 'room' && room.data && (
        <Link className="bt-chat-offer" to={'/rooms/'+room.data.id}>
          {room.data.photo && <img className="bt-chat-product" src={room.data.photo} alt="" />}
          <span className="bt-chat-offer-copy"><small>Room Sharing · {room.data.status}</small>
            <strong>{room.data.title}</strong><span>{room.data.locality} · {money(room.data.rent / 100)} per person/month</span>
          </span><ChevronRight size={17} />
        </Link>
      )}
      <div
        ref={log}
        className="bt-chat-log"
        role="log"
        aria-label="Messages"
        aria-live="polite"
        onScroll={(event) => {
          const el = event.currentTarget
          pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
          if (el.scrollTop < 80 && history.hasNextPage && !history.isFetching && !previousHeight.current) {
            previousHeight.current = el.scrollHeight
            void history.fetchNextPage()
          }
        }}
      >
        {!messages.length && (
          <div className="bt-chat-empty">
            <span className="bt-chat-empty-icon">
              <MessageCircle size={25} />
            </span>
            <h3>{direct ? 'Say hello to ' + (thread.person?.name || 'your buyer') : 'Start the discussion'}</h3>
            <p>
              {offer
                ? 'Ask about this offer or arrange the details here.'
                : 'Send the first message below.'}
            </p>
          </div>
        )}
        {parsed.map(({ message, body, offer: linkedOffer }, index) => {
          const mine = message.senderId === userId
          const read =
            mine &&
            members.some(
              (member) =>
                member.userId !== userId &&
                Date.parse(member.lastRead) >= Date.parse(message.createdAt),
            )
          const date = new Date(message.createdAt)
          const newDay =
            !index ||
            date.toDateString() !==
              new Date(parsed[index - 1].message.createdAt).toDateString()
          return (
            <Fragment key={message.id}>
              {newDay && (
                <div className="bt-chat-day">
                  <span>{dayLabel(message.createdAt)}</span>
                </div>
              )}
              <div className={'bt-message ' + (mine ? 'mine' : '')}>
                {!mine && !direct && (
                  <small>
                    {m.profiles.find((p) => p.id === message.senderId)?.name ||
                      'Member'}
                  </small>
                )}
                <div className="bt-bubble">
                  {linkedOffer &&
                    linkedOffer.id !== parsed[index - 1]?.offer?.id && (
                      <Link
                        className="bt-chat-reference"
                        to={detailLink('offer', linkedOffer.id)}
                      >
                        <Tag size={12} />
                        <span>{linkedOffer.title}</span>
                        <ArrowUpRight size={12} />
                      </Link>
                    )}
                  {body && <p>{body}</p>}
                  {message.attachment && (
                    <Attachment attachment={message.attachment} />
                  )}
                </div>
                <time
                  dateTime={message.createdAt}
                  title={niceDate(message.createdAt)}
                >
                  {clockTime.format(date)}
                  {mine &&
                    (read ? (
                      <CheckCheck size={14} aria-label="Read" />
                    ) : (
                      <Check size={13} aria-label="Sent" />
                    ))}
                </time>
                {!mine && !direct && (
                  <button
                    type="button"
                    className="bt-msg-report"
                    onClick={() => setReportId(message.senderId)}
                  >
                    Report sender
                  </button>
                )}
              </div>
            </Fragment>
          )
        })}
      </div>
      {kind === 'room' && room.isSuccess && room.data?.connection !== 'accepted' ? (
        <p className="bt-info">This room connection is closed.</p>
      ) : blocked ? (
        <p className="bt-info">
          You blocked this member.{' '}
          <Link to="/dashboard/settings">Manage blocked users</Link>
        </p>
      ) : (
        <Composer
          id={id}
          offerId={direct ? offer?.id : undefined}
          canSuggest={!!offer && offer.ownerId !== userId && !messages.length}
        />
      )}
      {reportId && (
        <ReportDialog kind="user" id={reportId} close={() => setReportId('')} />
      )}
      {block && peerId && (
        <Dialog title={'Block ' + (thread.person?.name || 'this member') + '?'} close={() => setBlock(false)}>
          <p>
            Their messages will be hidden and they’ll be unable to send you
            direct messages.
          </p>
          <div className="bt-row">
            <button
              type="button"
              className="bt-btn"
              onClick={() => setBlock(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="bt-btn bt-danger"
              disabled={busy}
              onClick={async () => {
                if (await run(() => api.block(peerId), 'Member blocked'))
                  setBlock(false)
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

function inboxThreads(m: Market): InboxThread[] {
  const profiles = new Map(m.profiles.map(p => [p.id, p]))
  const byThread = new Map<string, Message[]>()
  for (const message of m.messages) {
    if (m.blockedUsers.includes(message.senderId)) continue
    const list = byThread.get(message.conversationId)
    if (list) list.push(message)
    else byThread.set(message.conversationId, [message])
  }
  const threads: InboxThread[] = []
  for (const conversation of m.conversations) {
    const members = m.conversationMembers.filter(
      (r) => r.conversationId === conversation.id,
    )
    const membership = members.find((r) => r.userId === m.user?.id)
    if (!membership) continue
    const { kind, targetId } = conversation
    const direct = kind === 'direct' || kind === 'room'
    const others = members.filter(r => r.userId !== m.user?.id)
    const peerId = direct ? others[0]?.userId : undefined
    const visible = others.filter(r => !m.blockedUsers.includes(r.userId))
    const person = others.length === 1 && visible.length ? profiles.get(visible[0].userId) : undefined
    const peerName = person?.name || 'Marketplace member'
    const messages = (byThread.get(conversation.id) || []).sort(
      (a, b) =>
        Date.parse(a.createdAt) - Date.parse(b.createdAt) ||
        a.id.localeCompare(b.id),
    )
    const linkedId = kind === 'offer' ? targetId : kind === 'direct'
      ? conversation.offerId || messages.map(message => parseOfferMessage(message.body).offerId).filter(Boolean).at(-1)
      : undefined
    const offer = m.offers.find((item) => item.id === linkedId)
    const group = kind === 'group' && m.groups.find(item => item.id === targetId)
    const listingLink = linkedId ? detailLink('offer', linkedId)
      : kind === 'group' && targetId ? detailLink('group', targetId) : undefined
    const name = offer?.title || (group && group.title) || (direct && !listingLink ? peerName : conversation.title)
    const groupLabel = kind === 'offer' ? 'Group chat' : 'Group buy'
    const names = visible.slice(0, 2).map(r => profiles.get(r.userId)?.name).filter(Boolean).join(', ')
    const subtitle = kind === 'room' ? 'Private Room Sharing chat'
      : direct ? (listingLink ? peerName : 'Private chat')
      : person ? peerName + ' · ' + groupLabel
      : groupLabel + ' · ' + (names || 'Member discussion')
    const unread = unreadMessages(m, conversation.id)
    threads.push({ conversation, name, subtitle, listingLink, person, peerId, messages, members, unread, offer })
  }
  const updated = (row: InboxThread) =>
    Date.parse(row.messages.at(-1)?.createdAt || row.conversation.createdAt)
  return threads.sort((a, b) => updated(b) - updated(a))
}

export function Messages() {
  const m = useMarket()
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const threads = useMemo(() => inboxThreads(m), [m])
  const current = threads.find(
    (row) => row.conversation.id === params.get('conversation'),
  )
  const visible = threads.filter((row) =>
    (row.name + ' ' + row.subtitle + ' ' + row.conversation.title).toLowerCase().includes(search.trim().toLowerCase()),
  )
  return (
    <div className="bt-messaging">
      <Heading title="Messages" />
      <div className={'bt-inbox ' + (current ? 'has-current' : '')}>
        <aside className="bt-threads" aria-label="Conversations">
          <div className="bt-chat-sidebar-head">
            <h2>Conversations</h2>
            <label className="bt-search">
              <Search size={16} />
              <input
                placeholder="Search conversations"
                aria-label="Search conversations"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
          </div>
          <div className="bt-chat-thread-list">
            {visible.map((thread) => {
              const { conversation, name, subtitle, messages, unread } = thread
              const latest = messages.at(-1)
              const text =
                latest &&
                (conversation.kind === 'direct'
                  ? parseOfferMessage(latest.body).body
                  : latest.body)
              const preview = latest
                ? (latest.senderId === m.user?.id ? 'You: ' : '') +
                  (text || 'Attachment')
                : 'No messages yet'
              const day = latest && dayLabel(latest.createdAt)
              return (
                <div
                  key={conversation.id}
                  className={
                    'bt-thread ' +
                    (conversation.id === current?.conversation.id
                      ? 'active'
                      : '')
                  }
                >
                  <Avatar thread={thread} />
                  <button
                    type="button"
                    className="bt-thread-text"
                    aria-current={conversation.id === current?.conversation.id || undefined}
                    onClick={() => setParams({ conversation: conversation.id })}
                  >
                    <strong>{name}</strong>
                    <small className="bt-chat-subject">{subtitle}</small>
                    <small>{preview}</small>
                  </button>
                  <span className="bt-thread-meta">
                    {latest && (
                      <time dateTime={latest.createdAt}>
                        {day === 'Today'
                          ? clockTime.format(new Date(latest.createdAt))
                          : day}
                      </time>
                    )}
                    {unread > 0 && (
                      <b aria-label={unread + ' unread messages'}>
                        {unread > 99 ? '99+' : unread}
                      </b>
                    )}
                  </span>
                </div>
              )
            })}
            {!visible.length && (
              <div className="bt-chat-list-empty">
                <p>
                  {threads.length
                    ? 'No matching conversations.'
                    : 'Your chats will appear here.'}
                </p>
                {threads.length > 0 ? (
                  <button
                    className="bt-text"
                    type="button"
                    onClick={() => setSearch('')}
                  >
                    Clear search
                  </button>
                ) : (
                  <Link className="bt-text" to="/dashboard/offers">
                    Browse offers <ArrowUpRight size={14} />
                  </Link>
                )}
              </div>
            )}
          </div>
        </aside>
        <section className="bt-chat" aria-label="Conversation">
          {current ? (
            <ThreadView
              key={current.conversation.id}
              thread={current}
              requestedOffer={params.get('offer') || undefined}
              back={() => setParams({})}
            />
          ) : (
            <div className="bt-chat-empty">
              <span className="bt-chat-empty-icon">
                <MessagesSquare size={29} />
              </span>
              <h2>
                {params.has('conversation')
                  ? 'Conversation unavailable'
                  : 'Your messages'}
              </h2>
              <p>
                {threads.length
                  ? 'Choose a conversation to read and reply.'
                  : 'Open an offer and select Interested to chat with the person who posted it.'}
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
