
import React, {
    useEffect,
    useState,
    useCallback,
    useRef
} from "react";

import { useNavigate, useParams } from "react-router-dom";

import {
    ArrowLeft,
    Users,
    MapPin,
    ShieldCheck,
    UserRound,
    Navigation,
    RefreshCw,
    AlertCircle,
    LoaderCircle,
    RadioTower,
    Power,
    PowerOff
} from "lucide-react";

import "../../style/style.css";

const API_URL = import.meta.env.VITE_API_URL || "";

const GroupDetail = () => {
    const navigate = useNavigate();
    const { groupId } = useParams();

    // =========================================
    // STATES
    // =========================================

    const [group, setGroup] = useState(null);
    const [members, setMembers] = useState([]);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [sharingLoading, setSharingLoading] = useState(false);
    const [groupSharingLoading, setGroupSharingLoading] = useState(false);

    const [sharingMessage, setSharingMessage] = useState("");

    // =========================================
    // GPS REFERENCES
    // =========================================

    const gpsWatchIdRef = useRef(null);

    // =========================================
    // AUTHENTICATION
    // =========================================

    const getToken = () => localStorage.getItem("token");

    const getCurrentUserId = () => {
        try {
            const token = getToken();

            if (!token) return null;

            const base64Payload = token.split(".")[1]
                .replace(/-/g, "+")
                .replace(/_/g, "/");

            const payload = JSON.parse(atob(base64Payload));

            return (
                payload.id ??
                payload.userId ??
                payload.user_id ??
                null
            );
        } catch (err) {
            console.error("Unable to decode user token:", err);
            return null;
        }
    };

    const currentUserId = getCurrentUserId();

    const isLeader =
        String(group?.role || "").toUpperCase() === "LEADER";

    // =========================================
    // SHARING STATUS
    // =========================================

    const groupSharingEnabled =
        group?.allow_location_sharing === true ||
        group?.allow_location_sharing === 1 ||
        group?.allow_location_sharing === "1";

    const ownMember = members.find((member) =>
        String(member.user_id ?? member.id) ===
        String(currentUserId)
    );

    const sharingEnabled =
        ownMember?.sharing_enabled === true ||
        ownMember?.sharing_enabled === 1 ||
        ownMember?.sharing_enabled === "1";

    // =========================================
    // FETCH GROUP DETAILS
    // =========================================

    const fetchGroupDetails = useCallback(async () => {
        try {
            setLoading(true);
            setError("");

            const token = getToken();

            if (!token) {
                navigate("/login");
                return;
            }

            const headers = {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json"
            };

            const groupResponse = await fetch(
                `${API_URL}/api/groups/my-groups`,
                { headers }
            );

            const groupData = await groupResponse.json();

            if (!groupResponse.ok) {
                throw new Error(
                    groupData.message || "Unable to fetch groups."
                );
            }

            const groupList = Array.isArray(groupData)
                ? groupData
                : groupData.groups || [];

            const selectedGroup = groupList.find(
                (item) =>
                    String(item.id) === String(groupId)
            );

            if (!selectedGroup) {
                throw new Error(
                    "Group not found or you are not a member of this group."
                );
            }

            setGroup(selectedGroup);

            const memberResponse = await fetch(
                `${API_URL}/api/groups/${groupId}/members`,
                { headers }
            );

            const memberData = await memberResponse.json();

            if (!memberResponse.ok) {
                throw new Error(
                    memberData.message ||
                    "Unable to fetch group members."
                );
            }

            setMembers(memberData.members || []);

        } catch (err) {
            console.error("Group details error:", err);
            setError(err.message || "Something went wrong.");
        } finally {
            setLoading(false);
        }
    }, [groupId, navigate]);

    useEffect(() => {
        fetchGroupDetails();
    }, [fetchGroupDetails]);

    // Clear the browser GPS watcher when this page unmounts.
    useEffect(() => {
        return () => {
            if (gpsWatchIdRef.current !== null) {
                navigator.geolocation?.clearWatch(
                    gpsWatchIdRef.current
                );

                gpsWatchIdRef.current = null;
            }
        };
    }, []);

    // =========================================
    // UPDATE LOCAL MEMBER SHARING STATUS
    // =========================================

    const updateOwnSharingStatus = (enabled) => {
        setMembers((previousMembers) =>
            previousMembers.map((member) => {
                const memberId = member.user_id ?? member.id;

                if (String(memberId) === String(currentUserId)) {
                    return {
                        ...member,
                        sharing_enabled: enabled ? 1 : 0
                    };
                }

                return member;
            })
        );
    };

    // =========================================
    // SEND GROUP GPS LOCATION
    // =========================================

    const sendGroupLocation = async (position) => {
        const latitude = position.coords.latitude;
        const longitude = position.coords.longitude;
        const accuracy = position.coords.accuracy;

        const response = await fetch(
            `${API_URL}/api/groups/${groupId}/location`,
            {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${getToken()}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    latitude,
                    longitude,
                    accuracy
                })
            }
        );

        const data = await response.json();

        if (!response.ok || data.success === false) {
            throw new Error(
                data.message || "Unable to update group location."
            );
        }

        return data;
    };

    // =========================================
    // GROUP LEADER SHARING CONTROL
    // =========================================

    const toggleGroupSharing = async () => {
        try {
            setGroupSharingLoading(true);
            setSharingMessage("");

            const response = await fetch(
                `${API_URL}/api/groups/${groupId}/location-sharing`,
                {
                    method: "PATCH",
                    headers: {
                        Authorization: `Bearer ${getToken()}`,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        enabled: !groupSharingEnabled
                    })
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.message || "Unable to update group sharing."
                );
            }

            setSharingMessage(
                data.message || "Group sharing permission updated."
            );

            await fetchGroupDetails();

        } catch (err) {
            console.error("Group sharing error:", err);

            setSharingMessage(
                err.message || "Something went wrong."
            );
        } finally {
            setGroupSharingLoading(false);
        }
    };

    // =========================================
    // STOP PERSONAL GPS SHARING
    // =========================================

    const stopLocationSharing = async () => {
        if (gpsWatchIdRef.current !== null) {
            navigator.geolocation.clearWatch(
                gpsWatchIdRef.current
            );

            gpsWatchIdRef.current = null;
        }

        const response = await fetch(
            `${API_URL}/api/groups/${groupId}/sharing`,
            {
                method: "PATCH",
                headers: {
                    Authorization: `Bearer ${getToken()}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    enabled: false
                })
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.message || "Unable to stop location sharing."
            );
        }

        updateOwnSharingStatus(false);

        setSharingMessage(
            "Live location sharing stopped successfully."
        );
    };

    // =========================================
    // START PERSONAL GPS SHARING
    // =========================================

    const startLocationSharing = async () => {
        if (!navigator.geolocation) {
            throw new Error(
                "GPS is not supported by this device or browser."
            );
        }

        // Members require the leader's permission.
        // The leader can share their own location independently.
        if (!isLeader && !groupSharingEnabled) {
            throw new Error(
                "The group leader has not enabled location sharing yet."
            );
        }

        // Enable this user's sharing in the group.
        const enableResponse = await fetch(
            `${API_URL}/api/groups/${groupId}/sharing`,
            {
                method: "PATCH",
                headers: {
                    Authorization: `Bearer ${getToken()}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    enabled: true
                })
            }
        );

        const enableData = await enableResponse.json();

        if (!enableResponse.ok) {
            throw new Error(
                enableData.message ||
                "Unable to enable location sharing."
            );
        }

        updateOwnSharingStatus(true);

        // Get the first GPS position.
        const position = await new Promise((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(
                resolve,
                reject,
                {
                    enableHighAccuracy: true,
                    maximumAge: 0,
                    timeout: 20000
                }
            );
        });

        // Send the first location immediately.
        await sendGroupLocation(position);

        // Remove an older GPS watcher if one exists.
        if (gpsWatchIdRef.current !== null) {
            navigator.geolocation.clearWatch(
                gpsWatchIdRef.current
            );
        }

        // Continue sending GPS updates.
        gpsWatchIdRef.current = navigator.geolocation.watchPosition(
            async (updatedPosition) => {
                try {
                    await sendGroupLocation(updatedPosition);

                    console.log(
                        "Group GPS location updated:",
                        updatedPosition.coords.latitude,
                        updatedPosition.coords.longitude
                    );
                } catch (err) {
                    console.error(
                        "Group GPS update failed:",
                        err
                    );
                }
            },
            (gpsError) => {
                console.error("GPS watch error:", gpsError);

                setSharingMessage(
                    "GPS signal unavailable. Please check location permission."
                );
            },
            {
                enableHighAccuracy: true,
                maximumAge: 0,
                timeout: 30000
            }
        );

        setSharingMessage(
            "Live location sharing started. Your group leader can now see your location."
        );
    };

    // =========================================
    // PERSONAL LOCATION SHARING BUTTON
    // =========================================

    const toggleLocationSharing = async () => {
        try {
            setSharingLoading(true);
            setSharingMessage("");

            if (sharingEnabled) {
                await stopLocationSharing();
            } else {
                await startLocationSharing();
            }

        } catch (err) {
            console.error("Location sharing error:", err);

            // If GPS startup fails after enabling sharing,
            // turn the sharing permission back off.
            if (!sharingEnabled) {
                try {
                    await fetch(
                        `${API_URL}/api/groups/${groupId}/sharing`,
                        {
                            method: "PATCH",
                            headers: {
                                Authorization: `Bearer ${getToken()}`,
                                "Content-Type": "application/json"
                            },
                            body: JSON.stringify({
                                enabled: false
                            })
                        }
                    );

                    updateOwnSharingStatus(false);
                } catch (rollbackError) {
                    console.error(
                        "Unable to reset sharing status:",
                        rollbackError
                    );
                }
            }

            setSharingMessage(
                err.message || "Unable to update location sharing."
            );

        } finally {
            setSharingLoading(false);
        }
    };

    // =========================================
    // DATE FORMAT
    // =========================================

    const formatDate = (date) => {
        if (!date) return "Not available";

        return new Date(date).toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "long",
            year: "numeric"
        });
    };

    // =========================================
    // LOADING SCREEN
    // =========================================

    if (loading) {
        return (
            <div className="group-detail-page group-loading">
                <LoaderCircle
                    className="loading-icon"
                    size={35}
                />
                <p>Loading group details...</p>
            </div>
        );
    }

    // =========================================
    // ERROR SCREEN
    // =========================================

    if (error) {
        return (
            <div className="group-detail-page">
                <button
                    className="back-button"
                    onClick={() => navigate("/account/groups")}
                >
                    <ArrowLeft size={18} />
                    Back to Groups
                </button>

                <div className="group-error-card">
                    <AlertCircle size={35} />
                    <h2>Unable to Load Group</h2>
                    <p>{error}</p>

                    <button onClick={fetchGroupDetails}>
                        <RefreshCw size={16} />
                        Try Again
                    </button>
                </div>
            </div>
        );
    }

    // =========================================
    // MAIN PAGE
    // =========================================

    return (
        <div className="group-detail-page">

            {/* HEADER */}

            <div className="group-detail-header">
                <button
                    className="back-button"
                    onClick={() => navigate("/account/groups")}
                >
                    <ArrowLeft size={18} />
                    Back to Groups
                </button>

                <h1>{group.group_name}</h1>

                <p>
                    View your group information and registered members.
                </p>
            </div>

            {/* GROUP INFORMATION AND MEMBERS */}

            <div className="group-detail-grid">

                {/* GROUP INFORMATION */}

                <div className="group-info-card">
                    <div className="group-card-heading">
                        <Users size={22} />
                        <h2>Group Information</h2>
                    </div>

                    <div className="group-info-item">
                        <span>Group Name</span>
                        <strong>{group.group_name}</strong>
                    </div>

                    <div className="group-info-item">
                        <span>Group Code</span>
                        <strong>{group.group_code || "Not available"}</strong>
                    </div>

                    <div className="group-info-item">
                        <span>Group ID</span>
                        <strong>{group.id}</strong>
                    </div>

                    <div className="group-info-item">
                        <span>Created On</span>
                        <strong>{formatDate(group.created_at)}</strong>
                    </div>

                    <div className="group-info-item">
                        <span>Status</span>
                        <strong className="group-active-status">
                            {group.status || "Active"}
                        </strong>
                    </div>
                </div>

                {/* GROUP MEMBERS */}

                <div className="group-members-card">
                    <div className="group-card-heading">
                        <Users size={22} />
                        <h2>Group Members</h2>
                        <span>{members.length}</span>
                    </div>

                    {members.length === 0 ? (
                        <p>No members found in this group.</p>
                    ) : (
                        members.map((member) => (
                            <div
                                className="group-member"
                                key={member.id}
                            >
                                <div className="member-avatar">
                                    <UserRound size={21} />
                                </div>

                                <div className="member-information">
                                    <strong>
                                        {member.full_name || "Unknown Tourist"}
                                    </strong>

                                    <span>{member.role || "Member"}</span>

                                    <small>
                                        {Number(member.sharing_enabled)
                                            ? "Location sharing enabled"
                                            : "Location sharing disabled"}
                                    </small>
                                </div>

                                <ShieldCheck
                                    size={20}
                                    className="member-shield"
                                />
                            </div>
                        ))
                    )}
                </div>
            </div>

            {/* GROUP LEADER SHARING PERMISSION */}

            {isLeader && (
                <div className="group-map-card">
                    <div className="group-card-heading">
                        <ShieldCheck size={22} />
                        <h2>Group Sharing Permission</h2>
                    </div>

                    <p>
                        As the group leader, you control whether
                        group members are allowed to share their
                        live GPS locations.
                    </p>

                    <div className="group-info-item">
                        <span>Group Sharing Status</span>

                        <strong
                            style={{
                                color: groupSharingEnabled
                                    ? "#0f766e"
                                    : "#dc2626"
                            }}
                        >
                            {groupSharingEnabled ? "ENABLED" : "DISABLED"}
                        </strong>
                    </div>

                    <button
                        className="group-location-button"
                        onClick={toggleGroupSharing}
                        disabled={groupSharingLoading}
                        style={{
                            background: groupSharingEnabled
                                ? "#dc2626"
                                : "#0f766e",
                            color: "#ffffff",
                            opacity: groupSharingLoading ? 0.6 : 1,
                            cursor: groupSharingLoading
                                ? "not-allowed"
                                : "pointer"
                        }}
                    >
                        {groupSharingLoading ? (
                            <LoaderCircle
                                size={18}
                                className="loading-icon"
                            />
                        ) : groupSharingEnabled ? (
                            <PowerOff size={18} />
                        ) : (
                            <Power size={18} />
                        )}

                        {groupSharingLoading
                            ? "Updating..."
                            : groupSharingEnabled
                                ? "Disable Group Location Sharing"
                                : "Enable Group Location Sharing"}
                    </button>

                    {sharingMessage && (
                        <p role="status" style={{ marginTop: "12px" }}>
                            {sharingMessage}
                        </p>
                    )}
                </div>
            )}

            {/* PERSONAL LOCATION SHARING */}

            <div className="group-map-card">
                <div className="group-card-heading">
                    <RadioTower size={22} />
                    <h2>My Live Location Sharing</h2>
                </div>

                <p>
                    Share your live GPS location with your group.
                    The group leader can view shared locations on
                    the group live map.
                </p>

                <div className="group-info-item">
                    <span>Personal Sharing Status</span>

                    <strong
                        style={{
                            color: sharingEnabled
                                ? "#0f766e"
                                : "#dc2626"
                        }}
                    >
                        {sharingEnabled
                            ? "ON - Sharing Enabled"
                            : "OFF - Not Sharing"}
                    </strong>
                </div>

                <button
                    className="group-location-button"
                    onClick={toggleLocationSharing}
                    disabled={
                        sharingLoading ||
                        !ownMember ||
                        (!isLeader && !groupSharingEnabled)
                    }
                    style={{
                        background: sharingEnabled
                            ? "#dc2626"
                            : "#0f766e",
                        color: "#ffffff",
                        opacity:
                            sharingLoading ||
                            !ownMember ||
                            (!isLeader && !groupSharingEnabled)
                                ? 0.6
                                : 1,
                        cursor:
                            sharingLoading ||
                            !ownMember ||
                            (!isLeader && !groupSharingEnabled)
                                ? "not-allowed"
                                : "pointer"
                    }}
                >
                    {sharingLoading ? (
                        <LoaderCircle
                            size={18}
                            className="loading-icon"
                        />
                    ) : sharingEnabled ? (
                        <PowerOff size={18} />
                    ) : (
                        <Power size={18} />
                    )}

                    {sharingLoading
                        ? "Updating..."
                        : sharingEnabled
                            ? "Stop Sharing Live Location"
                            : "Start Sharing Live Location"}
                </button>

                {!isLeader && !groupSharingEnabled && (
                    <p role="status">
                        Waiting for the group leader to enable
                        location sharing.
                    </p>
                )}

                {sharingMessage && (
                    <p role="status" style={{ marginTop: "12px" }}>
                        {sharingMessage}
                    </p>
                )}

                {!ownMember && (
                    <p>
                        Unable to identify your membership in this group.
                        Please refresh the page or check your login session.
                    </p>
                )}
            </div>

            {/* GROUP LIVE MAP - LEADER ONLY */}

            <div className="group-map-card">
                <div className="group-card-heading">
                    <MapPin size={22} />
                    <h2>Group Location Tracking</h2>
                </div>

                <p>
                    View the live GPS locations of your group members.
                </p>

                {isLeader ? (
                    <button
                        className="group-location-button"
                        onClick={() =>
                            navigate(
                                `/account/groups/${groupId}/live-map`
                            )
                        }
                        style={{
                            background: "#0f766e",
                            color: "#ffffff"
                        }}
                    >
                        <Navigation size={17} />
                        View Live Member Locations
                    </button>
                ) : (
                    <p>
                        Only the group leader can access the
                        group live tracking map.
                    </p>
                )}
            </div>
        </div>
    );
};

export default GroupDetail;
