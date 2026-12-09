import { adminMutation } from "./core";
import { client, isDemo } from "./store";
import { demoActor, demoAdmin, storedDemo } from "./demo";
import { validatedCarFields, type CarEditFields } from "./carFields";
import { isVehicleCategory } from "./groupCategories";

export { normalizeCarPhone, type CarEditFields } from "./carFields";

export type CarInterest = {
  userId: string;
  name: string;
  city: string | null;
  phone: string | null;
};

export async function editCar(id: string, fields: CarEditFields): Promise<void> {
  await adminMutation("editCar", { id, ...validatedCarFields(fields) });
}

export async function loadCarInterests(groupId: string): Promise<CarInterest[]> {
  if (client) {
    const result: CarInterest[] = [];
    let lastId: string | undefined;
    while (true) {
      let page = client
        .rpc("admin_car_interests", { p_group_id: groupId }, { count: "exact" })
        .order("userId")
        .range(0, 199);
      if (lastId) page = page.gt("userId", lastId);
      const { data, error, count } = await page;
      if (error) throw new Error(error.message);
      const rows = (data ?? []) as CarInterest[];
      result.push(...rows);
      if (!rows.length || (count !== null && rows.length >= count)) return result;
      lastId = rows[rows.length - 1].userId;
    }
  }
  if (!isDemo) throw new Error("Complete the backend configuration.");
  const db = storedDemo();
  if (!demoAdmin(demoActor(db))) throw new Error("Administrator access required.");
  if (!db.groups.some((g) => g.id === groupId && isVehicleCategory(g.category)))
    throw new Error("Vehicle group unavailable.");
  const profiles = new Map(db.profiles.map((profile) => [profile.id, profile]));
  const phones = new Map(
    db.carInterestContacts.filter((c) => c.groupId === groupId).map((c) => [c.userId, c.phone]),
  );
  return db.groupMembers
    .filter((m) => m.groupId === groupId)
    .map(({ userId }) => {
      const profile = profiles.get(userId);
      return {
        userId,
        name: profile?.name || "Buyer",
        city: profile?.city || null,
        phone: phones.get(userId) ?? null,
      };
    })
    .sort((a, b) => a.userId.localeCompare(b.userId));
}
