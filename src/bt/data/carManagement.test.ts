import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, demoSession, snapshot } from "./core";
import { editCar, loadCarInterests, normalizeCarPhone } from "./carManagement";
import { STORE } from "./demo";
import { demoId, makeSeed } from "./seed";

vi.mock("@/integrations/supabase/client", () => ({ supabase: null }));

describe("car interest contacts", () => {
  const buyer = demoId(1, 0);
  const admin = demoId(1, 1);
  let carId: string;

  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    const store = makeSeed();
    const car = store.groups.find((group) => group.category === "Cars")!;
    carId = car.id;
    car.status = "Recruiting";
    car.capacity = car.joined + 3;
    // Read a store created before the contact collection existed.
    const { carInterestContacts: _contacts, ...legacy } = store;
    localStorage.setItem(STORE, JSON.stringify(legacy));
    await demoSession(buyer);
  });

  it("normalizes domestic and international contact numbers", () => {
    expect(normalizeCarPhone("98765 43210")).toBe("+919876543210");
    expect(normalizeCarPhone("+1 (202) 555-0143")).toBe("+12025550143");
    expect(() => normalizeCarPhone("call me")).toThrow();
  });

  it("protects the roster and removes the contact when the buyer leaves", async () => {
    const submitted = "+12025550143";
    const originalCount = snapshot().groups.find((group) => group.id === carId)!.joined;
    await expect(api.join("group", carId)).rejects.toThrow("phone");
    expect(snapshot().groups.find((group) => group.id === carId)?.joined).toBe(originalCount);
    await api.join("group", carId, "+1 (202) 555-0142");
    await api.join("group", carId, submitted);
    await expect(api.join("group", carId)).rejects.toThrow("phone");
    await expect(loadCarInterests(carId)).rejects.toThrow("Administrator");
    expect(JSON.stringify(snapshot())).not.toContain(submitted);
    await demoSession(admin);
    const members = await loadCarInterests(carId);
    expect(members).toHaveLength(originalCount + 1);
    expect(members.find((member) => member.userId === buyer)?.phone).toBe(submitted);
    expect(members.filter((member) => member.userId !== buyer).every((m) => m.phone === null)).toBe(
      true,
    );
    await demoSession(buyer);
    await api.leave("group", carId);
    await demoSession(admin);
    expect(await loadCarInterests(carId)).toHaveLength(originalCount);
    expect(localStorage.getItem(STORE)).not.toContain(submitted);
  });

  it("allows only an administrator to edit the listed car fields", async () => {
    const car = snapshot().groups.find((group) => group.id === carId)!;
    const input = { ...car, id: "foreign-id", ownerId: buyer, joined: 99, title: "Updated model" };
    await expect(editCar(carId, input)).rejects.toThrow("Administrator");
    await demoSession(admin);
    await expect(editCar(carId, { ...input, budget: -1 })).rejects.toThrow();
    await editCar(carId, input);
    const updated = snapshot().groups.find((group) => group.id === carId)!;
    expect(updated).toEqual({ ...car, title: "Updated model" });
    expect(snapshot().auditLogs[0]).toMatchObject({
      actorId: admin,
      targetId: carId,
      action: "editCar",
    });
  });
});
