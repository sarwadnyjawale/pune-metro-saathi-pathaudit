import fs from 'fs';
import path from 'path';
import type { LocationPrecision, LocationSource } from '../schemas/report.schema.ts';

export interface StationRecord {
  station_id: string;
  station_name: string;
  station_name_mr?: string;
  line_name: string;
  latitude: number;
  longitude: number;
  source_url: string;
  coordinate_verification_status: string;
}

const STATIONS_PATH = path.resolve(process.cwd(), 'data', 'stations.json');

let cachedStations: StationRecord[] | null = null;

export function loadVerifiedStations(): StationRecord[] {
  if (cachedStations) {
    return cachedStations;
  }
  const raw = fs.readFileSync(STATIONS_PATH, 'utf-8');
  const parsed = JSON.parse(raw) as StationRecord[];
  cachedStations = parsed;
  return parsed;
}

export function getStationById(stationId: string | null | undefined): StationRecord | null {
  if (!stationId) return null;
  const stations = loadVerifiedStations();
  return stations.find((s) => s.station_id === stationId) ?? null;
}

export function roundTo3Decimals(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function generalizeCoordinate(lat: number, lng: number): { lat: number; lng: number } {
  return {
    lat: roundTo3Decimals(lat),
    lng: roundTo3Decimals(lng),
  };
}

export function haversineDistanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function findNearestVerifiedStation(
  lat: number,
  lng: number
): { station: StationRecord; distance_meters: number } | null {
  const stations = loadVerifiedStations();
  if (stations.length === 0) return null;
  let best = stations[0];
  let bestDistance = haversineDistanceMeters(lat, lng, best.latitude, best.longitude);
  for (let i = 1; i < stations.length; i++) {
    const candidate = stations[i];
    const dist = haversineDistanceMeters(lat, lng, candidate.latitude, candidate.longitude);
    if (dist < bestDistance) {
      best = candidate;
      bestDistance = dist;
    }
  }
  return { station: best, distance_meters: bestDistance };
}

export function resolvePublicLocation(params: {
  location_source: LocationSource;
  transient_coordinates?: { lat: number; lng: number } | null;
  station_id?: string | null;
}): {
  station_id: string | null;
  station_name: string | null;
  public_location: { lat: number; lng: number } | null;
  location_source: LocationSource;
  location_precision: LocationPrecision;
} {
  const selectedStation = getStationById(params.station_id);

  if (
    (params.location_source === 'gps' || params.location_source === 'map_pin') &&
    params.transient_coordinates
  ) {
    const { lat, lng } = params.transient_coordinates;
    const generalized = generalizeCoordinate(lat, lng);
    let station = selectedStation;
    if (!station) {
      const nearest = findNearestVerifiedStation(lat, lng);
      if (nearest && nearest.distance_meters <= 3000) {
        station = nearest.station;
      }
    }
    return {
      station_id: station ? station.station_id : null,
      station_name: station ? station.station_name : null,
      public_location: generalized,
      location_source: params.location_source,
      location_precision: 'approximate',
    };
  }

  if (selectedStation) {
    return {
      station_id: selectedStation.station_id,
      station_name: selectedStation.station_name,
      public_location: generalizeCoordinate(selectedStation.latitude, selectedStation.longitude),
      location_source: 'station_approximate',
      location_precision: 'station_area',
    };
  }

  return {
    station_id: null,
    station_name: null,
    public_location: null,
    location_source: 'unknown',
    location_precision: 'unknown',
  };
}
