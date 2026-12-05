import { Router } from 'express';
import { findNearestVerifiedStation, loadVerifiedStations } from '../services/location.ts';

export const stationsRouter = Router();

stationsRouter.get('/', (req, res) => {
  const stations = loadVerifiedStations();
  const latRaw = req.query.lat;
  const lngRaw = req.query.lng;

  let nearest: { station_id: string; station_name: string; distance_meters: number } | null = null;
  if (typeof latRaw === 'string' && typeof lngRaw === 'string') {
    const lat = Number(latRaw);
    const lng = Number(lngRaw);
    if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      const result = findNearestVerifiedStation(lat, lng);
      if (result) {
        nearest = {
          station_id: result.station.station_id,
          station_name: result.station.station_name,
          distance_meters: result.distance_meters,
        };
      }
    }
  }

  res.json({
    stations,
    nearest_suggestion: nearest,
    note: 'Nearest station is computed via Haversine distance and does not establish municipal or metro asset ownership.',
  });
});
