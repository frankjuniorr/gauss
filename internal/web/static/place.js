// Names a position by the nearest Brazilian municipality. The list ships with the app: coordinates go nowhere.
const FAR = 100; // km; farther than this (abroad) there is no name to give

export function nearest(cities, lat, lon) {
  const rad = Math.PI / 180, squeeze = Math.cos(lat * rad);
  let best = null, distance = Infinity;
  for (const [name, cityLat, cityLon] of cities) {
    const d = Math.hypot(cityLat - lat, (cityLon - lon) * squeeze) * 111.2;
    if (d < distance) [best, distance] = [name, d];
  }
  return distance <= FAR ? best : null;
}

export async function placeName(lat, lon) {
  try {
    const cities = await (await fetch("/static/cities.json")).json();
    return nearest(cities, lat, lon) || "Sua localização";
  } catch {
    return "Sua localização";
  }
}
