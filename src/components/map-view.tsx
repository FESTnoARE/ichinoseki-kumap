"use client";

import { MapContainer, CircleMarker, Popup, TileLayer, ZoomControl, useMap } from "react-leaflet";
import { useEffect } from "react";
import { getLocationMarkerRadius, getLocationPrecisionLabel, type MappablePrecision } from "@/lib/sightings/location-precision";

type MapPoint = {
  id: string;
  summary: string;
  locality: string | null;
  coordinates: [number, number];
  sourceUrl: string | null;
  locationPrecision: MappablePrecision;
};

type Props = {
  center: [number, number];
  zoom: number;
  points: MapPoint[];
};

function FitMapToPoints({ points, fallbackCenter, fallbackZoom }: {
  points: MapPoint[];
  fallbackCenter: [number, number];
  fallbackZoom: number;
}) {
  const map = useMap();

  useEffect(() => {
    if (points.length === 1) {
      map.setView(points[0].coordinates, Math.min(fallbackZoom + 1, 14));
      return;
    }
    if (points.length > 1) {
      map.fitBounds(points.map((point) => point.coordinates), {
        padding: [28, 28],
        maxZoom: 14,
      });
      return;
    }
    map.setView(fallbackCenter, fallbackZoom);
  }, [map, points, fallbackCenter, fallbackZoom]);

  return null;
}

export default function MapView({ center, zoom, points }: Props) {
  return (
    <div className="map-canvas">
      <MapContainer key={center.join(",")} center={center} zoom={zoom} scrollWheelZoom zoomControl={false}>
        <FitMapToPoints points={points} fallbackCenter={center} fallbackZoom={zoom} />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {points.map((point) => (
          <CircleMarker key={point.id} center={point.coordinates} radius={getLocationMarkerRadius(point.locationPrecision)} pathOptions={{ color: "#ffffff", fillColor: "#b45309", fillOpacity: 0.28, weight: 2 }}>
            <Popup>
              <div className="map-popup">
                <strong>{point.summary}</strong>
                {point.locality && <p>{point.locality}</p>}
                <p>位置精度：{getLocationPrecisionLabel(point.locationPrecision)}</p>
                {point.sourceUrl && <a href={point.sourceUrl} target="_blank" rel="noreferrer">元の情報を確認 ↗</a>}
              </div>
            </Popup>
          </CircleMarker>
        ))}
        <ZoomControl position="bottomright" />
      </MapContainer>
      <div className="map-attribution-note">地図データ © OpenStreetMap contributors</div>
    </div>
  );
}
