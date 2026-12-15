import { useEffect } from "react";
import L from "leaflet";
import { fetchLayer, getLoadedLayer } from "@/utils/mapLayers";
import { getCorporationForPoint, isPointInGeometry } from "@/utils/geoUtils";

export const useBoundaryLayers = ({
  mapRef,
  corpBrowseLayerRef,
  floodHazardLayerRef,
  floodingHotspotsLayerRef,
  hotspotMarkersMapRef,
  showNewFloodRisk,
  showFloodingHotspots,
  browseByCorporations,
  selectedCorpRegions,
  browseByHotspots,
  selectedHotspotRegions,
  corpProjectCounts,
  corpFloodCounts,
  setLoadingFloodHazard,
  setLoadingFloodingHotspots,
  setSelectedItem,
  appliedFundFilters,
  floodHotspotFeatures,
}) => {
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const getFloodHazardStyle = (floodMean) => {
      if (floodMean === null || floodMean === undefined || isNaN(floodMean)) {
        return {
          color: "#94a3b8",
          fillColor: "#cbd5e1",
          fillOpacity: 0.35,
          level: "Unrated",
          range: "N/A",
          badgeColor: "#475569",
          badgeBg: "#f1f5f9",
        };
      }
      // 1. Red: 0.543 - 0.667 (Very High)
      if (floodMean >= 0.543) {
        return {
          color: "#b91c1c",
          fillColor: "#ef4444",
          fillOpacity: 0.5,
          level: "Very High Hazard",
          range: "0.543 – 0.667",
          badgeColor: "#991b1b",
          badgeBg: "#fee2e2",
        };
      }
      // 2. Orange: 0.497 - 0.543 (High)
      if (floodMean >= 0.497) {
        return {
          color: "#c2410c",
          fillColor: "#f97316",
          fillOpacity: 0.45,
          level: "High Hazard",
          range: "0.497 – 0.543",
          badgeColor: "#c2410c",
          badgeBg: "#ffedd5",
        };
      }
      // 3. Light Yellow: 0.456 - 0.497 (Moderate)
      if (floodMean >= 0.456) {
        return {
          color: "#ca8a04",
          fillColor: "#fde047",
          fillOpacity: 0.42,
          level: "Moderate Hazard",
          range: "0.456 – 0.497",
          badgeColor: "#854d0e",
          badgeBg: "#fef9c3",
        };
      }
      // 4. Light Green: 0.416 - 0.456 (Low)
      if (floodMean >= 0.416) {
        return {
          color: "#4d7c0f",
          fillColor: "#84cc16",
          fillOpacity: 0.38,
          level: "Low Hazard",
          range: "0.416 – 0.456",
          badgeColor: "#3f6212",
          badgeBg: "#ecfccb",
        };
      }
      // 5. Green: 0.000 - 0.416 (Very Low)
      return {
        color: "#14532d",
        fillColor: "#16a34a",
        fillOpacity: 0.34,
        level: "Very Low Hazard",
        range: "0.000 – 0.416",
        badgeColor: "#14532d",
        badgeBg: "#dcfce7",
      };
    };

    // Flood risk grid: one coloured cell per feature, coloured by its flood index
    const addFloodHazardLayer = (data, layerRef) => {
      if (layerRef.current) return;

      const layer = L.geoJSON(data, {
        pane: "catchmentsPane",
        smoothFactor: 0,
        style: (feature) => {
          const hazard = getFloodHazardStyle(feature?.properties?._Floodmean);
          return {
            color: hazard.color,
            weight: 1.0,
            opacity: 0.55, // lighter cell borders so the grid doesn't dominate the map
            fillColor: hazard.fillColor,
            fillOpacity: hazard.fillOpacity,
          };
        },
        onEachFeature: (feature, leafletLayer) => {
          const props = feature.properties || {};
          let popupContent = "";

          const floodMean = props._Floodmean;
          const hazard = getFloodHazardStyle(floodMean);

          const corpsList =
            props.corporations && props.corporations.length > 0
              ? props.corporations.join(", ")
              : props.corporations_str || props.corporation || "BBMP";

          const wardsList =
            props.wards && props.wards.length > 0
              ? props.wards.join(", ")
              : props.wards_str || props.wardName || "N/A";

          popupContent = `
            <div class="font-sans min-w-[220px] max-w-[280px] bg-white text-slate-800 text-left">
              <div style="background-color: ${hazard.fillColor};" class="px-3.5 py-2.5 pr-8 border-b border-black/10">
                <h4 class="m-0 text-sm font-black text-black tracking-tight leading-tight">Flood Hazard Index</h4>
              </div>
              <div class="p-3 flex flex-col gap-2 text-xs leading-normal">
                <div class="flex flex-col gap-0.5">
                  <span class="text-[10px] font-bold text-slate-600 uppercase tracking-wider">Corporation Name:</span>
                  <span class="font-bold text-slate-900 text-[11.5px]">${corpsList}</span>
                </div>
                <div class="flex flex-col gap-0.5">
                  <span class="text-[10px] font-bold text-slate-600 uppercase tracking-wider">Ward Name:</span>
                  <span class="font-semibold text-slate-800 text-[11.5px]">${wardsList}</span>
                </div>
                <div class="flex items-center justify-between pt-1.5 border-t border-slate-100">
                  <span class="font-semibold text-slate-600">Flood Index:</span>
                  <strong class="font-bold text-slate-900 text-xs">${typeof floodMean === "number" ? floodMean.toFixed(3) : "—"}</strong>
                </div>
                <div class="flex items-center justify-between pt-1 border-t border-slate-100">
                  <span class="font-semibold text-slate-600">Hazard Class:</span>
                  <span style="background-color: ${hazard.fillColor}25; color: ${hazard.color}; border: 1px solid ${hazard.color}50;" class="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md">
                    ${hazard.level}
                  </span>
                </div>
              </div>
            </div>
          `;

          leafletLayer.bindPopup(popupContent, {
            className: "flood-hazard-popup-container",
            closeButton: true,
          });

          leafletLayer.on("popupopen", (e) => {
            const popupEl = e.popup.getElement();
            if (popupEl) {
              const wrapper = popupEl.querySelector(
                ".leaflet-popup-content-wrapper",
              );
              const content = popupEl.querySelector(".leaflet-popup-content");
              const tip = popupEl.querySelector(".leaflet-popup-tip");
              const closeBtn = popupEl.querySelector(
                ".leaflet-popup-close-button",
              );

              if (wrapper) {
                wrapper.className +=
                  " !p-0 !rounded-xl !overflow-hidden !shadow-2xl !bg-white";
                wrapper.style.border = "1px solid rgba(0,0,0,0.1)";
              }
              if (content) {
                content.className += " !m-0 !leading-relaxed";
              }
              if (tip) {
                tip.className += " !bg-white";
              }
              if (closeBtn) {
                closeBtn.className +=
                  " !text-black !top-2 !right-2.5 !font-black !text-base !p-0 !w-5 !h-5 !flex !items-center !justify-center hover:!opacity-70";
              }
            }
          });

          leafletLayer.on("mouseover", () => {
            leafletLayer.setStyle({ fillOpacity: 0.85, weight: 1.0 });
          });

          leafletLayer.on("mouseout", () => {
            const hazard = getFloodHazardStyle(feature?.properties?._Floodmean);
            leafletLayer.setStyle({ fillOpacity: hazard.fillOpacity, weight: 1.0 });
          });
        },
      }).addTo(map);

      layerRef.current = layer;

      // Fit map boundaries automatically
      try {
        const bounds = layer.getBounds();
        if (bounds.isValid()) {
          map.flyToBounds(bounds, {
            padding: [40, 40],
            animate: true,
            duration: 1.2,
          });
        }
      } catch (e) {
        console.warn("Could not zoom to layer bounds:", e);
      }
    };

    // Flood Risk Map (flood_risk_map layer from the database)
    if (showNewFloodRisk) {
      if (!floodHazardLayerRef.current) {
        setLoadingFloodHazard(true);
        fetchLayer("flood_risk_map")
          .then((geo) => {
            addFloodHazardLayer(geo, floodHazardLayerRef);
            setLoadingFloodHazard(false);
          })
          .catch((err) => {
            console.error("Failed to load Flood Hazard Map layer:", err);
            setLoadingFloodHazard(false);
          });
      }
    } else {
      if (floodHazardLayerRef.current) {
        map.removeLayer(floodHazardLayerRef.current);
        floodHazardLayerRef.current = null;
      }
    }

    // Corporation boundaries for Browse by corporations or Browse by flood hotspots
    if (browseByCorporations || browseByHotspots) {
      if (corpBrowseLayerRef.current) {
        map.removeLayer(corpBrowseLayerRef.current);
        corpBrowseLayerRef.current = null;
      }

      const activeRegions = new Set();
      if (browseByCorporations) {
        Object.entries(selectedCorpRegions).forEach(([r, active]) => {
          if (active) activeRegions.add(r);
        });
      }
      if (browseByHotspots) {
        Object.entries(selectedHotspotRegions).forEach(([r, active]) => {
          if (active) activeRegions.add(r);
        });
      }

      // Loaded on page load by DataLayersView (sites / projects wait for it)
      const filteredFeatures = (getLoadedLayer("gba_corporations")?.features || []).filter((f) =>
        activeRegions.has(f.properties?.name)
      );

      if (filteredFeatures.length > 0) {
        const corpColors = {
          East: "#2563eb",
          West: "#059669",
          North: "#7c3aed",
          South: "#ea580c",
          Central: "#db2777",
        };

        const corpLayer = L.geoJSON(
          { type: "FeatureCollection", features: filteredFeatures },
          {
            pane: "corporationsPane",
            style: (feature) => {
              const name = feature?.properties?.name || "";
              const c = corpColors[name] || "#2563eb";
              return {
                color: c,
                weight: 2.2,
                opacity: 0.9,
                fillColor: c,
                fillOpacity: 0.28,
              };
            },
            onEachFeature: (feature, layer) => {
              const name = feature.properties?.name || "Corporation";
              const c = corpColors[name] || "#2563eb";
              const pCount = corpProjectCounts[name] || 0;
              const fCount = corpFloodCounts[name] || 0;
              layer.bindPopup(`
                <div style="font-family: system-ui, -apple-system, sans-serif; text-align: left; padding: 6px; min-width: 200px;">
                  <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 5px;">
                    <span style="font-size: 8.5px; font-weight: 800; letter-spacing: 0.5px; padding: 2px 6px; border-radius: 4px; background: ${c}18; color: ${c}; text-transform: uppercase;">
                      GBA CORPORATION
                    </span>
                    <span style="display: inline-block; width: 10px; height: 10px; border-radius: 50%; background: ${c}; border: 1.5px solid #fff; box-shadow: 0 1px 3px rgba(0,0,0,0.3);"></span>
                  </div>
                  <h4 style="margin: 0; font-size: 14px; font-weight: 800; color: #0f172a;">
                    ${name} Zone
                  </h4>
                  <p style="margin: 4px 0 8px 0; font-size: 11px; color: #64748b;">
                    Greater Bengaluru Authority Region
                  </p>
                  <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 6px 8px; margin-bottom: 6px;">
                    <div>
                      <span style="font-size: 9px; color: #64748b; font-weight: 600; text-transform: uppercase; display: block;">Projects</span>
                      <strong style="font-size: 13.5px; color: #2563eb;">${pCount}</strong>
                    </div>
                    <div>
                      <span style="font-size: 9px; color: #64748b; font-weight: 600; text-transform: uppercase; display: block;">Flood Spots</span>
                      <strong style="font-size: 13.5px; color: #ea580c;">${fCount}</strong>
                    </div>
                  </div>
                  <span style="font-size: 9.5px; color: #94a3b8; display: block; font-weight: 600;">Click on map markers to view specific project details</span>
                </div>
              `);

              layer.on({
                click: () => {
                  setSelectedItem({
                    isCorporation: true,
                    name: `${name} Corporation`,
                    zoneName: name,
                    color: c,
                    projectsCount: pCount,
                    floodCount: fCount,
                    regionId: feature.properties?.id || "",
                  });
                },
                mouseover: (e) => {
                  const l = e.target;
                  l.setStyle({
                    weight: 3.5,
                    fillOpacity: 0.38,
                  });
                },
                mouseout: (e) => {
                  corpLayer.resetStyle(e.target);
                },
              });
            },
          }
        );
        corpLayer.addTo(map);
        corpBrowseLayerRef.current = corpLayer;
      }
    } else {
      if (corpBrowseLayerRef.current) {
        map.removeLayer(corpBrowseLayerRef.current);
        corpBrowseLayerRef.current = null;
      }
    }

    // Layer 9: Flooding Hotspot points. The catchment polygon is drawn later, only for a clicked hotspot.
    if (showFloodingHotspots || browseByHotspots) {
      if (floodingHotspotsLayerRef.current) {
        map.removeLayer(floodingHotspotsLayerRef.current);
        floodingHotspotsLayerRef.current = null;
      }

      setLoadingFloodingHotspots(true);
      const pointsGroup = L.layerGroup();

      try {
        // Render Flood Hotspot Points
        const featuresToRender = (floodHotspotFeatures || []).filter((feat) => {
          const props = feat.properties || {};
          const lat = props.lat;
          const lng = props.lng;
          if (!lat || !lng || isNaN(lat) || isNaN(lng)) return false;

          // If a specific ward was selected in questionnaire, only show hotspots inside that ward
          if (appliedFundFilters?.selectedArea?.type === "ward") {
            const targetWard = appliedFundFilters.selectedArea;
            const targetFeature = targetWard.feature;
            if (targetFeature?.geometry) {
              return isPointInGeometry(lat, lng, targetFeature.geometry);
            }
            return true;
          }

          // If questionnaire filter is active with corporations, only show hotspots within selected corporations
          if (appliedFundFilters?.selectedCorps && appliedFundFilters.selectedCorps.length > 0 && appliedFundFilters.selectedCorps.length < 5) {
            const corp = getCorporationForPoint(lat, lng, props.zone || "");
            return appliedFundFilters.selectedCorps.includes(corp);
          }

          // If top layer is enabled, show all hotspots (do not care about region)
          if (showFloodingHotspots) return true;

          // Otherwise, filter by selectedHotspotRegions
          if (browseByHotspots) {
            const corp = getCorporationForPoint(lat, lng, props.zone || "");
            return !!selectedHotspotRegions[corp];
          }

          return false;
        });

        hotspotMarkersMapRef.current = {};

        featuresToRender.forEach((feat) => {
          const props = feat.properties || {};
          const lat = props.lat;
          const lng = props.lng;
          if (!lat || !lng || isNaN(lat) || isNaN(lng)) return;

          const isHigh =
            props.vulnerabilityLevel === "High" ||
            props.vulnerabilityCode === "H";
          const color = isHigh ? "#ef4444" : "#f59e0b";
          const fillColor = isHigh ? "#dc2626" : "#ea580c";
          const badgeBg = isHigh ? "#fee2e2" : "#fef3c7";
          const badgeColor = isHigh ? "#991b1b" : "#92400e";

          const marker = L.circleMarker([lat, lng], {
            pane: "hotspotsPane",
            radius: isHigh ? 9 : 7.5,
            fillColor: fillColor,
            color: "#ffffff",
            weight: 2.5,
            opacity: 1.0,
            fillOpacity: 0.95,
          });

          marker.on("click", () => {
            setSelectedItem({
              isHotspot: true,
              id: props.id || props.location,
              name: props.location || "Unnamed Hotspot",
              location: props.location,
              zone: props.zone || "N/A",
              vulnerabilityLevel:
                props.vulnerabilityLevel ||
                (isHigh ? "High" : "Moderate"),
              vulnerabilityCode: props.vulnerabilityCode || (isHigh ? "H" : "M"),
              vulnerabilityMeasure: props.vulnerabilityMeasure || "",
              remarks: props.remarks || "",
              reducedLevel: props.reducedLevel || "",
              lat,
              lng,
              corp: getCorporationForPoint(lat, lng, props.zone || ""),
            });
            map.setView([lat, lng], 14);
          });

          marker.on("mouseover", () => {
            marker.setStyle({
              radius: isHigh ? 11 : 9.5,
              weight: 3.5,
            });
          });
          marker.on("mouseout", () => {
            marker.setStyle({
              radius: isHigh ? 9 : 7.5,
              weight: 2.5,
            });
          });

          const popupHtml = `
            <div style="display: flex; flex-direction: column; text-align: left; padding: 4px; font-family: system-ui, -apple-system, sans-serif; min-width: 220px; max-width: 280px;">
              <span style="font-size: 8.5px; font-weight: 800; letter-spacing: 0.5px; padding: 3px 6px; border-radius: 4px; align-self: flex-start; margin-bottom: 6px; text-transform: uppercase; background-color: ${badgeBg}; color: ${badgeColor};">
                ${isHigh ? "🚨 HIGH VULNERABILITY" : "⚠️ MODERATE VULNERABILITY"}
              </span>
              <h4 style="margin: 0 0 4px 0; font-size: 13.5px; font-weight: 750; color: #0f172a; line-height: 1.3;">
                ${props.location || "Unnamed Hotspot"}
              </h4>
              <p style="margin: 2px 0 0 0; font-size: 11px; color: #64748b;">
                🏢 Zone: <strong style="color: #334155;">${props.zone || "N/A"}</strong>
              </p>
              ${props.remarks
              ? `
                <div style="margin: 6px 0 0 0; font-size: 11px; color: #475569; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 6px 8px;">
                  <strong>Remarks / Status:</strong><br/>
                  <span style="color: #64748b;">${props.remarks}</span>
                </div>
              `
              : ""
            }
              ${props.vulnerabilityMeasure
              ? `
                <p style="margin: 4px 0 0 0; font-size: 10.5px; color: #64748b;">
                  📏 Measure: <strong>${props.vulnerabilityMeasure}</strong>
                </p>
              `
              : ""
            }
              ${props.reducedLevel
              ? `
                <p style="margin: 2px 0 0 0; font-size: 10.5px; color: #64748b;">
                  📐 Reduced Level (RL): <strong>${props.reducedLevel} m</strong>
                </p>
              `
              : ""
            }
              <p style="margin: 6px 0 0 0; font-size: 9.5px; color: #94a3b8; border-top: 1px dashed #e2e8f0; padding-top: 4px;">
                📍 Lat: ${lat.toFixed(5)}°, Lng: ${lng.toFixed(5)}°
              </p>
            </div>
          `;

          marker.bindPopup(popupHtml);
          marker.addTo(pointsGroup);

          if (props.id) {
            hotspotMarkersMapRef.current[props.id] = marker;
          }
          if (props.location) {
            hotspotMarkersMapRef.current[props.location] = marker;
          }
        });

        pointsGroup.addTo(map);
        floodingHotspotsLayerRef.current = pointsGroup;
        setLoadingFloodingHotspots(false);
        if (mapRef.current) {
          mapRef.current.invalidateSize({ pan: false });
        }
      } catch (err) {
        console.error("Failed to load Flooding Hotspots layer:", err);
        setLoadingFloodingHotspots(false);
      }
    } else {
      if (floodingHotspotsLayerRef.current) {
        map.removeLayer(floodingHotspotsLayerRef.current);
        floodingHotspotsLayerRef.current = null;
      }
    }
  }, [
    showNewFloodRisk,
    showFloodingHotspots,
    browseByCorporations,
    selectedCorpRegions,
    browseByHotspots,
    selectedHotspotRegions,
    appliedFundFilters,
    floodHotspotFeatures,
  ]);
};

export default useBoundaryLayers;
