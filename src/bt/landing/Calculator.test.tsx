import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import Calculator from "./Calculator";

afterEach(() => vi.unstubAllGlobals());

function change(name: RegExp, value: string) {
  fireEvent.change(screen.getByRole("spinbutton", { name }), { target: { value } });
}

function generate() {
  render(<Calculator />);
  fireEvent.click(screen.getByRole("button", { name: "Generate Invite" }));
  return within(screen.getByRole("region", { name: "Invitation preview" }));
}

function whatsapp() {
  return screen.getByRole("link", { name: "Share on WhatsApp" }) as HTMLAnchorElement;
}

function draft() {
  return new URL(whatsapp().href).searchParams.get("text")!;
}

it("generates a WhatsApp draft and recalculates it in place when the offer changes", () => {
  const preview = generate();
  expect(preview.getByText("₹5,000")).toBeVisible();
  expect(preview.getByText("₹4,000")).toBeVisible();
  expect(preview.getByText("2")).toBeVisible();
  expect(preview.getByText("₹2,000")).toBeVisible();
  expect(preview.getByText("₹500 (20%)")).toBeVisible();
  expect(whatsapp().target).toBe("_blank");
  expect(whatsapp()).toHaveAttribute("href", "https://wa.me/?text=" + encodeURIComponent(draft()));
  expect(draft()).toContain("🛍️ Let's buy together & save together!");
  expect(draft()).toContain("💰 Original price: ₹5,000\n🔥 Deal price: ₹4,000\n👥 Participants: 2");
  expect(draft()).toContain("💳 Your contribution: ₹2,000\n🎉 Your savings: ₹500 (20%)");
  expect(draft()).toContain("Interested? Let's grab this deal!\n\nPowered by Dealationship.");

  change(/Total offer price/, "3000");
  expect(preview.getByText("₹3,000")).toBeVisible();
  expect(preview.getByText("₹1,500")).toBeVisible();
  expect(preview.getByText("₹1,000 (40%)")).toBeVisible();
  expect(draft()).toContain("💳 Your contribution: ₹1,500\n🎉 Your savings: ₹1,000 (40%)");
  expect(draft()).not.toContain("₹4,000");
});

it("shows who pays the extra paise and matches their savings to their contribution", () => {
  generate();
  change(/Original unit/, "50");
  change(/Number of products/, "3");
  change(/Total offer/, "100");
  change(/Number of participants/, "3");
  expect(screen.getByText(/To settle exactly/)).toHaveTextContent(
    "2 buyers pay ₹33.33 and 1 buyer pays ₹33.34",
  );
  expect(draft()).toContain("2 people: Pay ₹33.33, save ₹16.67 each");
  expect(draft()).toContain("1 person: Pay ₹33.34, save ₹16.66");
  expect(draft()).toContain("Group savings: ₹50 (33.33%)");
  expect(screen.getByText("₹50 (33.33%)")).toBeVisible();
});

it("handles free offers, no discount and prices smaller than a rupee", () => {
  generate();
  change(/Total offer/, "0");
  change(/Original unit/, "0.25");
  expect(draft()).toContain("Your contribution: ₹0\n🎉 Your savings: ₹0.25 (100%)");
  change(/Total offer/, "-0");
  expect(draft()).toContain("Deal price: ₹0");
  change(/Total offer/, "0.50");
  expect(draft()).toContain("Your contribution: ₹0.25\n🎉 Your savings: ₹0 (0%)");
  expect(draft()).not.toContain("save together");
});

it.each([
  [/Original unit/, "0"],
  [/Original unit/, "2500.005"],
  [/Original unit/, "1e15"],
  [/Total offer/, ""],
  [/Total offer/, "-1"],
  [/Total offer/, "5000.01"],
  [/Total offer/, "10.001"],
  [/Number of products/, "0"],
  [/Number of products/, "2.5"],
  [/Number of products/, "3"],
  [/Number of participants/, "0"],
  [/Number of participants/, "1.5"],
  [/Number of participants/, "3"],
] as const)("blocks sharing and hides stale data for %s = %s", (name, invalid) => {
  generate();
  const previous = (screen.getByRole("spinbutton", { name }) as HTMLInputElement).value;
  change(name, invalid);
  expect(screen.getByRole("button", { name: "Generate Invite" })).toBeDisabled();
  expect(screen.queryByRole("link", { name: "Share on WhatsApp" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Copy Invitation" })).toBeNull();
  change(name, previous);
  expect(draft()).toContain("Your savings: ₹500 (20%)");
});

it("copies the entire current draft and resets the confirmation after a change", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  generate();
  change(/Total offer/, "3000");
  fireEvent.click(screen.getByRole("button", { name: "Copy Invitation" }));
  expect(await screen.findByText("Invitation copied successfully!")).toBeVisible();
  expect(writeText).toHaveBeenCalledExactlyOnceWith(draft());
  change(/Total offer/, "3100");
  expect(screen.queryByText("Invitation copied successfully!")).toBeNull();
});

it("provides a selectable manual copy if clipboard access is denied", async () => {
  vi.stubGlobal("navigator", {
    clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
  });
  generate();
  fireEvent.click(screen.getByRole("button", { name: "Copy Invitation" }));
  const manual = await screen.findByRole("textbox", { name: "Invitation text" });
  expect(manual).toHaveValue(draft());
  expect(manual).toHaveAttribute("readonly");
  expect(screen.getByRole("status")).toHaveTextContent("Clipboard unavailable");
  expect(screen.queryByText("Invitation copied successfully!")).toBeNull();
});

it("keeps item allocation independent and allows hiding the generated invitation", () => {
  generate();
  fireEvent.click(screen.getByRole("button", { name: "Item allocation" }));
  expect(screen.queryByRole("region", { name: "Invitation preview" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Generate Invite" })).toBeNull();
  const item = within(screen.getByRole("group", { name: "Item 1" }));
  fireEvent.change(item.getByLabelText(/Allocated price/), { target: { value: "1500" } });
  expect(screen.getByText("Buyer 1").parentElement).toHaveTextContent(
    "pays ₹1,500 and saves ₹1,000",
  );
  fireEvent.click(screen.getByRole("button", { name: "Equal split" }));
  expect(draft()).toContain("Your contribution: ₹2,000");
  fireEvent.click(screen.getByRole("button", { name: "Hide invite" }));
  expect(screen.queryByRole("region", { name: "Invitation preview" })).toBeNull();
});
