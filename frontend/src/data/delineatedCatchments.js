import { isPointInOrOnGeometry } from "@/utils/geoUtils";
import { fetchLayer } from "@/utils/mapLayers";

/**
 * Surveyed catchment polygons drawn only after a hotspot inside one is clicked.
 * Includes all delineated watersheds across Bangalore East Corporation as well as
 * the surveyed Borewell Road (Nallurhalli Micro Watershed) catchment.
 */
const toCatchment = (feature, index) => ({
  id: feature.properties?.id || `catchment_${index}`,
  name: feature.properties?.name || feature.properties?.shortName || `Catchment ${index + 1}`,
  shortName: feature.properties?.shortName || feature.properties?.name || `Catchment ${index + 1}`,
  zone: feature.properties?.zone || "",
  description: feature.properties?.description || "",
  area_km2: feature.properties?.area_km2 || null,
  area_ha: feature.properties?.area_ha || null,
  floodPointId: feature.properties?.floodPointId || null,
  associatedFloodPointIds: feature.properties?.associatedFloodPointIds || (feature.properties?.floodPointId ? [feature.properties.floodPointId] : []),
  floodPointLocation: feature.properties?.floodPointLocation || "",
  floodPointCoords: feature.properties?.floodPointCoords || null,
  remarks: feature.properties?.remarks || "",
  feature,
});

// Catchments come from the `watersheds` layer in the database (loaded once)
let catchmentsPromise = null;
const loadCatchments = () => {
  if (!catchmentsPromise) {
    catchmentsPromise = fetchLayer("watersheds")
      .then((geo) => (geo?.features || []).map(toCatchment))
      .catch(() => {
        catchmentsPromise = null; // retry on the next click
        return [];
      });
  }
  return catchmentsPromise;
};

/**
 * Finds the delineated catchment associated with a clicked flood hotspot or point.
 * Async: resolves to the catchment, or null.
 * Supports passing (lat, lng, hotspotInfo) or a single object ({ lat, lng, id, name, ... }).
 */
export const findCatchmentForPoint = async (latOrItem, lngMaybe, hotspotInfoMaybe) => {
  const DELINEATED_CATCHMENTS = await loadCatchments();
  let lat = null;
  let lng = null;
  let info = null;

  if (latOrItem && typeof latOrItem === "object") {
    lat = latOrItem.lat ?? latOrItem.latitude;
    lng = latOrItem.lng ?? latOrItem.longitude;
    info = latOrItem;
  } else {
    lat = latOrItem;
    lng = lngMaybe;
    info = hotspotInfoMaybe || null;
  }

  const targetId = info?.id || "";
  const locName = (info?.name || info?.location || "").trim().toLowerCase();

  // 1. Direct match by associated floodPointId or targetId
  if (targetId) {
    // Check if targetId is explicitly listed in associatedFloodPointIds
    const multiMatch = DELINEATED_CATCHMENTS.find((c) =>
      Array.isArray(c.associatedFloodPointIds) && c.associatedFloodPointIds.includes(targetId)
    );
    if (multiMatch) return multiMatch;

    const idMatch = DELINEATED_CATCHMENTS.find((c) => c.floodPointId === targetId);
    if (idMatch) return idMatch;
  }

  // 2. Direct match by location or name
  if (locName) {
    if (locName.includes("borewell") || locName.includes("nallurhalli") || locName.includes("nellurahalli")) {
      const bwCatchment = DELINEATED_CATCHMENTS.find((c) => c.id === "borewell_road_catchment");
      if (bwCatchment) return bwCatchment;
    }

    const nameMatch = DELINEATED_CATCHMENTS.find((c) => {
      const cLoc = (c.floodPointLocation || c.name || c.shortName || "").trim().toLowerCase();
      return cLoc && (cLoc === locName || cLoc.includes(locName) || locName.includes(cLoc));
    });
    if (nameMatch) return nameMatch;
  }

  if (lat == null || lng == null || Number.isNaN(Number(lat)) || Number.isNaN(Number(lng))) return null;

  const latNum = Number(lat);
  const lngNum = Number(lng);

  // 3. Proximity check for associated floodPointCoords (within 80m)
  for (const c of DELINEATED_CATCHMENTS) {
    if (Array.isArray(c.floodPointCoords) && c.floodPointCoords.length === 2) {
      const d = Math.hypot((lngNum - c.floodPointCoords[0]) * 108000, (latNum - c.floodPointCoords[1]) * 110500);
      if (d <= 80) return c;
    }
  }

  // 4. Match by spatial containment or boundary proximity (within 120m tolerance)
  // First check specific micro-catchments (excluding large baseline if point matches a specific surveyed hotspot)
  const geomMatch = DELINEATED_CATCHMENTS.find((catchment) =>
    isPointInOrOnGeometry(latNum, lngNum, catchment.feature?.geometry, 120)
  );
  if (geomMatch) return geomMatch;

  // 5. Broader proximity fallback (within 250m of flood point coords)
  let closest = null;
  let minD = 250;
  for (const c of DELINEATED_CATCHMENTS) {
    if (Array.isArray(c.floodPointCoords) && c.floodPointCoords.length === 2) {
      const d = Math.hypot((lngNum - c.floodPointCoords[0]) * 108000, (latNum - c.floodPointCoords[1]) * 110500);
      if (d < minD) {
        minD = d;
        closest = c;
      }
    }
  }

  return closest || null;
};
