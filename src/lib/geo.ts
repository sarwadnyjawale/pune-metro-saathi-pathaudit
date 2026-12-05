import type { StationRecord } from '../types/report';

export function roundTo3Decimals(val: number): number {
  return Math.round(val * 1000) / 1000;
}

export function haversineDistanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export function findNearestStationClient(
  lat: number,
  lng: number,
  stations: StationRecord[]
): { station: StationRecord; distanceMeters: number } | null {
  if (stations.length === 0) return null;
  let best = stations[0];
  let bestDist = haversineDistanceMeters(lat, lng, best.latitude, best.longitude);
  for (let i = 1; i < stations.length; i++) {
    const d = haversineDistanceMeters(lat, lng, stations[i].latitude, stations[i].longitude);
    if (d < bestDist) {
      best = stations[i];
      bestDist = d;
    }
  }
  return { station: best, distanceMeters: bestDist };
}
