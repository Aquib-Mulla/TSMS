
import { Routes, Route, Navigate } from "react-router-dom";

// Public pages
import Home from "../views/pages/Home";
import Login from "../views/auth/Login";
import Register from "../views/auth/Register";
import About from "../views/pages/About";
import Map from "../views/pages/Map";
import Contact from "../views/pages/Contact";

// Account pages
import Account from "../views/pages/Account";
import AccountLayout from "../views/pages/AccountLayout";
import MyGroups from "../views/pages/MyGroups";
import Notifications from "../views/pages/Notifications";
import Incidents from "../views/pages/Incidents";
import GroupDetail from "../views/pages/GroupDetail";
import GroupLiveMap from "../views/pages/GroupLiveMap";

// Admin pages
import AdminLogin from "../views/admin/AdminLogin";
import AdminDashboard from "../views/admin/AdminDashboard";
import Tourists from "../views/admin/Tourists";
import LiveMap from "../views/admin/LiveMap";
import SOSAlerts from "../views/admin/SOSAlerts";
import GeoFence from "../views/admin/GeoFence";

function AppRoutes() {
  return (
    <Routes>

      {/* Public Routes */}
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/about" element={<About />} />
      <Route path="/map" element={<Map />} />
      <Route path="/contact" element={<Contact />} />

      {/* Group Routes */}
      <Route
        path="/account/groups/:groupId"
        element={<GroupDetail />}
      />

      <Route
        path="/account/groups/:groupId/live-map"
        element={<GroupLiveMap />}
      />

      {/* Account Routes */}
      <Route path="/account" element={<AccountLayout />}>
        <Route index element={<Navigate to="profile" replace />} />
        <Route path="profile" element={<Account />} />
        <Route path="groups" element={<MyGroups />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="incidents" element={<Incidents />} />
      </Route>

      {/* Admin Routes */}
      <Route path="/adminlogin" element={<AdminLogin />} />
      <Route path="/admin/dashboard" element={<AdminDashboard />} />
      <Route path="/admin/tourists" element={<Tourists />} />
      <Route path="/admin/livemap" element={<LiveMap />} />
      <Route path="/admin/sos-alerts" element={<SOSAlerts />} />
      <Route path="/admin/geofences" element={<GeoFence />} />

    </Routes>
  );
}

export default AppRoutes;
