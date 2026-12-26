// Notification links are written by the website and database. Only open known
// app destinations, never arbitrary URLs or query strings from a notification.
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

export function notificationTarget(link?: string | null) {
  if (!link || typeof link !== "string") return;
  const [path, query = ""] = link.split(/[?#]/);
  const listing = /^\/dashboard\/(offers|groups)\/([^/]+)$/.exec(path);
  if (listing && uuid.test(listing[2])) {
    const kind = listing[1] === "offers" ? "offer" : "group";
    return { pathname: "/listing", params: { kind, id: listing[2] } } as const;
  }
  if (path === "/dashboard/messages") {
    const id = new URLSearchParams(query).get("conversation");
    if (id && uuid.test(id)) return { pathname: "/chat", params: { id } } as const;
  }
  if (path === "/dashboard/my-offers" || path === "/dashboard/my-groups") {
    const id = new URLSearchParams(query).get("offer");
    if (path === "/dashboard/my-offers" && id && uuid.test(id)) {
      return { pathname: "/listing", params: { kind: "offer", id, history: "1" } } as const;
    }
    return { pathname: "/", params: { tab: "Account" } } as const;
  }
}

export type Notice = {
  id: string; title: string; body: string; link: string; read: boolean; createdAt: string;
};

// Chat previews may include a hidden offer marker or a sender who is now
// blocked. Only the chat screen should display content after rechecking access.
export function noticeBody(note: Notice) {
  return note.title === "New message" ? "Open this chat to read the message." : note.body;
}

export function updatedReadState(notes: Notice[], unread: number, id?: string) {
  let changed = 0;
  const rows = notes.map(note => {
    if (note.read || (id !== undefined && note.id !== id)) return note;
    changed++;
    return { ...note, read: true };
  });
  return { rows, unread: id === undefined ? 0 : Math.max(0, unread - changed) };
}
