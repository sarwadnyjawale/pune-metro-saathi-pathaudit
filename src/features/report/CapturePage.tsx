import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Camera,
  Crosshair,
  Loader2,
  MapPin,
  RefreshCw,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import { StatusNotice } from '../../components/StatusNotice';
import { analyzeImageApi } from '../../lib/api';
import { findNearestStationClient, roundTo3Decimals } from '../../lib/geo';
import { formatKilobytes, prepareAndCompressImage, type PreparedImageResult } from '../../lib/imageCompression';
import { ISSUE_CATEGORY_LABELS } from '../../lib/labels';
import type { AnalyzeImageResponse, LocalNeedsReviewItem } from '../../types/analysis';
import type { LocationSource, StationRecord } from '../../types/report';

export interface CaptureDraftContext {
  preparedImage: PreparedImageResult;
  stationId: string | null;
  locationSource: LocationSource;
  transientCoordinates: { lat: number; lng: number } | null;
  browserNote: string;
}

interface CapturePageProps {
  stations: StationRecord[];
  localNeedsReviewItems: LocalNeedsReviewItem[];
  onAnalysisComplete: (result: AnalyzeImageResponse, context: CaptureDraftContext) => void;
  onResumeNeedsReview: (item: LocalNeedsReviewItem) => void;
  onRemoveNeedsReview: (localId: string) => void;
}

export function CapturePage({
  stations,
  localNeedsReviewItems,
  onAnalysisComplete,
  onResumeNeedsReview,
  onRemoveNeedsReview,
}: CapturePageProps) {
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const pinMapContainerRef = useRef<HTMLDivElement | null>(null);
  const pinMapRef = useRef<L.Map | null>(null);
  const pinMarkerRef = useRef<L.CircleMarker | null>(null);

  const [preparedImage, setPreparedImage] = useState<PreparedImageResult | null>(null);
  const [imageProcessing, setImageProcessing] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);

  const [locationMode, setLocationMode] = useState<'none' | 'gps' | 'pin' | 'station'>('none');
  const [selectedStationId, setSelectedStationId] = useState<string>('');
  const [transientCoords, setTransientCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [nearestHint, setNearestHint] = useState<string | null>(null);

  const [browserNote, setBrowserNote] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);

  // Initialize mini Leaflet map only when user selects "Place Map Pin"
  useEffect(() => {
    if (locationMode !== 'pin' || !pinMapContainerRef.current) {
      if (pinMapRef.current) {
        pinMapRef.current.remove();
        pinMapRef.current = null;
        pinMarkerRef.current = null;
      }
      return;
    }

    const initialCenter: [number, number] = transientCoords
      ? [transientCoords.lat, transientCoords.lng]
      : [18.52689, 73.85802];

    const map = L.map(pinMapContainerRef.current, {
      center: initialCenter,
      zoom: 14,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    stations.forEach((st) => {
      L.circleMarker([st.latitude, st.longitude], {
        radius: 6,
        color: '#1d4ed8',
        fillColor: '#ffffff',
        fillOpacity: 1,
        weight: 2,
      })
        .bindTooltip(st.station_name)
        .addTo(map);
    });

    if (transientCoords) {
      pinMarkerRef.current = L.circleMarker([transientCoords.lat, transientCoords.lng], {
        radius: 9,
        color: '#b45309',
        fillColor: '#f59e0b',
        fillOpacity: 0.7,
        weight: 2,
      }).addTo(map);
    }

    map.on('click', (e: L.LeafletMouseEvent) => {
      const coords = { lat: e.latlng.lat, lng: e.latlng.lng };
      setTransientCoords(coords);
      if (pinMarkerRef.current) {
        pinMarkerRef.current.setLatLng([coords.lat, coords.lng]);
      } else {
        pinMarkerRef.current = L.circleMarker([coords.lat, coords.lng], {
          radius: 9,
          color: '#b45309',
          fillColor: '#f59e0b',
          fillOpacity: 0.7,
          weight: 2,
        }).addTo(map);
      }

      const nearest = findNearestStationClient(coords.lat, coords.lng, stations);
      if (nearest && nearest.distanceMeters <= 3000) {
        setSelectedStationId(nearest.station.station_id);
        setNearestHint(
          `Nearest verified station: ${nearest.station.station_name} (~${nearest.distanceMeters} m). Ownership still requires verification.`
        );
      } else {
        setNearestHint(null);
      }
    });

    pinMapRef.current = map;

    return () => {
      map.remove();
      pinMapRef.current = null;
      pinMarkerRef.current = null;
    };
  }, [locationMode, stations]);

  async function handleFileSelected(file: File | undefined) {
    if (!file) return;
    setImageError(null);
    setAnalyzeError(null);
    setImageProcessing(true);
    try {
      const prepared = await prepareAndCompressImage(file);
      setPreparedImage((prev) => {
        if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
        return prepared;
      });
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'Unable to process selected photograph.');
    } finally {
      setImageProcessing(false);
    }
  }

  function handleRemovePhoto() {
    if (preparedImage?.previewUrl) {
      URL.revokeObjectURL(preparedImage.previewUrl);
    }
    setPreparedImage(null);
    setImageError(null);
    setAnalyzeError(null);
    if (cameraInputRef.current) cameraInputRef.current.value = '';
    if (galleryInputRef.current) galleryInputRef.current.value = '';
  }

  function handleRequestGps() {
    setGpsError(null);
    setGpsStatus(null);
    if (!('geolocation' in navigator)) {
      setGpsError('Geolocation is not supported in this browser. Choose a verified station or place a map pin instead.');
      return;
    }

    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        setLocationMode('gps');
        setTransientCoords({ lat, lng });
        setGpsLoading(false);
        setGpsStatus(
          `GPS captured transiently. Public map will store only ~100 m rounded grid (${roundTo3Decimals(lat)}, ${roundTo3Decimals(lng)}).`
        );

        const nearest = findNearestStationClient(lat, lng, stations);
        if (nearest && nearest.distanceMeters <= 3000) {
          setSelectedStationId(nearest.station.station_id);
          setNearestHint(
            `Suggested nearest verified station: ${nearest.station.station_name} (~${nearest.distanceMeters} m). Nearest station does not prove ownership.`
          );
        } else {
          setNearestHint(null);
        }
      },
      (err) => {
        setGpsLoading(false);
        const deniedMsg =
          err.code === err.PERMISSION_DENIED
            ? 'Location permission was declined. You can continue using a verified Metro station, a map pin, or leave location unspecified.'
            : 'Unable to acquire device GPS right now. You can select a Metro station or place a map pin instead.';
        setGpsError(deniedMsg);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      }
    );
  }

  function resolvedLocationSource(): LocationSource {
    if (locationMode === 'gps' && transientCoords) return 'gps';
    if (locationMode === 'pin' && transientCoords) return 'map_pin';
    if (selectedStationId) return 'station_approximate';
    return 'unknown';
  }

  async function handleAnalyze() {
    if (!preparedImage) return;
    setAnalyzing(true);
    setAnalyzeError(null);
    try {
      const response = await analyzeImageApi({
        imageFile: preparedImage.file,
        stationId: selectedStationId || null,
      });
      onAnalysisComplete(response, {
        preparedImage,
        stationId: selectedStationId || null,
        locationSource: resolvedLocationSource(),
        transientCoordinates:
          locationMode === 'gps' || locationMode === 'pin' ? transientCoords : null,
        browserNote: browserNote.trim(),
      });
    } catch (err) {
      setAnalyzeError(
        err instanceof Error
          ? err.message
          : 'Image analysis failed. Your selected photograph and form entries remain intact.'
      );
    } finally {
      setAnalyzing(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl md:text-3xl font-bold text-slate-900">Capture Pedestrian Observation</h1>
        <p className="text-sm text-slate-600">
          Photograph a footpath defect, blocked ramp, or pathway obstruction. Avoid capturing identifiable faces or vehicle number plates.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left column: Photo Capture / Upload */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-5 md:p-6 space-y-5">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-slate-900">1. Photograph (JPEG, PNG, or WebP)</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Your selected photograph is compressed in your browser (with EXIF stripped) and transmitted to Gemini via our server for structured observation. It is not stored in Firestore.
            </p>
          </div>

          {/* Hidden native inputs: one for rear camera, one for gallery/file picker */}
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            className="hidden"
            onChange={(e) => void handleFileSelected(e.target.files?.[0])}
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => void handleFileSelected(e.target.files?.[0])}
          />

          {!preparedImage ? (
            <div className="border-2 border-dashed border-slate-300 rounded-xl p-6 text-center space-y-4 bg-slate-50/70">
              <p className="text-sm text-slate-700">
                Choose how to add a photograph on your phone or computer:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={imageProcessing}
                  onClick={() => cameraInputRef.current?.click()}
                  className="min-h-[48px] px-4 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Camera className="w-4 h-4" />
                  <span>Take Photo</span>
                </button>
                <button
                  type="button"
                  disabled={imageProcessing}
                  onClick={() => galleryInputRef.current?.click()}
                  className="min-h-[48px] px-4 py-3 rounded-xl bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Upload className="w-4 h-4" />
                  <span>Upload Photo</span>
                </button>
              </div>
              {imageProcessing && (
                <p className="text-xs text-blue-700 inline-flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Validating and preparing image...</span>
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-900">
                <img
                  src={preparedImage.previewUrl}
                  alt="Selected pedestrian infrastructure preview"
                  className="w-full max-h-80 object-contain mx-auto"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 font-mono tabular-nums">
                <span>
                  Prepared: {formatKilobytes(preparedImage.compressedBytes)} (from{' '}
                  {formatKilobytes(preparedImage.originalBytes)})
                </span>
                <span>{preparedImage.exifStripped ? 'EXIF metadata stripped' : 'Ready'}</span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Retake</span>
                </button>
                <button
                  type="button"
                  onClick={handleRemovePhoto}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-white hover:bg-red-50 text-red-700 border border-red-200 text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Remove</span>
                </button>
              </div>
            </div>
          )}

          {imageError && (
            <StatusNotice tone="danger" title="Photo error">
              <p>{imageError}</p>
            </StatusNotice>
          )}
        </section>

        {/* Right column: Optional Location & Session Note */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-5 md:p-6 space-y-5">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-slate-900">2. Approximate Location (Optional)</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Location permission is optional. Before requesting GPS: exact coordinates are sent transiently to the server only to round to 3 decimal places (~100 m grid). Only approximate coordinates are saved and shown publicly, and published reports have no self-delete control.
            </p>
          </div>

          {/* Location method choices */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={handleRequestGps}
              disabled={gpsLoading}
              className={`min-h-[44px] px-3 py-2.5 rounded-xl border text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                locationMode === 'gps'
                  ? 'bg-blue-700 text-white border-blue-700'
                  : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
              }`}
            >
              {gpsLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Crosshair className="w-4 h-4" />}
              <span>Use My Location</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setLocationMode((prev) => (prev === 'pin' ? 'none' : 'pin'));
                setGpsError(null);
              }}
              className={`min-h-[44px] px-3 py-2.5 rounded-xl border text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                locationMode === 'pin'
                  ? 'bg-blue-700 text-white border-blue-700'
                  : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <MapPin className="w-4 h-4" />
              <span>Place Map Pin</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setLocationMode('station');
                setTransientCoords(null);
                setGpsStatus(null);
                setGpsError(null);
              }}
              className={`min-h-[44px] px-3 py-2.5 rounded-xl border text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                locationMode === 'station' || (locationMode === 'none' && selectedStationId)
                  ? 'bg-blue-700 text-white border-blue-700'
                  : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <span>Station / Manual</span>
            </button>
          </div>

          {gpsStatus && (
            <StatusNotice tone="info" title="Transient GPS prepared">
              <p>{gpsStatus}</p>
            </StatusNotice>
          )}

          {gpsError && (
            <StatusNotice tone="warning" title="GPS unavailable — manual location works">
              <p>{gpsError}</p>
            </StatusNotice>
          )}

          {locationMode === 'pin' && (
            <div className="space-y-2">
              <p className="text-xs text-slate-600">
                Tap anywhere on the map to set a transient pin. Only its ~100 m rounded coordinate will be stored if you publish.
              </p>
              <div
                ref={pinMapContainerRef}
                className="w-full h-56 rounded-xl border border-slate-200 overflow-hidden"
              />
              {transientCoords && (
                <p className="text-xs font-mono tabular-nums text-slate-700">
                  Public grid preview: {roundTo3Decimals(transientCoords.lat)}, {roundTo3Decimals(transientCoords.lng)} (~100 m approximate)
                </p>
              )}
            </div>
          )}

          {/* Verified Station Selector */}
          <div className="space-y-1.5">
            <label htmlFor="station-select" className="block text-sm font-medium text-slate-800">
              Nearest Verified Pune Metro Station (Optional)
            </label>
            <select
              id="station-select"
              value={selectedStationId}
              onChange={(e) => {
                setSelectedStationId(e.target.value);
                if (e.target.value && locationMode === 'none') {
                  setLocationMode('station');
                }
              }}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-700"
            >
              <option value="">Other / Unspecified station area</option>
              {stations.map((st) => (
                <option key={st.station_id} value={st.station_id}>
                  {st.station_name} — {st.line_name}
                </option>
              ))}
            </select>
            {nearestHint && <p className="text-xs text-slate-600">{nearestHint}</p>}
          </div>

          {/* Browser-only private location note */}
          <div className="space-y-1.5 pt-2 border-t border-slate-100">
            <label htmlFor="browser-note" className="block text-sm font-medium text-slate-800">
              Private Browser Note (Optional — stays in your browser only)
            </label>
            <textarea
              id="browser-note"
              rows={2}
              maxLength={180}
              value={browserNote}
              onChange={(e) => setBrowserNote(e.target.value)}
              placeholder="e.g., Outside exit gate towards main road (never enter names, phone numbers, house numbers, or vehicle plates)"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-700"
            />
            <p className="text-xs text-slate-500">
              This note stays strictly in browser memory. It is never sent to Gemini or stored on the server.
            </p>
          </div>

          {analyzeError && (
            <StatusNotice tone="danger" title="Gemini analysis could not complete">
              <p>{analyzeError}</p>
            </StatusNotice>
          )}

          <button
            type="button"
            disabled={!preparedImage || analyzing}
            onClick={() => void handleAnalyze()}
            className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 disabled:text-slate-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            {analyzing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Analyzing photograph with Gemini...</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>Analyze with Gemini</span>
              </>
            )}
          </button>
        </section>
      </div>

      {/* Local Session-only Needs Review Items */}
      {localNeedsReviewItems.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-2xl p-5 md:p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-slate-900">
              Local Session Needs Review ({localNeedsReviewItems.length})
            </h2>
            <p className="text-xs text-slate-600">
              Kept strictly in this browser session. Not saved to the database, not shown on the public map, and cannot generate a complaint.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {localNeedsReviewItems.map((item) => (
              <div
                key={item.local_id}
                className="border border-slate-200 rounded-xl p-4 flex gap-3 items-start bg-slate-50/60"
              >
                <img
                  src={item.preview_url}
                  alt="Local Needs Review thumbnail"
                  className="w-16 h-16 rounded-lg object-cover border border-slate-200 shrink-0"
                />
                <div className="flex-1 min-w-0 space-y-1">
                  <p className="text-sm font-semibold text-slate-900 truncate">
                    {ISSUE_CATEGORY_LABELS[item.analysis.issue_category]}
                  </p>
                  <p className="text-xs text-slate-600">
                    Local Needs Review · {item.station_name ?? 'Unspecified area'}
                  </p>
                  <div className="flex items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => onResumeNeedsReview(item)}
                      className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                    >
                      Re-open review
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveNeedsReview(item.local_id)}
                      className="text-xs font-medium text-slate-500 hover:text-red-700 cursor-pointer"
                    >
                      Discard
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
