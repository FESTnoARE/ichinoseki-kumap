"use client";

import { MapContainer, CircleMarker, Popup, TileLayer, ZoomControl } from "react-leaflet";

type MapPoint = {
  id: string;
  summary: string;
  locality: string | null;
  coordinates: [number, number];
  sourceUrl: string | null;
};

type Props = {
  center: [number, number];
  zoom: number;
  points: MapPoint[];
};

export default function MapView({ center, zoom, points }: Props) {
  return (
    <div className="map-canvas">
      <MapContainer key={center.join(",")} center={center} zoom={zoom} scrollWheelZoom zoomControl={false}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {points.map((point) => (
          <CircleMarker key={point.id} center={point.coordinates} radius={8} pathOptions={{ color: "#ffffff", fillColor: "#b45309", fillOpacity: 0.95, weight: 2 }}>
            <Popup>
              <div className="map-popup">
                <strong>{point.summary}</strong>
                {point.locality && <p>{point.locality}</p>}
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
