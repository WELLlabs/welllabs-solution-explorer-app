import { useEffect, useState } from "react";
import api from "@/utils/api";

/**
 * Map layers live in MongoDB (one collection per layer, seeded by
 * backend/scripts/seedLayers.js) and are served as GeoJSON by GET /api/layers/:name.
 *
 * Names: flood_hotspots, flood_risk_map, gba_wards, gba_corporations,
 *        bengaluru_assembly, watersheds, subcatchments, valleys
 *
 * Each layer is fetched once per page load and shared by every caller.
 */
const requests = new Map(); // name → Promise<FeatureCollection>
const loaded = new Map(); // name → FeatureCollection, once it has arrived

export const fetchLayer = (name) => {
  if (!requests.has(name)) {
    const request = api
      .get(`/layers/${name}`)
      .then(({ data }) => {
        loaded.set(name, data);
        const count = data?.features?.length || 0;
        // Visible in the browser console: confirms the layer came from the database
        if (count > 0) {
          console.log(
            `%c[map-layers] ✅ ${name}: ${count} features from the database`,
            "color:#347745;font-weight:bold;",
          );
        } else {
          console.warn(`[map-layers] ⚠️ ${name}: 0 features. Seed this database with "npm run seed:layers".`);
        }
        return data;
      })
      .catch((err) => {
        requests.delete(name); // allow a retry later
        console.error(`Failed to load map layer "${name}":`, err.message);
        throw err;
      });
    requests.set(name, request);
  }
  return requests.get(name);
};

/** The layer if it has already arrived, otherwise null. */
export const getLoadedLayer = (name) => loaded.get(name) || null;

/** React hook: the layer's FeatureCollection, or null while it loads (or if it failed). */
export const useMapLayer = (name) => {
  const [layer, setLayer] = useState(() => getLoadedLayer(name));

  useEffect(() => {
    let cancelled = false;
    fetchLayer(name)
      .then((data) => {
        if (!cancelled) setLayer(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [name]);

  return layer;
};
