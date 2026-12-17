import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Link } from "react-router-dom";  
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

maplibregl.setWorkerUrl(workerUrl);

import {
  Search,
  X,
  MapPin,
  Navigation,
  LocateFixed,
  Play,
  Square,
  AlertTriangle,
  ShieldCheck,
  ShieldAlert,
  Clock,
  Route as RouteIcon,
  Layers,
  Crosshair,
  RefreshCw,
  User,
} from "lucide-react";

import "../../style/style.css";

// ============================================================
// API CONFIGURATION
// ============================================================

const API_URL =
  import.meta.env.VITE_API_URL || "";

// ============================================================
// MAP CONFIGURATION
// ============================================================

const MAP_STYLE =
  "https://tiles.openfreemap.org/styles/liberty";

const BRIGHT_MAP_STYLE =
  "https://tiles.openfreemap.org/styles/bright";

const NOMINATIM_URL =
  "https://nominatim.openstreetmap.org/search";

const OSRM_URL =
  "https://router.project-osrm.org/route/v1";

// ============================================================
// DEFAULT LOCATION
// ============================================================

const DEFAULT_LOCATION = {
  lat: 19.076,
  lng: 72.8777,
};

// ============================================================
// CONVERT VALUE TO BOOLEAN
// ============================================================

function toBoolean(value) {
  return (
    value === true ||
    value === 1 ||
    value === "1" ||
    value === "true"
  );
}

// ============================================================
// USER ID
// ============================================================

function getStoredUserId() {
  const keys = [
    "userId",
    "user_id",
    "loggedInUser",
    "user",
  ];

  for (const key of keys) {
    const value =
      localStorage.getItem(key);

    if (!value) {
      continue;
    }

    try {
      const parsed =
        JSON.parse(value);

      if (
        typeof parsed === "string"
      ) {
        return parsed;
      }

      if (parsed?.id) {
        return parsed.id;
      }

      if (parsed?.userId) {
        return parsed.userId;
      }

      if (parsed?.user_id) {
        return parsed.user_id;
      }
    } catch {
      return value;
    }
  }

  return null;
}

// ============================================================
// FORMAT DISTANCE
// ============================================================

function formatDistance(meters) {
  if (
    meters === null ||
    meters === undefined ||
    !Number.isFinite(meters)
  ) {
    return "--";
  }

  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }

  return `${(
    meters / 1000
  ).toFixed(2)} km`;
}

// ============================================================
// FORMAT TIME
// ============================================================

function formatDuration(seconds) {
  if (
    seconds === null ||
    seconds === undefined ||
    !Number.isFinite(seconds)
  ) {
    return "--";
  }

  const minutes =
    Math.round(seconds / 60);

  if (minutes < 1) {
    return "Less than 1 min";
  }

  if (minutes < 60) {
    return `${minutes} min`;
  }

  const hours =
    Math.floor(minutes / 60);

  const remainingMinutes =
    minutes % 60;

  if (remainingMinutes === 0) {
    return `${hours} hr`;
  }

  return `${hours} hr ${remainingMinutes} min`;
}

// ============================================================
// CALCULATE RISK
// ============================================================

function calculateRisk(accuracy) {
  if (
    accuracy === null ||
    accuracy === undefined ||
    !Number.isFinite(accuracy)
  ) {
    return 12;
  }

  if (accuracy > 100) {
    return 35;
  }

  if (accuracy > 50) {
    return 30;
  }

  if (accuracy > 30) {
    return 22;
  }

  if (accuracy > 15) {
    return 16;
  }

  return 12;
}

// ============================================================
// CREATE GEO-FENCE CIRCLE
// ============================================================

function createGeofenceCircle(
  latitude,
  longitude,
  radius
) {
  const earthRadius = 6371000;

  const centerLat =
    (latitude * Math.PI) / 180;

  const centerLon =
    (longitude * Math.PI) / 180;

  const angularDistance =
    radius / earthRadius;

  const points = 128;

  const coordinates = [];

  for (
    let i = 0;
    i <= points;
    i++
  ) {
    const bearing =
      (i / points) * 2 * Math.PI;

    const circleLat =
      Math.asin(
        Math.sin(centerLat) *
          Math.cos(
            angularDistance
          ) +
          Math.cos(centerLat) *
            Math.sin(
              angularDistance
            ) *
            Math.cos(bearing)
      );

    const circleLon =
      centerLon +
      Math.atan2(
        Math.sin(bearing) *
          Math.sin(
            angularDistance
          ) *
          Math.cos(centerLat),
        Math.cos(
          angularDistance
        ) -
          Math.sin(centerLat) *
            Math.sin(circleLat)
      );

    coordinates.push([
      (circleLon * 180) / Math.PI,
      (circleLat * 180) / Math.PI,
    ]);
  }

  return coordinates;
}

// ============================================================
// MAIN COMPONENT
// ============================================================

export default function Map() {

  // ==========================================================
  // MAP REFS
  // ==========================================================

  const mapContainerRef =
    useRef(null);

  const mapRef =
    useRef(null);

  const userMarkerRef =
    useRef(null);

  const destinationMarkerRef =
    useRef(null);

  // ==========================================================
  // GPS REFS
  // ==========================================================

  const watchIdRef =
    useRef(null);

  const heartbeatRef =
    useRef(null);

  const userLocationRef =
    useRef(DEFAULT_LOCATION);

  const lastAcceptedLocationRef =
    useRef(null);

  const lastAcceptedAccuracyRef =
    useRef(Infinity);

  const lastLocationTimeRef =
    useRef(0);

  // ==========================================================
  // DESTINATION / ROUTE REFS
  // ==========================================================

  const destinationRef =
    useRef(null);

  const routeCoordinatesRef =
    useRef([]);

  // ==========================================================
  // FOLLOW LOCATION REF
  // ==========================================================

  const followLocationRef =
    useRef(true);

  // ==========================================================
  // GEO-FENCE REF
  // ==========================================================

  const geofencesRef =
    useRef([]);

  // ==========================================================
  // STATE
  // ==========================================================

  const [mapReady, setMapReady] =
    useState(false);

  const [userLocation, setUserLocation] =
    useState(null);

  const [accuracy, setAccuracy] =
    useState(null);

  const [searchText, setSearchText] =
    useState("");

  const [searchResults, setSearchResults] =
    useState([]);

  const [searching, setSearching] =
    useState(false);

  const [showSearchResults, setShowSearchResults] =
    useState(false);

  const [destination, setDestination] =
    useState(null);

  const [tourStarted, setTourStarted] =
    useState(false);

  const [tracking, setTracking] =
    useState(false);

  const [followLocation, setFollowLocation] =
    useState(true);

  const [risk, setRisk] =
    useState(12);
  const [activeRiskZone, setActiveRiskZone] = useState(null);
  const [isRiskAlertOpen, setIsRiskAlertOpen] = useState(false);
  const previousRiskZoneRef = useRef(null);
  const [distance, setDistance] =
    useState(null);

  const [duration, setDuration] =
    useState(null);

  const [routeLoading, setRouteLoading] =
    useState(false);

  const [message, setMessage] =
    useState("");

  const [routeError, setRouteError] =
    useState("");

  const [sosLoading, setSosLoading] =
    useState(false);

  const [showLayers, setShowLayers] =
    useState(false);

  const [mapStyleMode, setMapStyleMode] =
    useState("standard");

  // ==========================================================
  // GEO-FENCE STATE
  // ==========================================================

  const [geofences, setGeofences] =
    useState([]);

  const [selectedGeofence, setSelectedGeofence] =
    useState(null);

  const [geofenceLoading, setGeofenceLoading] =
    useState(false);

  // ==========================================================
  // KEEP GEO-FENCE REF UPDATED
  // ==========================================================

  useEffect(() => {
    geofencesRef.current =
      geofences;
  }, [geofences]);

  // ==========================================================
  // KEEP FOLLOW REF UPDATED
  // ==========================================================

  useEffect(() => {
    followLocationRef.current =
      followLocation;
  }, [followLocation]);

  // ==========================================================
  // GPS VALIDATION
  // ==========================================================

  const isReliableGPSPosition =
    useCallback((position) => {
      if (!position?.coords) {
        return false;
      }

      const {
        latitude,
        longitude,
        accuracy,
      } = position.coords;

      if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude)
      ) {
        return false;
      }

      if (!Number.isFinite(accuracy)) {
        return false;
      }

      if (accuracy > 100) {
        console.warn(
          `GPS accuracy is currently poor: ±${Math.round(
            accuracy
          )} m`
        );
      }

      return true;
    }, []);

  // ==========================================================
  // DISTANCE BETWEEN GPS POINTS
  // ==========================================================

  const calculateDistanceBetweenPoints =
    useCallback(
      (point1, point2) => {
        const earthRadius =
          6371000;

        const lat1 =
          (point1.lat * Math.PI) /
          180;

        const lat2 =
          (point2.lat * Math.PI) /
          180;

        const deltaLat =
          ((point2.lat -
            point1.lat) *
            Math.PI) /
          180;

        const deltaLng =
          ((point2.lng -
            point1.lng) *
            Math.PI) /
          180;

        const a =
          Math.sin(
            deltaLat / 2
          ) **
            2 +
          Math.cos(lat1) *
            Math.cos(lat2) *
            Math.sin(
              deltaLng / 2
            ) **
            2;

        const c =
          2 *
          Math.atan2(
            Math.sqrt(a),
            Math.sqrt(1 - a)
          );

        return earthRadius * c;
      },
      []
    );
const getRiskZoneAtLocation = useCallback(
  (location) => {
    if (!location) return null;

    return geofencesRef.current.find((fence) => {
      if (
        String(fence.status || "ACTIVE").toUpperCase() !==
        "ACTIVE"
      ) {
        return false;
      }

      const latitude = Number(fence.latitude);
      const longitude = Number(fence.longitude);
      const radius = Number(fence.radius);

      if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        !Number.isFinite(radius) ||
        radius <= 0
      ) {
        return false;
      }

      const riskLevel = String(
        fence.riskLevel || fence.risk_level || ""
      ).toUpperCase();

      const zoneType = String(
        fence.zoneType || fence.zone_type || ""
      ).toUpperCase();

      const isDangerZone =
        ["HIGH", "CRITICAL"].includes(riskLevel) ||
        ["HIGH", "CRITICAL"].includes(zoneType);

      if (!isDangerZone) return false;

      const distance = calculateDistanceBetweenPoints(
        location,
        { lat: latitude, lng: longitude }
      );

      return distance <= radius;
    }) || null;
  },
  [calculateDistanceBetweenPoints]
);
  // ==========================================================
  // PREVENT GPS JUMPS
  // ==========================================================

  const isLocationJumpReasonable =
    useCallback(
      (
        location,
        currentAccuracy
      ) => {
        const previous =
          lastAcceptedLocationRef.current;

        if (!previous) {
          return true;
        }

        const distance =
          calculateDistanceBetweenPoints(
            previous,
            location
          );

        const now =
          Date.now();

        const previousTime =
          lastLocationTimeRef.current ||
          now;

        const elapsedSeconds =
          Math.max(
            (now - previousTime) /
              1000,
            1
          );

        const maximumReasonableSpeed =
          70;

        const maximumExpectedDistance =
          maximumReasonableSpeed *
            elapsedSeconds +
          currentAccuracy * 2;

        if (
          distance >
          maximumExpectedDistance
        ) {
          console.warn(
            "Ignoring GPS jump:",
            {
              distance,
              maximumExpectedDistance,
              accuracy:
                currentAccuracy,
            }
          );

          return false;
        }

        return true;
      },
      [
        calculateDistanceBetweenPoints,
      ]
    );

  // ==========================================================
  // CREATE USER MARKER
  // ==========================================================

  const createUserMarker =
    useCallback(() => {
      if (!mapRef.current) {
        return;
      }

      const map =
        mapRef.current;

      const location =
        userLocationRef.current;

      const lngLat = [
        location.lng,
        location.lat,
      ];

      if (
        userMarkerRef.current
      ) {
        userMarkerRef.current.remove();

        userMarkerRef.current =
          null;
      }

      const element =
        document.createElement(
          "div"
        );

      element.className =
        "toursafe-current-marker";

      element.innerHTML = `
        <div class="toursafe-current-marker-pulse"></div>

        <div class="toursafe-current-marker-ring">
          <div class="toursafe-current-marker-dot"></div>
        </div>
      `;

      userMarkerRef.current =
        new maplibregl.Marker({
          element,
          anchor: "center",
        })
          .setLngLat(lngLat)
          .addTo(map);

      if (
        map.getLayer(
          "user-accuracy-fill"
        )
      ) {
        map.removeLayer(
          "user-accuracy-fill"
        );
      }

      if (
        map.getLayer(
          "user-accuracy-line"
        )
      ) {
        map.removeLayer(
          "user-accuracy-line"
        );
      }

      if (
        map.getSource(
          "user-accuracy"
        )
      ) {
        map.removeSource(
          "user-accuracy"
        );
      }

      const currentAccuracy =
        accuracy;

      if (
        !currentAccuracy ||
        currentAccuracy <= 0
      ) {
        return;
      }

      const radius =
        Math.min(
          Math.max(
            currentAccuracy,
            10
          ),
          500
        );

      const circlePoints =
        [];

      const earthRadius =
        6371000;

      const lat =
        (location.lat *
          Math.PI) /
        180;

      const lng =
        (location.lng *
          Math.PI) /
        180;

      for (
        let i = 0;
        i < 64;
        i++
      ) {
        const angle =
          (i / 64) *
          2 *
          Math.PI;

        const dx =
          radius *
          Math.cos(angle);

        const dy =
          radius *
          Math.sin(angle);

        const newLat =
          lat +
          dy / earthRadius;

        const newLng =
          lng +
          dx /
            (earthRadius *
              Math.cos(lat));

        circlePoints.push([
          (newLng * 180) /
            Math.PI,

          (newLat * 180) /
            Math.PI,
        ]);
      }

      circlePoints.push(
        circlePoints[0]
      );

      map.addSource(
        "user-accuracy",
        {
          type: "geojson",

          data: {
            type: "Feature",

            geometry: {
              type: "Polygon",

              coordinates: [
                circlePoints,
              ],
            },
          },
        }
      );

      map.addLayer({
        id: "user-accuracy-fill",

        type: "fill",

        source:
          "user-accuracy",

        paint: {
          "fill-color":
            "#0f766e",

          "fill-opacity":
            0.08,
        },
      });

      map.addLayer({
        id: "user-accuracy-line",

        type: "line",

        source:
          "user-accuracy",

        paint: {
          "line-color":
            "#0f766e",

          "line-width": 1.5,

          "line-opacity": 0.35,
        },
      });
    }, [accuracy]);

  // ==========================================================
  // UPDATE USER MARKER
  // ==========================================================

  const updateUserMarker =
    useCallback(() => {
      if (!mapRef.current) {
        return;
      }

      if (
        !userMarkerRef.current
      ) {
        createUserMarker();
        return;
      }

      userMarkerRef.current.setLngLat(
        [
          userLocationRef.current
            .lng,

          userLocationRef.current
            .lat,
        ]
      );
    }, [createUserMarker]);

  // ==========================================================
  // CREATE DESTINATION MARKER
  // ==========================================================

  const createDestinationMarker =
    useCallback((place) => {
      if (
        !mapRef.current ||
        !place
      ) {
        return;
      }

      if (
        destinationMarkerRef.current
      ) {
        destinationMarkerRef.current.remove();

        destinationMarkerRef.current =
          null;
      }

      const element =
        document.createElement(
          "div"
        );

      element.className =
        "toursafe-destination-marker";

      element.innerHTML = `
        <div class="toursafe-destination-pin">
          <div class="toursafe-destination-dot"></div>
        </div>
      `;

      destinationMarkerRef.current =
        new maplibregl.Marker({
          element,
          anchor: "bottom",
        })
          .setLngLat([
            Number(place.lon),
            Number(place.lat),
          ])
          .addTo(mapRef.current);
    }, []);

  // ==========================================================
  // ADD ROUTE LAYERS
  // ==========================================================

  const addRouteLayers =
    useCallback(() => {
      if (!mapRef.current) {
        return;
      }

      const map =
        mapRef.current;

      if (
        !map.getSource(
          "tour-route"
        )
      ) {
        map.addSource(
          "tour-route",
          {
            type: "geojson",

            data: {
              type: "Feature",

              properties: {},

              geometry: {
                type: "LineString",

                coordinates:
                  routeCoordinatesRef.current,
              },
            },
          }
        );
      }

      if (
        !map.getLayer(
          "tour-route-outline"
        )
      ) {
        map.addLayer({
          id: "tour-route-outline",

          type: "line",

          source:
            "tour-route",

          layout: {
            "line-cap": "round",

            "line-join": "round",
          },

          paint: {
            "line-color":
              "#ffffff",

            "line-width": 9,

            "line-opacity":
              0.95,
          },
        });
      }

      if (
        !map.getLayer(
          "tour-route-line"
        )
      ) {
        map.addLayer({
          id: "tour-route-line",

          type: "line",

          source:
            "tour-route",

          layout: {
            "line-cap": "round",

            "line-join": "round",
          },

          paint: {
            "line-color":
              "#0f766e",

            "line-width": 5,

            "line-opacity": 1,
          },
        });
      }
    }, []);

  // ==========================================================
  // DRAW GEO-FENCES
  // ==========================================================

  const drawGeofences =
    useCallback(() => {
      if (
        !mapRef.current ||
        !mapRef.current.isStyleLoaded()
      ) {
        return;
      }

      const map =
        mapRef.current;

      // ------------------------------------------------------
      // CREATE POLYGON FEATURES
      // ------------------------------------------------------

      const polygonFeatures =
        geofencesRef.current
          .map((fence) => {
            const latitude =
              Number(
                fence.latitude
              );

            const longitude =
              Number(
                fence.longitude
              );

            const radius =
              Number(
                fence.radius
              );

            if (
              !Number.isFinite(
                latitude
              ) ||
              !Number.isFinite(
                longitude
              ) ||
              !Number.isFinite(
                radius
              ) ||
              radius <= 0
            ) {
              return null;
            }

            return {
              type: "Feature",

              properties: {
                id:
                  fence.id,

                name:
                  fence.name || "",

                description:
                  fence.description ||
                  "",

                latitude,

                longitude,

                radius,

                zoneType: String(
                  fence.zoneType ||
                  fence.zone_type ||
                  "SAFE"
                ).toUpperCase(),

                riskLevel: String(
                  fence.riskLevel ||
                  fence.risk_level ||
                  "LOW"
                ).toUpperCase(),

                status:
                  fence.status ||
                  "ACTIVE",
              },

              geometry: {
                type: "Polygon",

                coordinates: [
                  createGeofenceCircle(
                    latitude,
                    longitude,
                    radius
                  ),
                ],
              },
            };
          })
          .filter(Boolean);

      // ------------------------------------------------------
      // CENTER FEATURES
      // ------------------------------------------------------

      const centerFeatures =
        geofencesRef.current
          .map((fence) => {
            const latitude =
              Number(
                fence.latitude
              );

            const longitude =
              Number(
                fence.longitude
              );

            if (
              !Number.isFinite(
                latitude
              ) ||
              !Number.isFinite(
                longitude
              )
            ) {
              return null;
            }

            return {
              type: "Feature",

              properties: {
                id:
                  fence.id,

                name:
                  fence.name || "",
              },

              geometry: {
                type: "Point",

                coordinates: [
                  longitude,
                  latitude,
                ],
              },
            };
          })
          .filter(Boolean);

      // ------------------------------------------------------
      // GEOJSON
      // ------------------------------------------------------

      const polygonData = {
        type: "FeatureCollection",

        features:
          polygonFeatures,
      };

      const centerData = {
        type: "FeatureCollection",

        features:
          centerFeatures,
      };

      // ------------------------------------------------------
      // REMOVE OLD LAYERS
      // ------------------------------------------------------

      if (
        map.getLayer(
          "geofence-outline"
        )
      ) {
        map.removeLayer(
          "geofence-outline"
        );
      }

      if (
        map.getLayer(
          "geofence-fill"
        )
      ) {
        map.removeLayer(
          "geofence-fill"
        );
      }

      // ------------------------------------------------------
      // UPDATE / CREATE POLYGON SOURCE
      // ------------------------------------------------------

      const polygonSource =
        map.getSource(
          "geofences"
        );

      if (polygonSource) {
        polygonSource.setData(
          polygonData
        );
      } else {
        map.addSource(
          "geofences",
          {
            type: "geojson",

            data: polygonData,
          }
        );
      }

      // ------------------------------------------------------
      // ADD FILL
      // ------------------------------------------------------

      map.addLayer({
        id: "geofence-fill",

        type: "fill",

        source: "geofences",

        paint: {
          // Color each area by its risk level.
          "fill-color": [
            "match",
            ["upcase", ["to-string", ["get", "riskLevel"]]],
            "HIGH", "#dc2626",
            "MEDIUM", "#eab308",
            "LOW", "#16a34a",
            "#16a34a"
          ],

          // Transparent fill highlights the whole geofence area.
          "fill-opacity": 0.22,
        },
      });

      // ------------------------------------------------------
      // ADD OUTLINE
      // ------------------------------------------------------

      map.addLayer({
        id: "geofence-outline",

        type: "line",

        source: "geofences",

        paint: {
          // Keep the border color matched to the risk level.
          "line-color": [
            "match",
            ["upcase", ["to-string", ["get", "riskLevel"]]],
            "HIGH", "#dc2626",
            "MEDIUM", "#eab308",
            "LOW", "#16a34a",
            "#16a34a"
          ],

          "line-width": 3,
          "line-opacity": 1,
        },
      });

      // ------------------------------------------------------
      // UPDATE / CREATE CENTER SOURCE
      // ------------------------------------------------------

      const centerSource =
        map.getSource(
          "geofence-centers"
        );

      if (centerSource) {
        centerSource.setData(
          centerData
        );
      } else {
        map.addSource(
          "geofence-centers",
          {
            type: "geojson",

            data: centerData,
          }
        );
      }

      // Center-point markers intentionally disabled.
      // Users select a geofence by clicking its highlighted area.
    }, []);

  // ==========================================================
  // LOAD GEO-FENCES FROM BACKEND
  // ==========================================================

  const loadGeofences =
    useCallback(async () => {
      try {
        setGeofenceLoading(
          true
        );

        const response =
          await fetch(
            `${API_URL}/api/geofence`
          );

        if (!response.ok) {
          throw new Error(
            "Failed to load Geo-Fences"
          );
        }

        const data =
          await response.json();

        if (
          data.success &&
          Array.isArray(
            data.geofences
          )
        ) {
          const formatted =
            data.geofences.map(
              (fence) => ({
                ...fence,

                id: Number(
                  fence.id
                ),

                latitude:
                  Number(
                    fence.latitude
                  ),

                longitude:
                  Number(
                    fence.longitude
                  ),

                radius:
                  Number(
                    fence.radius
                  ),

                zoneType: String(
                  fence.zone_type ||
                  fence.zoneType ||
                  "SAFE"
                ).toUpperCase(),

                riskLevel: String(
                  fence.risk_level ||
                  fence.riskLevel ||
                  "LOW"
                ).toUpperCase(),

                alertOnEntry:
                  toBoolean(
                    fence.alert_on_entry ??
                      fence.alertOnEntry
                  ),

                alertOnExit:
                  toBoolean(
                    fence.alert_on_exit ??
                      fence.alertOnExit
                  ),
              })
            );

          geofencesRef.current =
            formatted;

          setGeofences(
            formatted
          );
        } else {
          geofencesRef.current =
            [];

          setGeofences([]);
        }
      } catch (error) {
        console.error(
          "Geo-Fence loading error:",
          error
        );
      } finally {
        setGeofenceLoading(
          false
        );
      }
    }, []);

  // ==========================================================
  // GEO-FENCE CLICK HANDLER
  // ==========================================================

  const handleGeofenceClick =
    useCallback((event) => {
      if (
        !event.features?.length
      ) {
        return;
      }

      const feature =
        event.features[0];

      const properties =
        feature.properties || {};

      const fence =
        geofencesRef.current.find(
          (item) =>
            Number(item.id) ===
            Number(
              properties.id
            )
        );

      if (!fence) {
        return;
      }

      setSelectedGeofence(
        fence
      );

      // Stop automatic following
      // while viewing fence details.
      setFollowLocation(false);

      followLocationRef.current =
        false;

      // Move map slightly toward
      // selected Geo-Fence.
      if (
        mapRef.current
      ) {
        mapRef.current.flyTo({
          center: [
            fence.longitude,
            fence.latitude,
          ],

          zoom: Math.max(
            mapRef.current.getZoom(),
            14
          ),

          speed: 0.8,
        });
      }
    }, []);

  // ==========================================================
  // INITIALIZE MAP
  // ==========================================================

  useEffect(() => {
    if (
      !mapContainerRef.current ||
      mapRef.current
    ) {
      return;
    }

    const map =
      new maplibregl.Map({
        container:
          mapContainerRef.current,

        style:
          MAP_STYLE,

        center: [
          DEFAULT_LOCATION.lng,
          DEFAULT_LOCATION.lat,
        ],

        zoom: 13,

        attributionControl:
          true,
      });

    mapRef.current =
      map;

    // --------------------------------------------------------
    // CONTROLS
    // --------------------------------------------------------

    map.addControl(
      new maplibregl.NavigationControl(
        {
          showCompass: true,

          showZoom: true,

          visualizePitch:
            true,
        }
      ),
      "bottom-right"
    );

    map.addControl(
      new maplibregl.ScaleControl(
        {
          maxWidth: 120,

          unit: "metric",
        }
      ),
      "bottom-left"
    );

    // --------------------------------------------------------
    // MAP LOAD
    // --------------------------------------------------------

    map.on(
      "load",
      () => {
        setMapReady(true);

        addRouteLayers();

        drawGeofences();
      }
    );

    // --------------------------------------------------------
    // GEO-FENCE CLICK
    // --------------------------------------------------------

    map.on(
      "click",
      "geofence-fill",
      handleGeofenceClick
    );

    // --------------------------------------------------------
    // GEO-FENCE CURSOR
    // --------------------------------------------------------

    map.on(
      "mouseenter",
      "geofence-fill",
      () => {
        map.getCanvas().style.cursor =
          "pointer";
      }
    );

    map.on(
      "mouseleave",
      "geofence-fill",
      () => {
        map.getCanvas().style.cursor =
          "";
      }
    );

    // --------------------------------------------------------
    // CLICK OUTSIDE GEO-FENCE
    // --------------------------------------------------------

    map.on(
      "click",
      (event) => {
        const features =
          map.queryRenderedFeatures(
            event.point,
            {
              layers: [
                "geofence-fill",
              ],
            }
          );

        if (
          features.length === 0
        ) {
          setSelectedGeofence(
            null
          );
        }
      }
    );

    // --------------------------------------------------------
    // DRAG MAP
    // --------------------------------------------------------

    map.on(
      "dragstart",
      () => {
        setFollowLocation(
          false
        );
      }
    );

    // --------------------------------------------------------
    // CLEANUP
    // --------------------------------------------------------

    return () => {
      if (
        watchIdRef.current !==
        null
      ) {
        navigator.geolocation.clearWatch(
          watchIdRef.current
        );

        watchIdRef.current =
          null;
      }

      if (
        heartbeatRef.current
      ) {
        clearInterval(
          heartbeatRef.current
        );

        heartbeatRef.current =
          null;
      }

      if (
        userMarkerRef.current
      ) {
        userMarkerRef.current.remove();

        userMarkerRef.current =
          null;
      }

      if (
        destinationMarkerRef.current
      ) {
        destinationMarkerRef.current.remove();

        destinationMarkerRef.current =
          null;
      }

      map.remove();

      mapRef.current =
        null;
    };
  }, [
    addRouteLayers,
    drawGeofences,
    handleGeofenceClick,
  ]);

  // ==========================================================
  // LOAD GEO-FENCES WHEN MAP IS READY
  // ==========================================================

  useEffect(() => {
    if (!mapReady) {
      return;
    }

    loadGeofences();
  }, [
    mapReady,
    loadGeofences,
  ]);

  // ==========================================================
  // DRAW GEO-FENCES WHEN DATA ARRIVES
  // ==========================================================

  useEffect(() => {
    if (
      !mapReady ||
      !mapRef.current
    ) {
      return;
    }

    drawGeofences();
  }, [
    mapReady,
    geofences,
    drawGeofences,
  ]);

  // ==========================================================
  // CHANGE MAP STYLE
  // ==========================================================

  const changeMapStyle =
    useCallback(
      (mode) => {
        if (!mapRef.current) {
          return;
        }

        const style =
          mode === "bright"
            ? BRIGHT_MAP_STYLE
            : MAP_STYLE;

        setMapStyleMode(
          mode
        );

        mapRef.current.setStyle(
          style
        );

        mapRef.current.once(
          "style.load",
          () => {
            addRouteLayers();

            drawGeofences();

            if (
              userLocationRef.current
            ) {
              createUserMarker();
            }

            if (
              destinationRef.current
            ) {
              createDestinationMarker(
                destinationRef.current
              );
            }

            const coordinates =
              routeCoordinatesRef.current;

            if (
              coordinates.length >
              0
            ) {
              const source =
                mapRef.current.getSource(
                  "tour-route"
                );

              if (source) {
                source.setData({
                  type: "Feature",

                  properties: {},

                  geometry: {
                    type: "LineString",

                    coordinates,
                  },
                });
              }
            }
          }
        );
      },
      [
        addRouteLayers,
        drawGeofences,
        createUserMarker,
        createDestinationMarker,
      ]
    );

  // ==========================================================
  // GET CURRENT LOCATION
  // ==========================================================

  const getCurrentLocation =
    useCallback(
      (moveMap = true) => {
        if (
          !navigator.geolocation
        ) {
          setMessage(
            "Your browser does not support location."
          );

          return;
        }

        setMessage(
          "Getting your current location..."
        );

        navigator.geolocation.getCurrentPosition(
          (position) => {
            if (
              !isReliableGPSPosition(
                position
              )
            ) {
              setMessage(
                `GPS accuracy is poor (±${Math.round(
                  position.coords
                    .accuracy
                )} m). Waiting for a better signal...`
              );

              return;
            }

            const location = {
              lat:
                position.coords
                  .latitude,

              lng:
                position.coords
                  .longitude,
            };

            const currentAccuracy =
              position.coords
                .accuracy;

            if (
              !isLocationJumpReasonable(
                location,
                currentAccuracy
              )
            ) {
              setMessage(
                "GPS location changed unexpectedly. Waiting for a stable signal..."
              );

              return;
            }

            userLocationRef.current =
              location;

            lastAcceptedLocationRef.current =
              location;

            lastAcceptedAccuracyRef.current =
              currentAccuracy;

            lastLocationTimeRef.current =
              Date.now();

            setUserLocation(
              location
            );

            setAccuracy(
              currentAccuracy
            );

            setRisk(
              calculateRisk(
                currentAccuracy
              )
            );

            updateUserMarker();

            if (
              mapRef.current &&
              moveMap
            ) {
              mapRef.current.flyTo({
                center: [
                  location.lng,
                  location.lat,
                ],

                zoom: 17,

                speed: 1.1,
              });
            }

            setMessage("");
          },

          (error) => {
            console.error(
              "Location error:",
              error
            );

            setMessage(
              "Unable to get your current location."
            );
          },

          {
            enableHighAccuracy:
              true,

            timeout: 20000,

            maximumAge: 0,
          }
        );
      },
      [
        isReliableGPSPosition,
        isLocationJumpReasonable,
        updateUserMarker,
      ]
    );

  // ==========================================================
  // INITIAL LOCATION
  // ==========================================================

  useEffect(() => {
    if (!mapReady) {
      return;
    }

    getCurrentLocation(
      true
    );
  }, [
    mapReady,
    getCurrentLocation,
  ]);

  // ==========================================================
  // SEARCH PLACES
  // ==========================================================

  const searchPlaces =
    async () => {
      const query =
        searchText.trim();

      if (!query) {
        setSearchResults([]);

        setShowSearchResults(
          false
        );

        return;
      }

      try {
        setSearching(true);

        const url =
          `${NOMINATIM_URL}?` +
          new URLSearchParams({
            q: query,

            format: "json",

            addressdetails: "1",

            limit: "5",

            countrycodes: "in",
          });

        const response =
          await fetch(url, {
            headers: {
              Accept:
                "application/json",
            },
          });

        if (!response.ok) {
          throw new Error(
            "Search failed"
          );
        }

        const data =
          await response.json();

        setSearchResults(
          data
        );

        setShowSearchResults(
          true
        );
      } catch (error) {
        console.error(
          "Search error:",
          error
        );

        setMessage(
          "Unable to search this place."
        );
      } finally {
        setSearching(false);
      }
    };

  // ==========================================================
  // SEARCH KEYBOARD
  // ==========================================================

  const handleSearchKeyDown =
    (event) => {
      if (
        event.key ===
        "Enter"
      ) {
        event.preventDefault();

        searchPlaces();
      }

      if (
        event.key ===
        "Escape"
      ) {
        setShowSearchResults(
          false
        );
      }
    };

  // ==========================================================
  // SELECT DESTINATION
  // ==========================================================

  const selectPlace =
    (place) => {
      if (!mapRef.current) {
        return;
      }

      const selected = {
        ...place,

        lat:
          Number(place.lat),

        lon:
          Number(place.lon),
      };

      destinationRef.current =
        selected;

      setDestination(
        selected
      );

      setSearchText(
        place.display_name
          ?.split(",")
          .slice(0, 2)
          .join(",") ||
          place.display_name
      );

      setSearchResults([]);

      setShowSearchResults(
        false
      );

      createDestinationMarker(
        selected
      );

      mapRef.current.flyTo({
        center: [
          selected.lon,
          selected.lat,
        ],

        zoom: 15,

        speed: 1.1,
      });

      setDistance(null);

      setDuration(null);

      setRouteError("");

      clearRoute();
    };

  // ==========================================================
  // CLEAR DESTINATION
  // ==========================================================

  const clearDestination =
    () => {
      destinationRef.current =
        null;

      setDestination(null);

      setSearchText("");

      setSearchResults([]);

      setShowSearchResults(
        false
      );

      if (
        destinationMarkerRef.current
      ) {
        destinationMarkerRef.current.remove();

        destinationMarkerRef.current =
          null;
      }

      clearRoute();
    };

  // ==========================================================
  // CLEAR ROUTE
  // ==========================================================

  const clearRoute =
    () => {
      routeCoordinatesRef.current =
        [];

      setDistance(null);

      setDuration(null);

      if (!mapRef.current) {
        return;
      }

      const source =
        mapRef.current.getSource(
          "tour-route"
        );

      if (source) {
        source.setData({
          type: "Feature",

          properties: {},

          geometry: {
            type: "LineString",

            coordinates: [],
          },
        });
      }
    };

  // ==========================================================
  // CALCULATE ROUTE
  // ==========================================================

  const calculateRoute =
    async (
      from,
      to
    ) => {
      if (!mapRef.current) {
        return null;
      }

      try {
        setRouteLoading(
          true
        );

        setRouteError("");

        const coordinates =
          `${from.lng},${from.lat};` +
          `${to.lon},${to.lat}`;

        const url =
          `${OSRM_URL}/driving/${coordinates}` +
          `?overview=full&geometries=geojson`;

        const response =
          await fetch(url);

        if (!response.ok) {
          throw new Error(
            "Route request failed"
          );
        }

        const data =
          await response.json();

        if (
          data.code !== "Ok" ||
          !data.routes?.length
        ) {
          throw new Error(
            "No route found"
          );
        }

        const route =
          data.routes[0];

        const coordinatesArray =
          route.geometry
            .coordinates;

        routeCoordinatesRef.current =
          coordinatesArray;

        setDistance(
          route.distance
        );

        setDuration(
          route.duration
        );

        addRouteLayers();

        const source =
          mapRef.current.getSource(
            "tour-route"
          );

        if (source) {
          source.setData({
            type: "Feature",

            properties: {},

            geometry: {
              type: "LineString",

              coordinates:
                coordinatesArray,
            },
          });
        }

        const bounds =
          new maplibregl.LngLatBounds();

        coordinatesArray.forEach(
          (coordinate) => {
            bounds.extend(
              coordinate
            );
          }
        );

        mapRef.current.fitBounds(
          bounds,
          {
            padding: {
              top: 170,

              bottom: 220,

              left: 70,

              right: 70,
            },

            duration: 1200,
          }
        );

        return route;
      } catch (error) {
        console.error(
          "Route error:",
          error
        );

        setRouteError(
          "Unable to calculate route."
        );

        return null;
      } finally {
        setRouteLoading(
          false
        );
      }
    };


// ==========================================================
// SEND LOCATION TO BACKEND
// ==========================================================

const sendLocationToBackend = async (
    location,
    currentAccuracy
) => {
    const userId = getStoredUserId();

    if (!userId || !location) {
        console.warn("Location update skipped: missing userId or location");
        return;
    }

    try {
        const response = await fetch(
            `${API_URL}/api/location/update`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    userId,
                    latitude: location.lat,
                    longitude: location.lng,
                    accuracy: currentAccuracy ?? null,
                }),
            }
        );

        const data = await response.json();

        if (!response.ok || !data.success) {
            console.error(
                "LOCATION UPDATE FAILED:",
                response.status,
                data.message
            );
            return;
        }

        console.log(
            "LOCATION UPDATED SUCCESSFULLY:",
            {
                userId,
                latitude: location.lat,
                longitude: location.lng,
                accuracy: currentAccuracy,
            }
        );

    } catch (error) {
        console.error("LOCATION UPDATE ERROR:", error);
    }
};


  // ==========================================================
  // GPS POSITION UPDATE
  // ==========================================================

  const handlePositionUpdate =
    useCallback(
      (position) => {
        if (
          !isReliableGPSPosition(
            position
          )
        ) {
          setMessage(
            "GPS accuracy is poor. Waiting for a better signal..."
          );

          return;
        }

        const location = {
          lat:
            position.coords
              .latitude,

          lng:
            position.coords
              .longitude,
        };

        const currentAccuracy =
          position.coords
            .accuracy;

        if (
          !isLocationJumpReasonable(
            location,
            currentAccuracy
          )
        ) {
          setMessage(
            "GPS location changed unexpectedly. Waiting for a stable signal..."
          );

          return;
        }

        const previousAccuracy =
          lastAcceptedAccuracyRef.current;

        if (
          previousAccuracy !==
            Infinity &&
          currentAccuracy >
            previousAccuracy * 3 &&
          currentAccuracy > 50
        ) {
          console.warn(
            "Ignoring worse GPS reading:",
            currentAccuracy
          );

          return;
        }

        userLocationRef.current =
          location;

        lastAcceptedLocationRef.current =
          location;

        lastAcceptedAccuracyRef.current =
          currentAccuracy;

        lastLocationTimeRef.current =
          Date.now();

        setUserLocation(
          location
        );

        setAccuracy(
          currentAccuracy
        );

        const baseRisk = calculateRisk(currentAccuracy);
        const riskZone = getRiskZoneAtLocation(location);

        if (riskZone) {
          const level = String(
            riskZone.riskLevel || riskZone.risk_level || ""
          ).toUpperCase();

          const zoneRisk = level === "CRITICAL" ? 95 : 85;

          setRisk(Math.max(baseRisk, zoneRisk));
          setActiveRiskZone(riskZone);

          const previousZoneId = previousRiskZoneRef.current;
          const currentZoneId = String(riskZone.id);

          // Open the popup only when entering a new zone.
          if (previousZoneId !== currentZoneId) {
            setIsRiskAlertOpen(true);
          }

          previousRiskZoneRef.current = currentZoneId;
        } else {
          setRisk(baseRisk);
          setActiveRiskZone(null);
          previousRiskZoneRef.current = null;
          setIsRiskAlertOpen(false);
        }
        updateUserMarker();

        if (
          mapRef.current &&
          followLocationRef.current
        ) {
          mapRef.current.easeTo({
            center: [
              location.lng,
              location.lat,
            ],

            duration: 600,
          });
        }

        sendLocationToBackend(
          location,
          currentAccuracy
        );

        setMessage("");
      },
      [
        isReliableGPSPosition,
        isLocationJumpReasonable,
        updateUserMarker,
        getRiskZoneAtLocation,
      ]
    );

  // ==========================================================
  // GPS ERROR
  // ==========================================================

  const handlePositionError =
    useCallback(
      (error) => {
        console.error(
          "GPS error:",
          error
        );

        setMessage(
          "GPS signal is unavailable."
        );
      },
      []
    );

  // ==========================================================
  // START LIVE LOCATION TRACKING (WITHOUT A DESTINATION)
  // ==========================================================

  const startLocationTracking = async () => {
    if (tracking || tourStarted) return;

    if (!navigator.geolocation) {
      setMessage("Geolocation is not supported by this device.");
      return;
    }

    const userId = getStoredUserId();
    if (!userId) {
      setMessage("Please login before starting live location.");
      return;
    }

    setMessage("Getting your GPS location...");

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          if (!isReliableGPSPosition(position)) {
            setMessage("GPS location is not valid. Please try again.");
            return;
          }

          const location = {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          };
          const currentAccuracy = position.coords.accuracy;

          userLocationRef.current = location;
          lastAcceptedLocationRef.current = location;
          lastAcceptedAccuracyRef.current = currentAccuracy;
          lastLocationTimeRef.current = Date.now();
          setUserLocation(location);
          setAccuracy(currentAccuracy);
          setRisk(calculateRisk(currentAccuracy));

          const response = await fetch(`${API_URL}/api/location/start`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              userId,
              latitude: location.lat,
              longitude: location.lng,
              accuracy: currentAccuracy,
            }),
          });

          const data = await response.json();
          if (!response.ok || data.success === false) {
            throw new Error(data.message || "Unable to start location tracking.");
          }

          if (watchIdRef.current !== null) {
            navigator.geolocation.clearWatch(watchIdRef.current);
          }
          watchIdRef.current = navigator.geolocation.watchPosition(
            handlePositionUpdate,
            handlePositionError,
            { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 }
          );

          if (heartbeatRef.current) clearInterval(heartbeatRef.current);
          heartbeatRef.current = setInterval(() => {
            sendLocationToBackend(
              userLocationRef.current,
              lastAcceptedAccuracyRef.current !== Infinity
                ? lastAcceptedAccuracyRef.current
                : currentAccuracy
            );
          }, 5000);

          updateUserMarker();
          setTracking(true);
          setMessage("Live location sharing started. Your group leader can now see your location.");
        } catch (error) {
          console.error("Start live tracking error:", error);
          setMessage(error.message || "Unable to start live location tracking.");
        }
      },
      (error) => {
        console.error("GPS permission/location error:", error);
        setMessage("Please allow location access and try again.");
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
    );
  };

  // ==========================================================
  // STOP LIVE LOCATION TRACKING (WITHOUT STOPPING A TOUR)
  // ==========================================================

  const stopLocationTracking = async () => {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }

    if (heartbeatRef.current) {
      clearInterval(heartbeatRef.current);
      heartbeatRef.current = null;
    }

    const userId = getStoredUserId();
    if (userId) {
      try {
        const response = await fetch(`${API_URL}/api/location/stop`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId }),
        });
        const data = await response.json();
        if (!response.ok || data.success === false) {
          throw new Error(data.message || "Unable to stop location tracking.");
        }
      } catch (error) {
        console.error("Stop live tracking error:", error);
        setMessage(error.message || "Unable to stop live location tracking.");
        return;
      }
    }

    setTracking(false);
    setMessage("Live location tracking stopped.");
  };

  // ==========================================================
  // START TOUR
  // ==========================================================

  const startTour =
    () => {
      if (!destination) {
        setMessage(
          "Search for a destination first."
        );

        return;
      }

      if (
        !navigator.geolocation
      ) {
        setMessage(
          "Geolocation is not supported."
        );

        return;
      }

      setMessage("");

      navigator.geolocation.getCurrentPosition(
        async (position) => {
          if (
            !isReliableGPSPosition(
              position
            )
          ) {
            setMessage(
              `GPS accuracy is poor (±${Math.round(
                position.coords
                  .accuracy
              )} m). Please wait for a better GPS signal.`
            );

            return;
          }

          const location = {
            lat:
              position.coords
                .latitude,

            lng:
              position.coords
                .longitude,
          };

          const currentAccuracy =
            position.coords
              .accuracy;

          if (
            !isLocationJumpReasonable(
              location,
              currentAccuracy
            )
          ) {
            setMessage(
              "GPS location is unstable. Please try again."
            );

            return;
          }

          userLocationRef.current =
            location;

          lastAcceptedLocationRef.current =
            location;

          lastAcceptedAccuracyRef.current =
            currentAccuracy;

          lastLocationTimeRef.current =
            Date.now();

          setUserLocation(
            location
          );

          setAccuracy(
            currentAccuracy
          );

          setRisk(
            calculateRisk(
              currentAccuracy
            )
          );

          updateUserMarker();

          const route =
            await calculateRoute(
              location,
              destination
            );

          if (!route) {
            return;
          }

          const userId =
            getStoredUserId();

          if (userId) {
            try {
              await fetch(
                `${API_URL}/api/location/start`,
                {
                  method: "POST",

                  headers: {
                    "Content-Type":
                      "application/json",
                  },

                  body:
                    JSON.stringify({
                      userId,

                      latitude:
                        location.lat,

                      longitude:
                        location.lng,

                      accuracy:
                        currentAccuracy,
                    }),
                }
              );
            } catch (error) {
              console.error(
                "Backend start error:",
                error
              );
            }
          }

          if (
            watchIdRef.current !==
            null
          ) {
            navigator.geolocation.clearWatch(
              watchIdRef.current
            );
          }

          watchIdRef.current =
            navigator.geolocation.watchPosition(
              handlePositionUpdate,

              handlePositionError,

              {
                enableHighAccuracy:
                  true,

                maximumAge: 0,

                timeout: 30000,
              }
            );

          if (
            heartbeatRef.current
          ) {
            clearInterval(
              heartbeatRef.current
            );
          }

          heartbeatRef.current =
            setInterval(() => {
              sendLocationToBackend(
                userLocationRef.current,

                lastAcceptedAccuracyRef.current !==
                  Infinity
                  ? lastAcceptedAccuracyRef.current
                  : accuracy
              );
            }, 5000);

          setTourStarted(
            true
          );

          setTracking(
            true
          );

          setMessage(
            "Tour started."
          );
        },

        (error) => {
          console.error(
            "Start location error:",
            error
          );

          setMessage(
            "Please allow location access to start your tour."
          );
        },

        {
          enableHighAccuracy:
            true,

          timeout: 15000,

          maximumAge: 0,
        }
      );
    };

  // ==========================================================
  // STOP TOUR
  // ==========================================================

  const stopTour =
    async () => {
      if (
        watchIdRef.current !==
        null
      ) {
        navigator.geolocation.clearWatch(
          watchIdRef.current
        );

        watchIdRef.current =
          null;
      }

      if (
        heartbeatRef.current
      ) {
        clearInterval(
          heartbeatRef.current
        );

        heartbeatRef.current =
          null;
      }

      const userId =
        getStoredUserId();

      if (userId) {
        try {
          await fetch(
            `${API_URL}/api/location/stop`,
            {
              method: "POST",

              headers: {
                "Content-Type":
                  "application/json",
              },

              body:
                JSON.stringify({
                  userId,
                }),
            }
          );
        } catch (error) {
          console.error(
            "Stop error:",
            error
          );
        }
      }

      setTourStarted(
        false
      );

      setTracking(
        false
      );

      clearRoute();

      setMessage(
        "Tour stopped."
      );
    };

  // ==========================================================
  // MY LOCATION
  // ==========================================================

  const goToMyLocation =
    () => {
      setFollowLocation(
        true
      );

      followLocationRef.current =
        true;

      setSelectedGeofence(
        null
      );

      getCurrentLocation(
        true
      );
    };

  // ==========================================================
  // TOGGLE FOLLOW
  // ==========================================================

  const toggleFollow =
    () => {
      setFollowLocation(
        (previous) => {
          const next =
            !previous;

          followLocationRef.current =
            next;

          return next;
        }
      );
    };

  // ==========================================================
  // SEND SOS
  // ==========================================================

  const sendSOS =
    async () => {
      if (sosLoading) {
        return;
      }

      try {
        setSosLoading(
          true
        );

        setMessage("");

        const userId =
          getStoredUserId();

        const location =
          userLocationRef.current;

        // ----------------------------------------------------
        // CHECK LOGIN
        // ----------------------------------------------------

        if (!userId) {
          setMessage(
            "Please login before sending SOS."
          );

          return;
        }

        // ----------------------------------------------------
        // CHECK LOCATION
        // ----------------------------------------------------

        if (!location) {
          setMessage(
            "Current location is not available."
          );

          return;
        }

        console.log(
          "========== SOS REQUEST =========="
        );

        console.log(
          "API URL:",
          API_URL
        );

        console.log(
          "User ID:",
          userId
        );

        console.log(
          "Latitude:",
          location.lat
        );

        console.log(
          "Longitude:",
          location.lng
        );

        console.log(
          "Risk:",
          risk
        );

        // ----------------------------------------------------
        // SEND SOS
        // ----------------------------------------------------

        const response =
          await fetch(
            `${API_URL}/api/sos`,
            {
              method: "POST",

              headers: {
                "Content-Type":
                  "application/json",
              },

              body:
                JSON.stringify({
                  userId,

                  latitude:
                    location.lat,

                  longitude:
                    location.lng,

                  risk,

                  message:
                    "Tourist SOS emergency alert",
                }),
            }
          );

        const data =
          await response.json();

        console.log(
          "SOS HTTP STATUS:",
          response.status
        );

        console.log(
          "SOS BACKEND RESPONSE:",
          data
        );

        if (
          !response.ok ||
          !data.success
        ) {
          throw new Error(
            data.message ||
              `SOS request failed with status ${response.status}`
          );
        }

        setMessage(
          data.message ||
            "SOS alert sent successfully."
        );
      } catch (error) {
        console.error(
          "SOS backend error:",
          error
        );

        setMessage(
          error.message ||
            "Unable to send SOS alert."
        );
      } finally {
        setSosLoading(
          false
        );
      }
    };

  // ==========================================================
  // CLEANUP
  // ==========================================================

  useEffect(() => {
    return () => {
      if (
        watchIdRef.current !==
        null
      ) {
        navigator.geolocation.clearWatch(
          watchIdRef.current
        );

        watchIdRef.current =
          null;
      }

      if (
        heartbeatRef.current
      ) {
        clearInterval(
          heartbeatRef.current
        );

        heartbeatRef.current =
          null;
      }
    };
  }, []);

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <div className="toursafe-map-page">

      {/* ====================================================
          MAP
      ===================================================== */}

      <div
        ref={mapContainerRef}
        className="toursafe-map"
      />

      {/* ====================================================
          GEO-FENCE DETAILS
      ===================================================== */}

      {selectedGeofence && (
        <div className="toursafe-geofence-details">

          {/* HEADER */}

          <div className="toursafe-geofence-details-header">

            <div>
              <small>
                GEO-FENCE
              </small>

              <h3>
                {selectedGeofence.name}
              </h3>
            </div>

            <button
              type="button"
              className="toursafe-geofence-close"
              onClick={() =>
                setSelectedGeofence(
                  null
                )
              }
            >
              <X size={18} />
            </button>

          </div>

          {/* DESCRIPTION */}

          <div className="toursafe-geofence-description">

            <strong>
              Description
            </strong>

            <p>
              {selectedGeofence.description ||
                "No description available."}
            </p>

          </div>

          {/* INFORMATION */}

          <div className="toursafe-geofence-info">

            <div>
              <span>
                Radius
              </span>

              <strong>
                {
                  selectedGeofence.radius
                }{" "}
                m
              </strong>
            </div>

            <div>
              <span>
                Zone Type
              </span>

              <strong>
                {selectedGeofence.zoneType ||
                  selectedGeofence.zone_type ||
                  "SAFE"}
              </strong>
            </div>

            <div>
              <span>
                Risk Level
              </span>

              <strong>
                {selectedGeofence.riskLevel ||
                  selectedGeofence.risk_level ||
                  "LOW"}
              </strong>
            </div>

            <div>
              <span>
                Status
              </span>

              <strong>
                {selectedGeofence.status ||
                  "ACTIVE"}
              </strong>
            </div>

            <div>
              <span>
                Latitude
              </span>

              <strong>
                {Number(
                  selectedGeofence.latitude
                ).toFixed(6)}
              </strong>
            </div>

            <div>
              <span>
                Longitude
              </span>

              <strong>
                {Number(
                  selectedGeofence.longitude
                ).toFixed(6)}
              </strong>
            </div>

          </div>

          {/* ALERT SETTINGS */}

          <div className="toursafe-geofence-alerts">

            <strong>
              Alert Settings
            </strong>

            <div>
              <span>
                Entry Alert
              </span>

              <b>
                {selectedGeofence.alertOnEntry
                  ? "ON"
                  : "OFF"}
              </b>
            </div>

            <div>
              <span>
                Exit Alert
              </span>

              <b>
                {selectedGeofence.alertOnExit
                  ? "ON"
                  : "OFF"}
              </b>
            </div>

          </div>

        </div>
      )}

      {/* ====================================================
          SEARCH
      ===================================================== */}

      <div className="toursafe-search-wrapper">

        <div className="toursafe-search-row"> {/* ➕ row wrapper */}

          <div className="toursafe-search-box">

            <Search
              size={20}
              className="toursafe-search-icon"
            />

            <input
              type="text"
              value={searchText}
              placeholder="Search destination..."
              onChange={(event) => {
                const value = event.target.value;

                setSearchText(value);

                if (!value.trim()) {
                  setSearchResults([]);
                  setShowSearchResults(false);
                }
              }}
              onKeyDown={handleSearchKeyDown}
            />

            {searchText && (
              <button
                type="button"
                className="toursafe-search-clear"
                onClick={() => {
                  setSearchText("");
                  setSearchResults([]);
                  setShowSearchResults(false);
                }}
              >
                <X size={17} />
              </button>
            )}

            <button
              type="button"
              className="toursafe-search-button"
              onClick={searchPlaces}
              disabled={searching}
            >
              {searching ? (
                <RefreshCw size={17} className="toursafe-spin" />
              ) : (
                "Search"
              )}
            </button>

          </div>

          {/* ➕ ACCOUNT ICON (right side of the search bar) */}
          <Link
            to="/account"
            className="toursafe-account-btn"
            aria-label="My account"
            title="My account"
          >
            <User size={22} />
          </Link>

        </div> {/* ➕ end of row */}

        {/* SEARCH RESULTS */}

        {showSearchResults &&
          searchResults.length >
            0 && (
            <div className="toursafe-search-results">

              {searchResults.map(
                (place) => (
                  <button
                    type="button"
                    key={
                      place.place_id
                    }
                    className="toursafe-search-result"
                    onClick={() =>
                      selectPlace(
                        place
                      )
                    }
                  >

                    <div className="toursafe-result-icon">
                      <MapPin
                        size={17}
                      />
                    </div>

                    <div className="toursafe-result-text">

                      <strong>
                        {place.display_name
                          ?.split(",")
                          ?.slice(
                            0,
                            2
                          )
                          ?.join(",")}
                      </strong>

                      <span>
                        {
                          place.display_name
                        }
                      </span>

                    </div>

                  </button>
                )
              )}

            </div>
          )}

      </div>

      {/* ====================================================
          STATUS CARD
      ===================================================== */}

      <div className="toursafe-status-cardh">

        <div className="toursafe-status-main hidecard">

          <div
            className={
              tourStarted
                ? "toursafe-status-indicator active"
                : "toursafe-status-indicator"
            }
          />

          <div>

            <strong>
              {tourStarted
                ? "Tour Active"
                : "Ready to Explore"}
            </strong>

            <span>
              {tracking
                ? "Live location tracking"
                : "Location available"}
            </span>

          </div>

        </div>


<div className="toursafe-status-card">
  <div className="toursafe-status-main">
    <div
      className={
        tourStarted
          ? "toursafe-status-indicator active"
          : "toursafe-status-indicator"
      }
    />

    <div className="toursafe-status-text">
      <strong>
        {tourStarted ? "Tour Active" : "Ready to Explore"}
      </strong>

      <span>
        {tracking ? "Live location tracking" : "Location available"}
      </span>
    </div>
  </div>

  <div
    className="toursafe-risk"
    style={{
      color:
        risk >= 80
          ? "#dc2626"
          : risk >= 60
          ? "#ea580c"
          : risk >= 30
          ? "#d97706"
          : "#15803d",
    }}
  >
    {risk < 30 ? (
      <ShieldCheck size={18} />
    ) : (
      <ShieldAlert size={18} />
    )}

    <strong>{risk}%</strong>
  </div>

  <div className="toursafe-risk-details">
    <div className="toursafe-risk-labels">
      <span>Risk level</span>

      <strong
        style={{
          color:
            risk >= 80
              ? "#dc2626"
              : risk >= 60
              ? "#ea580c"
              : risk >= 30
              ? "#d97706"
              : "#15803d",
        }}
      >
        {risk >= 80
          ? "CRITICAL"
          : risk >= 60
          ? "HIGH"
          : risk >= 30
          ? "MODERATE"
          : "LOW"}
      </strong>
    </div>

    <div
      className="toursafe-risk-track"
      role="progressbar"
      aria-label="Current safety risk"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.min(100, Math.max(0, risk))}
    >
      <div
        className="toursafe-risk-fill"
        style={{
          width: `${Math.min(100, Math.max(0, risk))}%`,
          backgroundColor:
            risk >= 80
              ? "#dc2626"
              : risk >= 60
              ? "#ea580c"
              : risk >= 30
              ? "#d97706"
              : "#16a34a",
        }}
      />
    </div>
  </div>
</div>

      </div>

      {activeRiskZone && isRiskAlertOpen && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="risk-alert-title"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 99999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px",
            background: "rgba(15, 23, 42, 0.65)",
            backdropFilter: "blur(4px)",
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: "380px",
              overflow: "hidden",
              borderRadius: "20px",
              background: "#ffffff",
              boxShadow: "0 24px 70px rgba(0,0,0,0.3)",
              color: "#1f2937",
              fontFamily: "Arial, sans-serif",
            }}
          >
            {/* Warning header */}
            <div
              style={{
                background: "#b91c1c",
                color: "#ffffff",
                padding: "24px 20px",
                textAlign: "center",
              }}
            >
              <div
                style={{
                  width: "64px",
                  height: "64px",
                  margin: "0 auto 12px",
                  borderRadius: "50%",
                  background: "rgba(255,255,255,0.16)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "34px",
                  fontWeight: 700,
                }}
              >
                !
              </div>

              <div
                id="risk-alert-title"
                style={{
                  fontSize: "21px",
                  fontWeight: 800,
                  letterSpacing: "0.5px",
                }}
              >
                DANGER ZONE ALERT
              </div>

              <div
                style={{
                  marginTop: "7px",
                  fontSize: "14px",
                  opacity: 0.95,
                }}
              >
                Your safety may be at risk
              </div>
            </div>

            {/* Alert details */}
            <div style={{ padding: "22px 20px" }}>
              <div
                style={{
                  fontSize: "15px",
                  lineHeight: 1.6,
                  color: "#374151",
                  textAlign: "center",
                }}
              >
                You have entered{" "}
                <strong>
                  {activeRiskZone.name || "a high-risk area"}
                </strong>
                . Please stay alert and move toward a safer location.
              </div>

              <div
                style={{
                  marginTop: "20px",
                  padding: "15px",
                  border: "1px solid #fecaca",
                  borderRadius: "12px",
                  background: "#fef2f2",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "12px",
                }}
              >
                <div>
                  <div
                    style={{
                      fontSize: "12px",
                      color: "#7f1d1d",
                      fontWeight: 700,
                      textTransform: "uppercase",
                    }}
                  >
                    Current risk score
                  </div>

                  <div
                    style={{
                      marginTop: "5px",
                      fontSize: "13px",
                      color: "#991b1b",
                    }}
                  >
                    {String(
                      activeRiskZone.riskLevel ||
                      activeRiskZone.risk_level ||
                      "HIGH"
                    ).toUpperCase()} RISK
                  </div>
                </div>

                <div
                  style={{
                    fontSize: "30px",
                    fontWeight: 800,
                    color: "#b91c1c",
                    whiteSpace: "nowrap",
                  }}
                >
                  {risk}%
                </div>
              </div>

              {/* Acknowledgement button */}
              <button
                type="button"
                onClick={() => setIsRiskAlertOpen(false)}
                style={{
                  width: "100%",
                  marginTop: "20px",
                  padding: "15px 18px",
                  border: "none",
                  borderRadius: "12px",
                  background: "#b91c1c",
                  color: "#ffffff",
                  fontSize: "16px",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                OK, I Understand
              </button>

              <div
                style={{
                  marginTop: "12px",
                  textAlign: "center",
                  color: "#6b7280",
                  fontSize: "12px",
                }}
              >
                Please prioritize your safety.
              </div>
            </div>
          </div>
        </div>
      )}
      {/* ====================================================
          DESTINATION CARD
      ===================================================== */}

      {destination && (
        <div className="toursafe-destination-card">

          <div className="toursafe-destination-top">

            <div className="toursafe-destination-symbol">
              <MapPin size={19} />
            </div>

            <div className="toursafe-destination-details">

              <small>
                DESTINATION
              </small>

              <strong>
                {
                  destination.display_name
                }
              </strong>

            </div>

            <button
              type="button"
              className="toursafe-destination-close"
              onClick={
                clearDestination
              }
            >
              <X size={17} />
            </button>

          </div>

          {/* ROUTE SUMMARY */}

          {(distance !== null ||
            duration !== null) && (
            <div className="toursafe-route-summary">

              <div>

                <RouteIcon size={18} />

                <div>

                  <small>
                    Distance
                  </small>

                  <strong>
                    {formatDistance(
                      distance
                    )}
                  </strong>

                </div>

              </div>

              <div>

                <Clock size={18} />

                <div>

                  <small>
                    Estimated time
                  </small>

                  <strong>
                    {formatDuration(
                      duration
                    )}
                  </strong>

                </div>

              </div>

            </div>
          )}

          {routeLoading && (
            <div className="toursafe-route-loading">

              <RefreshCw
                size={16}
                className="toursafe-spin"
              />

              Calculating route...

            </div>
          )}

          {routeError && (
            <div className="toursafe-route-error">
              {routeError}
            </div>
          )}

        </div>
      )}

      {/* ====================================================
          MESSAGE
      ===================================================== */}

      {message && (
        <div className="toursafe-message">
          {message}
        </div>
      )}

      {/* ====================================================
          MAP TOOLS
      ===================================================== */}

      <div className="toursafe-map-tools">

        <button
          type="button"
          className={
            followLocation
              ? "toursafe-map-tool active"
              : "toursafe-map-tool"
          }
          title="My Location"
          onClick={
            goToMyLocation
          }
        >
          <LocateFixed size={20} />
        </button>

        <button
          type="button"
          className={
            followLocation
              ? "toursafe-map-tool active"
              : "toursafe-map-tool"
          }
          title="Follow location"
          onClick={
            toggleFollow
          }
        >
          <Navigation size={20} />
        </button>

        <button
          type="button"
          className={
            showLayers
              ? "toursafe-map-tool active"
              : "toursafe-map-tool"
          }
          title="Map style"
          onClick={() =>
            setShowLayers(
              (previous) =>
                !previous
            )
          }
        >
          <Layers size={20} />
        </button>

        <button
          type="button"
          className="toursafe-map-tool"
          title="Refresh location"
          onClick={() =>
            getCurrentLocation(
              true
            )
          }
        >
          <Crosshair size={20} />
        </button>

      </div>

      {/* ====================================================
          STYLE MENU
      ===================================================== */}

      {showLayers && (
        <div className="toursafe-style-menu">

          <strong>
            Map Style
          </strong>

          <button
            type="button"
            className={
              mapStyleMode ===
              "standard"
                ? "active"
                : ""
            }
            onClick={() => {
              changeMapStyle(
                "standard"
              );

              setShowLayers(
                false
              );
            }}
          >
            Standard
          </button>

          <button
            type="button"
            className={
              mapStyleMode ===
              "bright"
                ? "active"
                : ""
            }
            onClick={() => {
              changeMapStyle(
                "bright"
              );

              setShowLayers(
                false
              );
            }}
          >
            Bright
          </button>

        </div>
      )}

      {/* ====================================================
          BOTTOM PANEL
      ===================================================== */}

      <div className="toursafe-bottom-panel">


        {!tourStarted ? (
          <button
            type="button"
            className="toursafe-start-button"
            disabled={!destination || routeLoading}
            onClick={startTour}
          >
            <Play size={19} fill="currentColor" />
            <span>{routeLoading ? "Preparing Route..." : "Start Tour"}</span>
          </button>
        ) : (
          <button
            type="button"
            className="toursafe-stop-button"
            onClick={stopTour}
          >
            <Square size={18} fill="currentColor" />
            <span>Stop Tour</span>
          </button>
        )}

        {/* SOS */}

        <button
          type="button"
          className="toursafe-sos-button"
          onClick={
            sendSOS
          }
          disabled={
            sosLoading
          }
        >

          <AlertTriangle
            size={18}
          />

          <span>
            {sosLoading
              ? "Sending..."
              : "SOS"}
          </span>

        </button>

      </div>

      {/* ====================================================
          CURRENT LOCATION LABEL
      ===================================================== */}

      <div className="toursafe-location-label">

        <div className="toursafe-location-label-dot" />

        <div>

          <strong>
            Your Location
          </strong>

          <span>
            {accuracy
              ? `Accuracy ±${Math.round(
                  accuracy
                )} m`
              : "Getting location..."}
          </span>

        </div>

      </div>

    </div>
  );
}