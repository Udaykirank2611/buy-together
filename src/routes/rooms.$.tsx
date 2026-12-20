import { createFileRoute } from "@tanstack/react-router";
import { RoomsComingSoon } from "@/bt/rooms/RoomsComingSoon";
import { roomsHead } from "@/bt/rooms/lock";

export const Route = createFileRoute("/rooms/$")({
  ssr: false,
  head: roomsHead,
  component: RoomsComingSoon,
});
