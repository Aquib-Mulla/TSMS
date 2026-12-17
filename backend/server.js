
const express = require("express");
const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

// =====================================================
// ENVIRONMENT CONFIGURATION
// =====================================================

require("dotenv").config();

const PORT = process.env.PORT || 5000;

// =====================================================
// DATABASE
// =====================================================

const pool = require("./config/database");

// =====================================================
// IMPORT API ROUTES
// =====================================================

const adminRoutes = require("./routes/admin.routes");
const authRoutes = require("./routes/auth.routes");
const locationRoutes = require("./routes/location.routes");
const sosRoutes = require("./routes/sos.routes");
const geofenceRoutes = require("./routes/geofence.routes");
const accountRoutes = require("./routes/account.routes");
const importRoutes = require("./routes/import.routes");
const groupRoutes = require("./routes/group.routes");

// =====================================================
// EXPRESS APPLICATION
// =====================================================

const app = express();

// =====================================================
// CORS CONFIGURATION
// =====================================================

const corsOptions = {
    origin: process.env.CLIENT_URL || true,
    credentials: true,
    methods: [
        "GET",
        "POST",
        "PUT",
        "PATCH",
        "DELETE",
        "OPTIONS"
    ],
    allowedHeaders: [
        "Content-Type",
        "Authorization"
    ]
};

app.use(cors(corsOptions));

// =====================================================
// BODY PARSERS
// =====================================================

app.use(express.json({ limit: "10mb" }));

app.use(
    express.urlencoded({
        extended: true,
        limit: "10mb"
    })
);

// =====================================================
// HTTP SERVER
// =====================================================

const server = http.createServer(app);

// =====================================================
// SOCKET.IO CONFIGURATION
// Initialize BEFORE registering SOS routes.
// =====================================================

const io = new Server(server, {
    cors: corsOptions
});

// =====================================================
// BASIC SERVER HEALTH CHECK
// GET /api/health
// =====================================================

app.get("/api/health", (req, res) => {
    return res.status(200).json({
        success: true,
        message: "TourSafe backend is running",
        port: PORT
    });
});

// =====================================================
// DATABASE HEALTH CHECK
// GET /api/test-db
// =====================================================

app.get("/api/test-db", async (req, res) => {
    try {
        const [rows] = await pool.query(
            "SELECT 1 AS result"
        );

        return res.status(200).json({
            success: true,
            message: "Database connected successfully",
            result: rows
        });

    } catch (error) {
        console.error("Database health check error:", error);

        return res.status(500).json({
            success: false,
            message: "Database connection failed"
        });
    }
});

// =====================================================
// IMPORT ROUTES
// /api/import
// =====================================================

app.use("/api/import", importRoutes);

// =====================================================
// ACCOUNT ROUTES
// /api/account
// =====================================================

app.use("/api/account", accountRoutes);

// =====================================================
// GROUP API HEALTH CHECK
// GET /api/groups/health
// =====================================================

app.get("/api/groups/health", (req, res) => {
    return res.status(200).json({
        success: true,
        message: "TourSafe group API is registered"
    });
});

// =====================================================
// GROUP ROUTES
// /api/groups
// =====================================================

app.use("/api/groups", groupRoutes);

// =====================================================
// AUTH ROUTES
// /api/auth
// =====================================================

app.use("/api/auth", authRoutes);

// =====================================================
// ADMIN ROUTES
// /api/admin
// =====================================================

app.use("/api/admin", adminRoutes);

// =====================================================
// LOCATION ROUTES
// /api/location
// =====================================================

app.use("/api/location", locationRoutes);

// =====================================================
// SOS ROUTES
// /api/sos
// Socket.IO instance is passed here.
// Register this route ONLY ONCE.
// =====================================================

app.use("/api/sos", sosRoutes(io));

// =====================================================
// GEOFENCE ROUTES
// /api/geofence
// =====================================================

app.use("/api/geofence", geofenceRoutes);

// =====================================================
// SOCKET.IO CONNECTION HANDLING
// =====================================================

io.on("connection", (socket) => {

    console.log("Socket connected:", socket.id);

    // -----------------------------------------------
    // TOURIST STARTS TOUR
    // -----------------------------------------------

    socket.on("tourist:start", (data) => {

        console.log("Tourist tracking started:", data);

        if (!data || !data.userId) {
            console.log("Invalid tourist:start data");
            return;
        }

        socket.join(`tourist_${data.userId}`);

        console.log(
            `Tourist ${data.userId} joined tracking room`
        );
    });

    // -----------------------------------------------
    // TOURIST LOCATION UPDATE
    // -----------------------------------------------

    socket.on("tourist:location", (data) => {

        console.log("LIVE LOCATION:", data);

        if (
            !data ||
            !data.userId ||
            data.latitude === undefined ||
            data.longitude === undefined
        ) {
            console.log("Invalid location data");
            return;
        }

        io.emit("tourist:location", data);
    });

    // -----------------------------------------------
    // TOURIST STOPS TOUR
    // -----------------------------------------------

    socket.on("tourist:stop", (data) => {

        console.log("Tourist tracking stopped:", data);

        if (!data || !data.userId) {
            console.log("Invalid tourist:stop data");
            return;
        }

        io.emit("tourist:stop", data);

        socket.leave(`tourist_${data.userId}`);
    });

    // -----------------------------------------------
    // SOCKET DISCONNECTED
    // -----------------------------------------------

    socket.on("disconnect", (reason) => {

        console.log(
            "Socket disconnected:",
            socket.id,
            reason
        );
    });
});

// =====================================================
// SERVE REACT FRONTEND
// =====================================================

const frontendPath = path.join(
    __dirname,
    "../dist"
);

console.log("Frontend path:", frontendPath);

app.use(express.static(frontendPath));

// =====================================================
// REACT ROUTER FALLBACK
// =====================================================

app.use((req, res, next) => {

    // Do not return React HTML for API requests.
    if (req.path.startsWith("/api/")) {
        return next();
    }

    res.sendFile(
        path.join(frontendPath, "index.html"),
        (error) => {
            if (error) {
                next(error);
            }
        }
    );
});

// =====================================================
// API 404 HANDLER
// Keep this after ALL API routes.
// =====================================================

app.use((req, res, next) => {

    if (req.path.startsWith("/api/")) {
        return res.status(404).json({
            success: false,
            message: "API route not found",
            method: req.method,
            path: req.originalUrl
        });
    }

    return res.status(404).send("Page not found");
});

// =====================================================
// GLOBAL ERROR HANDLER
// =====================================================

app.use((err, req, res, next) => {
    if (err.code === "ECONNABORTED" || req.aborted || res.destroyed) {
        console.log(
            "Client disconnected:",
            req.method,
            req.originalUrl
        );
        return;
    }

    console.error("Unhandled server error:", err);

    if (res.headersSent) {
        return next(err);
    }

    res.status(500).json({
        success: false,
        message: "Internal server error"
    });
});

// =====================================================
// START SERVER
// =====================================================

server.listen(PORT, () => {

    console.log("--------------------------------------");
    console.log("       TOURSAFE BACKEND SERVER");
    console.log("--------------------------------------");

    console.log(`Server running on port ${PORT}`);

    console.log("Registered APIs:");

    console.log("/api/health");
    console.log("/api/test-db");
    console.log("/api/auth");
    console.log("/api/admin");
    console.log("/api/account");
    console.log("/api/location");
    console.log("/api/sos");
    console.log("/api/geofence");
    console.log("/api/import");
    console.log("/api/groups");

    console.log("--------------------------------------");
    console.log("Socket.IO: Enabled");
    console.log("Database: Configured");
    console.log("--------------------------------------");
});

// =====================================================
// SERVER ERROR HANDLING
// =====================================================

server.on("error", (error) => {

    console.error("HTTP server error:", error);
});
