import React, { useEffect, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";

const Navbar = () => {
  const navigate = useNavigate();

  const [menuOpen, setMenuOpen] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  // ======================================================
  // CHECK LOGIN STATUS
  // ======================================================

  const checkLoginStatus = () => {
    const user = localStorage.getItem("user");
    const token = localStorage.getItem("token");

    setIsLoggedIn(!!user && !!token);
  };

  useEffect(() => {
    checkLoginStatus();

    // Detect login/logout changes
    window.addEventListener("authChange", checkLoginStatus);

    // Detect localStorage changes from another tab
    window.addEventListener("storage", checkLoginStatus);

    return () => {
      window.removeEventListener("authChange", checkLoginStatus);
      window.removeEventListener("storage", checkLoginStatus);
    };
  }, []);

  // ======================================================
  // SIDEBAR BEHAVIOUR (mobile)
  // - lock page scroll while open
  // - close with Escape key
  // - close automatically when screen becomes desktop size
  // ======================================================

  useEffect(() => {
    document.body.classList.toggle("nav-open", menuOpen);
    return () => document.body.classList.remove("nav-open");
  }, [menuOpen]);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && setMenuOpen(false);
    const onResize = () => window.innerWidth > 800 && setMenuOpen(false);

    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);

    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  const closeMenu = () => {
    setMenuOpen(false);
  };

  // ======================================================
  // LOGOUT
  // ======================================================

  const handleLogout = () => {
    localStorage.removeItem("user");
    localStorage.removeItem("token");
    localStorage.removeItem("userId");
    localStorage.removeItem("touristId");

    setIsLoggedIn(false);
    setMenuOpen(false);

    window.dispatchEvent(new Event("authChange"));

    navigate("/");
  };

  return (
    <header className="navbar">
      <div className="nav-container">

        {/* LOGO */}
        <Link to="/" className="logo" onClick={closeMenu}>
          Tour<span>Safe</span>
        </Link>

        {/* DARK BACKDROP (mobile only - tap to close) */}
        <div
          className={`nav-overlay ${menuOpen ? "show" : ""}`}
          onClick={closeMenu}
        />

        {/* NAVIGATION LINKS (desktop: inline bar | mobile: side drawer) */}
        <nav className={`nav-links ${menuOpen ? "active" : ""}`}>

          <NavLink to="/" onClick={closeMenu}>
            Home
          </NavLink>

          {/* Only show when user is logged in */}
          {isLoggedIn && (
            <>
              <NavLink to="/Map" onClick={closeMenu}>
                Live Map
              </NavLink>

              <NavLink to="/account" onClick={closeMenu}>
                Accounts
              </NavLink>
              <NavLink to="/account/groups" onClick={closeMenu}>
                My Groups
              </NavLink>
            </>
          )}

          <NavLink to="/about" onClick={closeMenu}>
            About
          </NavLink>

          <NavLink to="/contact" onClick={closeMenu}>
            Contact
          </NavLink>

          {/* MOBILE AUTH BUTTONS (inside the drawer) */}
          <div className="mobile-auth">
            {!isLoggedIn && (
              <>
                <Link to="/login" className="login-btn" onClick={closeMenu}>
                  Sign In
                </Link>

                <Link to="/register" className="register-btn" onClick={closeMenu}>
                  Register
                </Link>
              </>
            )}

            {isLoggedIn && (
              <button type="button" className="login-btn" onClick={handleLogout}>
                Logout
              </button>
            )}
          </div>
        </nav>

        {/* DESKTOP ACTIONS + MOBILE MENU BUTTON */}
        <div className="nav-actions">

          {/* DESKTOP AUTH BUTTONS */}
          {!isLoggedIn ? (
            <>
              <Link to="/login" className="login-btn desktop-only">
                Sign In
              </Link>

              <Link to="/register" className="register-btn desktop-only">
                Register
              </Link>
            </>
          ) : (
            <button
              type="button"
              className="login-btn desktop-only"
              onClick={handleLogout}
            >
              Logout
            </button>
          )}

          {/* HAMBURGER / CLOSE BUTTON */}
          <button
            type="button"
            className={`menu-btn ${menuOpen ? "open" : ""}`}
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            aria-expanded={menuOpen}
          >
            <span></span>
            <span></span>
            <span></span>
          </button>

        </div>
      </div>
    </header>
  );
};

export default Navbar;