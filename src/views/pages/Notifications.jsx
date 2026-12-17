
import React from "react";
import Navbar from "../components/Navbar";
import AccountSidebar from "../components/AccountSidebar";
import "../../style/style.css";

function Notifications() {
    return (
        <main className="account-page">
            <Navbar />

            <div className="account-container">

                <header className="account-heading">
                    <div>
                        <span className="account-eyebrow">
                            TOURSAFE
                        </span>
                        <h1>Notifications</h1>
                        <p>
                            Manage your tourist safety notifications.
                        </p>
                    </div>
                </header>

                <div className="account-content-layout">

                    <AccountSidebar />

                    <div className="account-main-content">
                        <section className="account-details-card">
                            <h2>Notifications</h2>
                            <p>
                                Your notifications will appear here.
                            </p>
                        </section>
                    </div>

                </div>
            </div>
        </main>
    );
}

export default Notifications;
