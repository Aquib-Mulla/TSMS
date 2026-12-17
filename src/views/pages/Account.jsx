import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    UserRound,
    Mail,
    Phone,
    ShieldCheck,
    CalendarDays,
    Fingerprint,
    Pencil,
    Save,
    X
} from "lucide-react";
import "../../style/style.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

function Account() {
    const navigate = useNavigate();

    const [user, setUser] = useState(null);

    const [form, setForm] = useState({
        full_name: "",
        email: "",
        phone: ""
    });

    const [loading, setLoading] = useState(true);
    const [editing, setEditing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    async function loadAccount() {
        const token = localStorage.getItem("token");

        if (!token) {
            navigate("/login", { replace: true });
            return;
        }

        try {
            setLoading(true);
            setError("");

            const response = await fetch(`${API_URL}/api/account`, {
                method: "GET",
                headers: {
                    Authorization: `Bearer ${token}`
                }
            });

            const data = await response.json();

            if (response.status === 401) {
                localStorage.removeItem("token");
                localStorage.removeItem("user");
                localStorage.removeItem("userId");
                navigate("/login", { replace: true });
                return;
            }

            if (!response.ok) {
                throw new Error(
                    data.message || "Could not load account details."
                );
            }

            if (!data.user) {
                throw new Error("Account information was not returned.");
            }

            setUser(data.user);

            setForm({
                full_name: data.user.full_name || "",
                email: data.user.email || "",
                phone: data.user.phone || ""
            });

            localStorage.setItem("user", JSON.stringify(data.user));
        } catch (err) {
            setError(err.message || "Unable to connect to the server.");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadAccount();
    }, []);

    function handleChange(event) {
        const { name, value } = event.target;

        setForm((previous) => ({
            ...previous,
            [name]: value
        }));
    }

    function startEditing() {
        setForm({
            full_name: user.full_name || "",
            email: user.email || "",
            phone: user.phone || ""
        });

        setEditing(true);
        setError("");
        setSuccess("");
    }

    function cancelEditing() {
        setForm({
            full_name: user.full_name || "",
            email: user.email || "",
            phone: user.phone || ""
        });

        setEditing(false);
        setError("");
        setSuccess("");
    }

    async function handleSave(event) {
        event.preventDefault();

        const token = localStorage.getItem("token");

        if (!token) {
            navigate("/login", { replace: true });
            return;
        }

        try {
            setSaving(true);
            setError("");
            setSuccess("");

            const response = await fetch(`${API_URL}/api/account`, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({
                    full_name: form.full_name.trim(),
                    phone: form.phone.trim()
                })
            });

            const data = await response.json();

            if (response.status === 401) {
                localStorage.removeItem("token");
                localStorage.removeItem("user");
                localStorage.removeItem("userId");
                navigate("/login", { replace: true });
                return;
            }

            if (!response.ok) {
                throw new Error(
                    data.message || "Unable to update account."
                );
            }

            if (!data.user) {
                throw new Error("Updated account information was not returned.");
            }

            setUser(data.user);

            setForm({
                full_name: data.user.full_name || "",
                email: data.user.email || "",
                phone: data.user.phone || ""
            });

            localStorage.setItem("user", JSON.stringify(data.user));

            setEditing(false);
            setSuccess("Your account details have been updated.");
        } catch (err) {
            setError(err.message || "Unable to save changes.");
        } finally {
            setSaving(false);
        }
    }

    if (loading) {
        return (
            <div className="account-state">
                <div className="account-loader"></div>
                <p>Loading your account...</p>
            </div>
        );
    }

    if (!user) {
        return (
            <div className="account-state">
                <p>{error || "Account details are unavailable."}</p>

                <button
                    type="button"
                    className="account-retry-button"
                    onClick={loadAccount}
                >
                    Try again
                </button>
            </div>
        );
    }

    const initials = (user.full_name || "U")
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0])
        .join("")
        .toUpperCase();

    const registrationDate = user.created_at
        ? new Date(user.created_at).toLocaleDateString("en-IN", {
              day: "2-digit",
              month: "short",
              year: "numeric"
          })
        : "Not available";

    return (
        <div className="account-profile-content">

            {/* Profile summary */}
            <section className="account-profile-card">
                <div className="account-avatar">
                    {initials}
                </div>

                <div className="account-profile-info">
                    <h2>{user.full_name}</h2>
                    <p>{user.email}</p>

                    <span className="account-status">
                        <ShieldCheck size={15} />
                        Registered Tourist
                    </span>
                </div>

                <div className="account-tourist-id">
                    <span>TOURIST ID</span>
                    <strong>{user.tourist_id || "Not assigned"}</strong>
                </div>
            </section>

            {/* Feedback messages */}
            {error && (
                <div className="account-message account-error">
                    {error}
                </div>
            )}

            {success && (
                <div className="account-message account-success">
                    {success}
                </div>
            )}

            {/* Personal information */}
            <section className="account-details-card">
                <div className="account-section-heading">
                    <div>
                        <h2>Personal Information</h2>
                        <p>Keep your account details up to date.</p>
                    </div>

                    {!editing && (
                        <button
                            type="button"
                            className="account-edit-button"
                            onClick={startEditing}
                        >
                            <Pencil size={16} />
                            Edit profile
                        </button>
                    )}
                </div>

                <form onSubmit={handleSave}>
                    <div className="account-fields">

                        <label className="account-field">
                            <span>Full Name</span>

                            <div className="account-input-wrap">
                                <UserRound size={18} />

                                <input
                                    type="text"
                                    name="full_name"
                                    value={form.full_name}
                                    onChange={handleChange}
                                    disabled={!editing}
                                    maxLength={100}
                                    required
                                    autoComplete="name"
                                />
                            </div>
                        </label>

                        <label className="account-field">
                            <span>Email Address</span>

                            <div className="account-input-wrap">
                                <Mail size={18} />

                                <input
                                    type="email"
                                    name="email"
                                    value={form.email}
                                    disabled
                                    readOnly
                                />
                            </div>
                        </label>

                        <label className="account-field">
                            <span>Phone Number</span>

                            <div className="account-input-wrap">
                                <Phone size={18} />

                                <input
                                    type="tel"
                                    name="phone"
                                    value={form.phone}
                                    onChange={handleChange}
                                    disabled={!editing}
                                    maxLength={20}
                                    autoComplete="tel"
                                    placeholder="Enter phone number"
                                />
                            </div>
                        </label>

                        <div className="account-field">
                            <span>Tourist ID</span>

                            <div className="account-input-wrap account-readonly">
                                <Fingerprint size={18} />

                                <input
                                    value={user.tourist_id || "Not assigned"}
                                    disabled
                                    readOnly
                                />
                            </div>
                        </div>

                        <div className="account-field">
                            <span>Registration Date</span>

                            <div className="account-input-wrap account-readonly">
                                <CalendarDays size={18} />

                                <input
                                    value={registrationDate}
                                    disabled
                                    readOnly
                                />
                            </div>
                        </div>

                    </div>

                    {editing && (
                        <div className="account-form-actions">
                            <button
                                type="button"
                                className="account-cancel-button"
                                onClick={cancelEditing}
                                disabled={saving}
                            >
                                <X size={17} />
                                Cancel
                            </button>

                            <button
                                type="submit"
                                className="account-save-button"
                                disabled={saving}
                            >
                                <Save size={17} />
                                {saving ? "Saving..." : "Save changes"}
                            </button>
                        </div>
                    )}
                </form>
            </section>

            <div className="account-security-note">
                <ShieldCheck size={17} />
                <span>
                    Your account information is retrieved from the TourSafe
                    database. Your password is never displayed on this page.
                </span>
            </div>

        </div>
    );
}

export default Account;