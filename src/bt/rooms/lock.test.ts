import { expect, it } from "vitest";
import { makeSeed } from "../data/seed";
import { withoutRoomActivity } from "./lock";

it("hides room chats and notices without mutating history or hiding shopping messages", () => {
  const market = makeSeed();
  const [shopping] = market.conversations;
  const [notice] = market.notifications;
  market.conversations.push({ ...shopping, kind: "room", id: "room-chat" });
  market.messages.push({ ...market.messages[0], conversationId: "room-chat" });
  market.conversationMembers.push({
    ...market.conversationMembers[0],
    conversationId: "room-chat",
  });
  const chatLink = "/dashboard/messages?conversation=";
  market.notifications = [
    { ...notice, link: "/rooms/listing" },
    { ...notice, link: "/dashboard/rooms?tab=received" },
    { ...notice, link: chatLink + "room-chat" },
    { ...notice, link: chatLink + shopping.id },
    notice,
  ];

  const visible = withoutRoomActivity(market);
  expect(visible.conversations).toEqual([shopping]);
  expect(visible.messages).toEqual([market.messages[0]]);
  expect(visible.conversationMembers).toEqual(market.conversationMembers.slice(0, -1));
  expect(visible.notifications).toEqual(market.notifications.slice(-2));
  expect(market.conversations).toHaveLength(2);
  expect(market.notifications).toHaveLength(5);
});
