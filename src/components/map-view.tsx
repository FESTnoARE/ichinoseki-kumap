"use client";

import { MapContainer, TileLayer, ZoomControl } from "react-leaflet";

type Props = { center: [number, number]; zoom: number };

export default function MapView({ center, zoom }: Props) {
  return (
    <div className="map-canvas">
      <MapContainer key={center.join(",")} center={center} zoom={zoom} scrollWheelZoom zoomControl={false}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <ZoomControl position="bottomright" />
      </MapContainer>
      <div className="map-attribution-note">地図データ © OpenStreetMap contributors</div>
    </div>
  );
}
