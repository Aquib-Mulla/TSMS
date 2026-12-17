import React from "react";
import { NavLink, useNavigate } from "react-router-dom";

import {
    ShieldAlert,
    UserRound,
    Users,
    Settings,
    LockKeyhole,
    LogOut,
    ArrowLeft
} from "lucide-react";

import "../../style/style.css";

const AccountSidebar = () => {
    const navigate = useNavigate();

    const handleLogout = () => {
        localStorage.removeItem("userId");
        localStorage.removeItem("user_id");
        localStorage.removeItem("loggedInUser");
        localStorage.removeItem("user");

        navigate("/login", { replace: true });
    };

    const menuItems = [
        { name: "My Account", path: "/account", icon: UserRound, end: true },
        { name: "My Groups", path: "/account/groups", icon: Users },
        { name: "Security", path: "/account/security", icon: LockKeyhole },
        { name: "Settings", path: "/account/settings", icon: Settings }
    ];

    return (
        <aside className="account-sidebar">

            <div className="account-sidebar-logo">
                <div className="account-logo-icon">
                    <ShieldAlert size={25} />
                </div>

                <div>
                    <h2>TourSafe</h2>
                    <span>Tourist Portal</span>
                </div>
            </div>

            <nav className="account-sidebar-nav">
                <p className="account-sidebar-section">ACCOUNT MENU</p>

                {menuItems.map((item) => {
                    const Icon = item.icon;

                    return (
                        <NavLink
                            key={item.path}
                            to={item.path}
                            end={item.end}
                            className={({ isActive }) =>
                                `account-sidebar-link ${isActive ? "active" : ""}`
                            }
                        >
                            <Icon size={20} />
                            <span>{item.name}</span>
                        </NavLink>
                    );
                })}
            </nav>

            <div className="account-sidebar-bottom">
                <button
                    className="account-sidebar-link"
                    onClick={() => navigate("/")}
                >
                    <ArrowLeft size={20} />
                    <span>Back to Home</span>
                </button>

                <button
                    className="account-sidebar-link account-logout"
                    onClick={handleLogout}
                >
                    <LogOut size={20} />
                    <span>Logout</span>
                </button>
            </div>

        </aside>
    );
};

export default AccountSidebar;