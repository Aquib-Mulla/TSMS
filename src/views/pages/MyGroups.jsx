
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
    Users,
    Plus,
    UserPlus,
    Copy,
    ArrowRight,
    X,
    RefreshCw,
    UsersRound,
    ShieldCheck,
    Clock,
    Search,
    Compass,
    Trash2,
    LogOut
} from "lucide-react";

import "../../style/style.css";

// =====================================================
// API CONFIGURATION
// =====================================================

const API_URL = import.meta.env.VITE_API_URL || "";

// =====================================================
// COMMON API REQUEST FUNCTION
// =====================================================

async function groupRequest(path, options = {}) {
    const token = localStorage.getItem("token");

    if (!token) {
        throw new Error("Please login first");
    }

    const response = await fetch(
        `${API_URL}/api/groups${path}`,
        {
            ...options,
            credentials: "include",
            headers: {
                ...(options.headers || {}),
                Authorization: `Bearer ${token}`,
                ...(options.body
                    ? { "Content-Type": "application/json" }
                    : {})
            }
        }
    );

    const responseText = await response.text();

    let data = {};

    try {
        data = responseText ? JSON.parse(responseText) : {};
    } catch {
        throw new Error("Invalid server response");
    }

    if (!response.ok) {
        throw new Error(
            data.message ||
            data.error ||
            "Something went wrong"
        );
    }

    return data;
}

// =====================================================
// MAIN COMPONENT
// =====================================================

const MyGroups = () => {

    const navigate = useNavigate();

    // States
    const [groups, setGroups] = useState([]);
    const [loading, setLoading] = useState(true);

    const [modal, setModal] = useState("");

    const [groupName, setGroupName] = useState("");
    const [groupCode, setGroupCode] = useState("");

    const [search, setSearch] = useState("");

    const [submitting, setSubmitting] = useState(false);

    const [message, setMessage] = useState("");
    const [error, setError] = useState("");

    // =================================================
    // FETCH GROUPS
    // =================================================

    const fetchGroups = async () => {
        try {
            setLoading(true);
            setError("");

            const data = await groupRequest("/my-groups");

            setGroups(data.groups || []);

        } catch (err) {
            console.error("Group fetch error:", err);
            setError(err.message || "Unable to load groups");

        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchGroups();
    }, []);

    // =================================================
    // CREATE GROUP
    // =================================================

    const handleCreateGroup = async (e) => {
        e.preventDefault();

        if (!groupName.trim()) {
            setError("Please enter a group name");
            return;
        }

        try {
            setSubmitting(true);
            setError("");

            await groupRequest("/create", {
                method: "POST",
                body: JSON.stringify({
                    group_name: groupName.trim()
                })
            });

            setMessage("Your group was created successfully!");

            setGroupName("");
            setModal("");

            await fetchGroups();

        } catch (err) {
            setError(err.message);

        } finally {
            setSubmitting(false);
        }
    };

    // =================================================
    // JOIN GROUP
    // =================================================

    const handleJoinGroup = async (e) => {
        e.preventDefault();

        if (!groupCode.trim()) {
            setError("Please enter the invitation code");
            return;
        }

        try {
            setSubmitting(true);
            setError("");

            await groupRequest("/join", {
                method: "POST",
                body: JSON.stringify({
                    group_code: groupCode.trim().toUpperCase()
                })
            });

            setMessage("You successfully joined the group!");

            setGroupCode("");
            setModal("");

            await fetchGroups();

        } catch (err) {
            setError(err.message);

        } finally {
            setSubmitting(false);
        }
    };

    // =================================================
    // DELETE GROUP - LEADER ONLY
    // =================================================

    const handleDeleteGroup = async (group) => {

        const confirmed = window.confirm(
            `Are you sure you want to delete "${group.group_name}"?\n\nThis action will remove the group and all its members permanently.`
        );

        if (!confirmed) return;

        try {
            setSubmitting(true);
            setError("");
            setMessage("");

            await groupRequest(`/${group.id}`, {
                method: "DELETE"
            });

            setMessage("Group deleted successfully!");

            await fetchGroups();

        } catch (err) {
            setError(err.message);

        } finally {
            setSubmitting(false);
        }
    };

    // =================================================
    // LEAVE GROUP - MEMBER ONLY
    // =================================================

    const handleLeaveGroup = async (group) => {

        const confirmed = window.confirm(
            `Are you sure you want to leave "${group.group_name}"?`
        );

        if (!confirmed) return;

        try {
            setSubmitting(true);
            setError("");
            setMessage("");

            await groupRequest(`/${group.id}/leave`, {
                method: "DELETE"
            });

            setMessage("You have left the group successfully!");

            await fetchGroups();

        } catch (err) {
            setError(err.message);

        } finally {
            setSubmitting(false);
        }
    };

    // =================================================
    // COPY INVITATION CODE
    // =================================================

    const copyCode = async (code) => {
        try {
            await navigator.clipboard.writeText(code);

            setMessage("Invitation code copied!");

        } catch {
            setError("Unable to copy invitation code");
        }
    };

    // =================================================
    // SEARCH GROUPS
    // =================================================

    const filteredGroups = groups.filter((group) => {
        const name = (group.group_name || "").toLowerCase();
        const code = (group.group_code || "").toLowerCase();

        const searchValue = search.toLowerCase();

        return (
            name.includes(searchValue) ||
            code.includes(searchValue)
        );
    });

    // =================================================
    // STATISTICS
    // =================================================

    const activeGroups = groups.filter(
        (group) => group.status === "ACTIVE"
    ).length;

    const totalMembers = groups.reduce(
        (total, group) =>
            total + Number(group.total_members || 0),
        0
    );

    // =================================================
    // CLOSE MODAL
    // =================================================

    const closeModal = () => {
        if (submitting) return;

        setModal("");
        setError("");
    };

    // =================================================
    // RENDER
    // =================================================

    return (
        <div className="my-groups-page">

            {/* =========================================
                PAGE HEADER
            ========================================= */}

            <div className="groups-header">

                <div>

                    <div className="groups-breadcrumb">
                        <Compass size={15} />

                        <span>TourSafe</span>
                        <span>/</span>
                        <span>My Account</span>
                        <span>/</span>
                        <span>Groups</span>
                    </div>

                    <h1>My Travel Groups</h1>

                    <p>
                        Stay connected with your travel companions
                        and share your journey safely.
                    </p>

                </div>

                <button
                    className="refresh-groups-btn"
                    onClick={fetchGroups}
                    disabled={loading || submitting}
                >
                    <RefreshCw
                        size={17}
                        className={loading ? "refresh-spinning" : ""}
                    />

                    Refresh
                </button>

            </div>

            {/* =========================================
                SUCCESS MESSAGE
            ========================================= */}

            {message && (
                <div className="groups-success-message">

                    <ShieldCheck size={19} />

                    <span>{message}</span>

                    <button
                        onClick={() => setMessage("")}
                    >
                        <X size={17} />
                    </button>

                </div>
            )}

            {/* =========================================
                ERROR MESSAGE
            ========================================= */}

            {error && !modal && (
                <div className="groups-error-message">

                    <span>{error}</span>

                    <button
                        onClick={() => setError("")}
                    >
                        <X size={17} />
                    </button>

                </div>
            )}

            {/* =========================================
                STATISTICS
            ========================================= */}

            <div className="groups-stats-grid">

                <div className="groups-stat-card">

                    <div className="groups-stat-icon teal">
                        <UsersRound size={23} />
                    </div>

                    <div>
                        <span>Total Groups</span>
                        <h2>{groups.length}</h2>
                    </div>

                </div>

                <div className="groups-stat-card">

                    <div className="groups-stat-icon green">
                        <ShieldCheck size={23} />
                    </div>

                    <div>
                        <span>Active Groups</span>
                        <h2>{activeGroups}</h2>
                    </div>

                </div>

                <div className="groups-stat-card">

                    <div className="groups-stat-icon blue">
                        <Users size={23} />
                    </div>

                    <div>
                        <span>Total Members</span>
                        <h2>{totalMembers}</h2>
                    </div>

                </div>

            </div>

            {/* =========================================
                CREATE / JOIN ACTION SECTION
            ========================================= */}

            <div className="groups-action-section">

                <div className="groups-action-content">

                    <div className="groups-action-icon">
                        <UsersRound size={29} />
                    </div>

                    <div>
                        <h2>Travel together, stay safer</h2>

                        <p>
                            Create a travel group or join your friends
                            using their invitation code.
                        </p>
                    </div>

                </div>

                <div className="groups-action-buttons">

                    <button
                        className="create-group-btn"
                        onClick={() => {
                            setError("");
                            setModal("create");
                        }}
                        disabled={submitting}
                    >
                        <Plus size={19} />
                        Create Group
                    </button>

                    <button
                        className="join-group-btn"
                        onClick={() => {
                            setError("");
                            setModal("join");
                        }}
                        disabled={submitting}
                    >
                        <UserPlus size={19} />
                        Join Group
                    </button>

                </div>

            </div>

            {/* =========================================
                GROUP LIST
            ========================================= */}

            <div className="groups-list-section">

                <div className="groups-list-header">

                    <div>
                        <h2>Your Groups</h2>

                        <p>
                            Manage your travel groups and members.
                        </p>
                    </div>

                    <div className="groups-search">

                        <Search size={17} />

                        <input
                            type="text"
                            placeholder="Search groups..."
                            value={search}
                            onChange={(e) =>
                                setSearch(e.target.value)
                            }
                        />

                        {search && (
                            <button
                                onClick={() => setSearch("")}
                                aria-label="Clear search"
                            >
                                <X size={16} />
                            </button>
                        )}

                    </div>

                </div>

                {/* LOADING */}

                {loading ? (

                    <div className="groups-loading">

                        <RefreshCw
                            className="refresh-spinning"
                            size={29}
                        />

                        <p>Loading your groups...</p>

                    </div>

                ) : filteredGroups.length === 0 ? (

                    /* EMPTY STATE */

                    <div className="groups-empty-state">

                        <div className="empty-groups-icon">
                            <UsersRound size={40} />
                        </div>

                        <h3>
                            {search
                                ? "No groups found"
                                : "No travel groups yet"}
                        </h3>

                        <p>
                            {search
                                ? "Try searching with another group name or code."
                                : "Create your first travel group or join an existing one to get started."}
                        </p>

                        {!search && (
                            <button
                                className="create-group-btn"
                                onClick={() => setModal("create")}
                            >
                                <Plus size={18} />
                                Create Your First Group
                            </button>
                        )}

                    </div>

                ) : (

                    /* GROUP CARDS */

                    <div className="groups-card-grid">

                        {filteredGroups.map((group) => (

                            <div
                                className="travel-group-card"
                                key={group.id}
                            >

                                {/* CARD HEADER */}

                                <div className="group-card-top">

                                    <div className="group-card-icon">
                                        <UsersRound size={25} />
                                    </div>

                                    <span
                                        className={`group-status ${
                                            group.status === "ACTIVE"
                                                ? "status-active"
                                                : "status-completed"
                                        }`}
                                    >
                                        <span className="status-dot"></span>
                                        {group.status}
                                    </span>

                                </div>

                                {/* GROUP NAME */}

                                <h3>{group.group_name}</h3>

                                {/* GROUP DETAILS */}

                                <div className="group-card-info">

                                    <div>
                                        <Users size={16} />

                                        <span>
                                            {group.total_members || 0} Members
                                        </span>
                                    </div>

                                    <div>
                                        <ShieldCheck size={16} />

                                        <span>
                                            {group.role === "LEADER"
                                                ? "Group Leader"
                                                : "Member"}
                                        </span>
                                    </div>

                                    <div>
                                        <Clock size={16} />

                                        <span>
                                            Joined{" "}
                                            {group.joined_at
                                                ? new Date(
                                                    group.joined_at
                                                ).toLocaleDateString()
                                                : group.created_at
                                                    ? new Date(
                                                        group.created_at
                                                    ).toLocaleDateString()
                                                    : "Recently"}
                                        </span>
                                    </div>

                                </div>

                                {/* INVITATION CODE */}

                                <div className="group-invitation-code">

                                    <div>
                                        <span>Invitation Code</span>

                                        <strong>
                                            {group.group_code}
                                        </strong>
                                    </div>

                                    <button
                                        onClick={() =>
                                            copyCode(group.group_code)
                                        }
                                        title="Copy invitation code"
                                    >
                                        <Copy size={17} />
                                    </button>

                                </div>

                                {/* ACTION BUTTONS */}

                                <div className="group-card-actions">

                                    <button
                                        className="view-group-btn"
                                        onClick={() =>
                                            navigate(
                                                `/account/groups/${group.id}`
                                            )
                                        }
                                    >
                                        View Group

                                        <ArrowRight size={18} />
                                    </button>

                                    {group.role === "LEADER" ? (

                                        <button
                                            className="delete-group-btn"
                                            onClick={() =>
                                                handleDeleteGroup(group)
                                            }
                                            disabled={submitting}
                                        >
                                            <Trash2 size={16} />

                                            Delete Group
                                        </button>

                                    ) : (

                                        <button
                                            className="leave-group-btn"
                                            onClick={() =>
                                                handleLeaveGroup(group)
                                            }
                                            disabled={submitting}
                                        >
                                            <LogOut size={16} />

                                            Leave Group
                                        </button>

                                    )}

                                </div>

                            </div>

                        ))}

                    </div>

                )}

            </div>

            {/* =========================================
                CREATE / JOIN MODAL
            ========================================= */}

            {modal && (

                <div
                    className="groups-modal-overlay"
                    onMouseDown={(e) => {
                        if (e.target === e.currentTarget) {
                            closeModal();
                        }
                    }}
                >

                    <div className="groups-modal">

                        {/* MODAL HEADER */}

                        <div className="groups-modal-header">

                            <div className="modal-heading-icon">

                                {modal === "create"
                                    ? <Plus size={23} />
                                    : <UserPlus size={23} />}

                            </div>

                            <button
                                onClick={closeModal}
                                disabled={submitting}
                            >
                                <X size={21} />
                            </button>

                        </div>

                        {/* MODAL TITLE */}

                        <h2>
                            {modal === "create"
                                ? "Create Travel Group"
                                : "Join Travel Group"}
                        </h2>

                        <p>
                            {modal === "create"
                                ? "Create a group and invite your travel companions."
                                : "Enter the invitation code shared by your group leader."}
                        </p>

                        {/* FORM */}

                        <form
                            onSubmit={
                                modal === "create"
                                    ? handleCreateGroup
                                    : handleJoinGroup
                            }
                        >

                            <label>
                                {modal === "create"
                                    ? "Group Name"
                                    : "Invitation Code"}
                            </label>

                            <input
                                type="text"
                                placeholder={
                                    modal === "create"
                                        ? "e.g. Mumbai Trip"
                                        : "e.g. TS12AB34"
                                }
                                value={
                                    modal === "create"
                                        ? groupName
                                        : groupCode
                                }
                                onChange={(e) => {

                                    if (modal === "create") {
                                        setGroupName(e.target.value);
                                    } else {
                                        setGroupCode(
                                            e.target.value.toUpperCase()
                                        );
                                    }

                                    setError("");
                                }}
                                maxLength={
                                    modal === "create" ? 100 : 20
                                }
                                required
                                autoFocus
                            />

                            {error && (
                                <div className="modal-error">
                                    {error}
                                </div>
                            )}

                            <button
                                type="submit"
                                className="modal-submit-btn"
                                disabled={submitting}
                            >
                                {submitting
                                    ? "Please wait..."
                                    : modal === "create"
                                        ? "Create Group"
                                        : "Join Group"}
                            </button>

                        </form>

                    </div>

                </div>

            )}

        </div>
    );
};

export default MyGroups;
