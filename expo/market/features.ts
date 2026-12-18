// Keep room listings, requests and conversations behind the same mobile release switch.
export const roomsEnabled: boolean = false;

export function vehicleType(category: string) {
  if (category === "Cars") return "Cars";
  if (category === "Bikes and Scooters" || category === "Bikes") return "Bikes";
  return null;
}
