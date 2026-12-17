import React from "react";
import { Outlet } from "react-router-dom";
import Navbar from "../components/Navbar";
import AccountSidebar from "../components/AccountSidebar";
import "../../style/style.css";

function AccountLayout() {
    return (
        <div className="account-page">
            <Navbar />

            <div className="account-container">

                <div className="account-content-layout">
                    <AccountSidebar />

                    <main className="account-main-content">
                        <Outlet />
                    </main>
                </div>
            </div>
        </div>
    );
}

export default AccountLayout;