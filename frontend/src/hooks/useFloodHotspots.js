import { useEffect, useState } from "react";
import api from "@/utils/api";
import { fetchLayer } from "@/utils/mapLayers";

const toFeature = (h) => ({
  type: "Feature",
  geometry: { type: "Point", coordinates: [h.longitude, h.latitude] },
  properties: {
    id: `imported_${h.hotspotId}`,
    slNo: h.hotspotId,
    location: h.location,
    zone: h.zone || "",
    vulnerabilityLevel: h.vulnerabilityLevel || "",
    vulnerabilityCode: (h.vulnerabilityLevel || "").charAt(0),
    vulnerabilityMeasure: h.vulnerabilityMeasure || "",
    remarks: h.remarks || "",
    lat: h.latitude,
    lng: h.longitude,
  },
});

/**
 * Flood hotspots from the `flood_hotspots` layer plus any an admin added
 * (`admin_flood_hotspots`, served by /api/flood-hotspots).
 * Waits for gba_corporations too, so hotspot → corporation lookups are exact.
 */
export const useFloodHotspots = () => {
  const [features, setFeatures] = useState([]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchLayer("flood_hotspots").catch(() => null),
      api.get("/flood-hotspots").then(({ data }) => data).catch(() => []),
      fetchLayer("gba_corporations").catch(() => null),
    ]).then(([layer, adminHotspots]) => {
      if (cancelled) return;
      const seeded = layer?.features || [];
      const admin = Array.isArray(adminHotspots) ? adminHotspots.map(toFeature) : [];
      setFeatures([...seeded, ...admin]);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return features;
};

export default useFloodHotspots;
