import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import maplibreglWorker from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

import {
  ArrowLeft,
  MapPin,
  Users,
  RefreshCw,
  AlertCircle,
  X,
} from "lucide-react";

import "../../style/style.css";

maplibregl.setWorkerUrl(maplibreglWorker);

const API_URL = import.meta.env.VITE_API_URL || "";
const MAP_STYLE = "https://tiles.openfreemap.org/styles/bright";
const DEFAULT_CENTER = [72.8777, 19.076];

function getToken() {
  return localStorage.getItem("token");
}

function hasSharingEnabled(value) {
  return value === 1 || value === true || value === "1";
}

function hasValidLocation(member) {
  return (
    member.latitude !== null &&
    member.longitude !== null &&
    Number.isFinite(Number(member.latitude)) &&
    Number.isFinite(Number(member.longitude)) &&
    Math.abs(Number(member.latitude)) <= 90 &&
    Math.abs(Number(member.longitude)) <= 180
  );
}

function isLive(member) {
  return hasSharingEnabled(member.sharing_enabled) && hasValidLocation(member);
}

function getInitials(name = "User") {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
}

function formatLastUpdate(value) {
  if (!value) return "Location unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export default function GroupLiveMap() {
  const { groupId } = useParams();
  const navigate = useNavigate();

  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef(new Map());
  const initialFitDoneRef = useRef(false);
  const requestInProgressRef = useRef(false);

  const [group, setGroup] = useState(null);
  const [members, setMembers] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [error, setError] = useState("");

  const authHeaders = useCallback(
    () => ({
      "Content-Type": "application/json",
      Authorization: `Bearer ${getToken()}`,
    }),
    []
  );

  // Derived from live data, so coordinates keep updating while selected.
  const selectedMember =
    members.find((m) => String(m.id) === String(selectedId)) || null;

  const sharingCount = members.filter(isLive).length;

  // ---------- Data ----------
  const loadGroup = useCallback(async () => {
    if (!getToken()) {
      navigate("/login");
      return;
    }

    try {
      const response = await fetch(`${API_URL}/api/groups/my-groups`, {
        headers: authHeaders(),
      });
      const data = await response.json();

      if (!response.ok) throw new Error(data.message || "Unable to load groups.");

      const groups = Array.isArray(data) ? data : data.groups || [];
      const currentGroup = groups.find(
        (item) => String(item.id) === String(groupId)
      );

      if (!currentGroup) {
        throw new Error("Group not found or you are not a group member.");
      }
      if (String(currentGroup.role).toUpperCase() !== "LEADER") {
        throw new Error("Only the group leader can access live tracking.");
      }

      setGroup(currentGroup);
    } catch (err) {
      setError(err.message || "Unable to load group.");
    }
  }, [groupId, navigate, authHeaders]);

  const fetchMembers = useCallback(
    async (showLoader = false) => {
      if (requestInProgressRef.current) return;
      requestInProgressRef.current = true;
      if (showLoader) setRefreshing(true);

      try {
        const response = await fetch(
          `${API_URL}/api/groups/${groupId}/live-locations`,
          { headers: authHeaders(), cache: "no-store" }
        );
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Unable to fetch live locations.");
        }

        setMembers(Array.isArray(data.members) ? data.members : []);
        setError("");
      } catch (err) {
        setError(err.message || "Unable to refresh locations.");
      } finally {
        requestInProgressRef.current = false;
        setRefreshing(false);
        setLoading(false);
      }
    },
    [groupId, authHeaders]
  );

  // ---------- Map init (once) ----------
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: MAP_STYLE,
      center: DEFAULT_CENTER,
      zoom: 11,
      minZoom: 3,
      maxZoom: 19,
      attributionControl: { compact: true },
      renderWorldCopies: false,
    });

    map.addControl(
      new maplibregl.NavigationControl({ showCompass: true, showZoom: true }),
      "bottom-right"
    );
    map.addControl(new maplibregl.ScaleControl(), "bottom-left");

    map.on("load", () => setMapReady(true));
    map.on("error", (e) => console.warn("MapLibre error:", e.error || e));

    mapRef.current = map;

    return () => {
      markersRef.current.forEach((marker) => marker.remove());
      markersRef.current.clear();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    loadGroup();
    fetchMembers();
  }, [loadGroup, fetchMembers]);

  useEffect(() => {
    const interval = setInterval(() => fetchMembers(), 3000);
    return () => clearInterval(interval);
  }, [fetchMembers]);

  // ---------- Markers ----------
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const liveMembers = members.filter(isLive);
    const activeIds = new Set();

    liveMembers.forEach((member) => {
      const id = String(member.id);
      activeIds.add(id);

      const coordinates = [Number(member.longitude), Number(member.latitude)];
      let marker = markersRef.current.get(id);

      if (!marker) {
        const element = document.createElement("div");
        element.className = "glm-marker";
        element.innerHTML = `<span>${getInitials(member.full_name)}</span>`;
        element.title = member.full_name || "Group member";
        element.addEventListener("click", (e) => {
          e.stopPropagation();
          setSelectedId(id);
          setPanelOpen(true);
        });

        marker = new maplibregl.Marker({ element, anchor: "center" })
          .setLngLat(coordinates)
          .addTo(map);

        markersRef.current.set(id, marker);
      } else {
        marker.setLngLat(coordinates);
      }
    });

    markersRef.current.forEach((marker, id) => {
      if (!activeIds.has(id)) {
        marker.remove();
        markersRef.current.delete(id);
      }
    });

    // Fit map once on first locations
    if (liveMembers.length > 0 && !initialFitDoneRef.current) {
      if (liveMembers.length === 1) {
        map.flyTo({
          center: [
            Number(liveMembers[0].longitude),
            Number(liveMembers[0].latitude),
          ],
          zoom: 15,
          duration: 800,
        });
      } else {
        const bounds = new maplibregl.LngLatBounds();
        liveMembers.forEach((m) =>
          bounds.extend([Number(m.longitude), Number(m.latitude)])
        );
        map.fitBounds(bounds, { padding: 100, maxZoom: 15, duration: 800 });
      }
      initialFitDoneRef.current = true;
    }
  }, [members, mapReady]);

  // Highlight selected marker
  useEffect(() => {
    markersRef.current.forEach((marker, id) => {
      marker
        .getElement()
        .classList.toggle("selected", String(id) === String(selectedId));
    });
  }, [selectedId, members, mapReady]);

  // ---------- Actions ----------
  const focusMember = (member) => {
    if (!isLive(member)) return;

    setSelectedId(String(member.id));

    mapRef.current?.flyTo({
      center: [Number(member.longitude), Number(member.latitude)],
      zoom: 16,
      speed: 1.2,
      curve: 1.4,
      essential: true,
    });
  };

  // ---------- UI ----------
  return (
    <div className="glm-page">
      {/* Full-screen map */}
      <div ref={mapContainerRef} className="glm-map" />

      {!mapReady && (
        <div className="glm-loading">
          <div className="map-loader" />
          <strong>Loading map...</strong>
        </div>
      )}

      {/* Top-left floating bar */}
      <div className="glm-topbar">
        <button
          className="glm-icon-btn"
          onClick={() => navigate(`/account/groups/${groupId}`)}
          aria-label="Back to group"
        >
          <ArrowLeft size={20} />
        </button>

        <div className="glm-title">
          <h1>{group?.group_name || "Live Tracking"}</h1>
          <span className="glm-live">
            <span /> LIVE · {sharingCount}/{members.length} sharing
          </span>
        </div>
      </div>

      {/* Top-right controls */}
      <div className="glm-actions">
        <button
          className="glm-icon-btn"
          onClick={() => fetchMembers(true)}
          disabled={refreshing}
          aria-label="Refresh"
        >
          <RefreshCw size={19} className={refreshing ? "refresh-spinning" : ""} />
        </button>

        <button
          className={`glm-toggle ${panelOpen ? "active" : ""}`}
          onClick={() => setPanelOpen((open) => !open)}
        >
          <Users size={19} />
          <span>Members</span>
          <b>{members.length}</b>
        </button>
      </div>

      {error && (
        <div className="glm-error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {mapReady && sharingCount === 0 && !loading && (
        <div className="glm-empty">
          <MapPin size={24} />
          <strong>No live locations yet</strong>
          <span>Members must start their tour and enable location sharing.</span>
        </div>
      )}

      {/* Sliding members panel */}
      <aside className={`glm-panel ${panelOpen ? "open" : ""}`}>
        <div className="glm-panel-head">
          <div>
            <h2>Group Members</h2>
            <p>{sharingCount} sharing live location</p>
          </div>
          <button
            className="glm-icon-btn small"
            onClick={() => setPanelOpen(false)}
            aria-label="Close members"
          >
            <X size={18} />
          </button>
        </div>

        <div className="glm-list">
          {loading && members.length === 0 ? (
            <div className="glm-note">Loading members...</div>
          ) : members.length === 0 ? (
            <div className="glm-note">No members found.</div>
          ) : (
            members.map((member) => {
              const sharing = hasSharingEnabled(member.sharing_enabled);
              const live = isLive(member);
              const isSelected = String(selectedId) === String(member.id);

              return (
                <button
                  type="button"
                  key={member.id}
                  className={`glm-member ${isSelected ? "selected" : ""}`}
                  onClick={() => focusMember(member)}
                  disabled={!live}
                >
                  <div className="glm-avatar">{getInitials(member.full_name)}</div>

                  <div className="glm-member-info">
                    <strong>{member.full_name || "Group Member"}</strong>
                    <span>
                      {String(member.role).toUpperCase() === "LEADER"
                        ? "Group Leader"
                        : "Member"}
                    </span>
                    <small>
                      {live
                        ? `Updated: ${formatLastUpdate(member.updated_at)}`
                        : !sharing
                          ? "Location sharing disabled"
                          : "Location unavailable"}
                    </small>
                  </div>

                  <span className={`glm-status ${live ? "online" : "offline"}`} />
                </button>
              );
            })
          )}
        </div>

        {selectedMember && isLive(selectedMember) && (
          <div className="glm-details">
            <div className="glm-details-head">
              <h3>{selectedMember.full_name}</h3>
              <button
                className="glm-clear"
                onClick={() => setSelectedId(null)}
              >
                Clear
              </button>
            </div>
            <p>Lat: {Number(selectedMember.latitude).toFixed(6)}</p>
            <p>Lng: {Number(selectedMember.longitude).toFixed(6)}</p>
            {selectedMember.accuracy != null && (
              <p>Accuracy: {selectedMember.accuracy} m</p>
            )}
            <p>Updated: {formatLastUpdate(selectedMember.updated_at)}</p>
          </div>
        )}
      </aside>
    </div>
  );
}