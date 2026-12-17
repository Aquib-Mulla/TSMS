
const express = require("express");
const router = express.Router();

const pool = require("../config/database");

// ==================================================
// SYNC LOCATION WITH ALL GROUPS
// ==================================================


// ==================================================
// SYNC LOCATION WITH ALL ENABLED GROUPS
// ==================================================


async function syncGroupLocations(
    userId,
    latitude,
    longitude,
    accuracy
) {
    console.log("\n========== GROUP LOCATION SYNC ==========");
    console.log("USER ID:", userId);
    console.log("LATITUDE:", latitude);
    console.log("LONGITUDE:", longitude);

    try {
        const [groups] = await pool.query(
            `SELECT gm.group_id
             FROM group_members gm
             INNER JOIN tourist_groups tg
                ON tg.id = gm.group_id
             WHERE gm.tourist_id = ?
             AND gm.sharing_enabled = 1
             AND tg.allow_location_sharing = 1`,
            [userId]
        );

        console.log("GROUPS FOUND:", groups);

        for (const group of groups) {
            console.log("SAVING GROUP:", group.group_id);

            const [result] = await pool.query(
                `INSERT INTO group_locations
                (group_id, tourist_id, latitude, longitude, accuracy)
                VALUES (?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE
                    latitude = VALUES(latitude),
                    longitude = VALUES(longitude),
                    accuracy = VALUES(accuracy),
                    updated_at = CURRENT_TIMESTAMP`,
                [
                    group.group_id,
                    userId,
                    latitude,
                    longitude,
                    accuracy ?? null
                ]
            );

            console.log("INSERT RESULT:", result);
        }

        console.log("GROUP LOCATION SYNC COMPLETED");
        console.log("========================================\n");

    } catch (error) {
        console.error("GROUP SYNC FAILED:", error);
        throw error;
    }
}

// ==================================================
// START TOUR
// ==================================================

router.post("/start", async (req, res) => {
    try {
        const {
            userId,
            latitude,
            longitude,
            accuracy
        } = req.body;

        if (
            !userId ||
            latitude === undefined ||
            longitude === undefined
        ) {
            return res.status(400).json({
                success: false,
                message: "userId, latitude and longitude are required"
            });
        }

        const [existing] = await pool.query(
            `SELECT id
             FROM tourist_locations
             WHERE user_id = ?`,
            [userId]
        );

        if (existing.length > 0) {
            await pool.query(
                `UPDATE tourist_locations
                 SET latitude = ?,
                     longitude = ?,
                     accuracy = ?,
                     is_tracking = 1,
                     updated_at = CURRENT_TIMESTAMP
                 WHERE user_id = ?`,
                [
                    latitude,
                    longitude,
                    accuracy ?? null,
                    userId
                ]
            );
        } else {
            await pool.query(
                `INSERT INTO tourist_locations
                (
                    user_id,
                    latitude,
                    longitude,
                    accuracy,
                    is_tracking
                )
                VALUES (?, ?, ?, ?, 1)`,
                [
                    userId,
                    latitude,
                    longitude,
                    accuracy ?? null
                ]
            );
        }

        // Synchronize this location with the tourist's groups.
        await syncGroupLocations(
            userId,
            latitude,
            longitude,
            accuracy
        );

        return res.status(200).json({
            success: true,
            message: "Tour started successfully"
        });

    } catch (error) {
        console.error("START TOUR ERROR:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to start tour"
        });
    }
});

// ==================================================
// UPDATE LOCATION
// ==================================================

router.post("/update", async (req, res) => {
    try {
        const {
            userId,
            latitude,
            longitude,
            accuracy
        } = req.body;

        if (
            !userId ||
            latitude === undefined ||
            longitude === undefined
        ) {
            return res.status(400).json({
                success: false,
                message: "Location data is required"
            });
        }

        const [result] = await pool.query(
            `UPDATE tourist_locations
             SET latitude = ?,
                 longitude = ?,
                 accuracy = ?,
                 updated_at = CURRENT_TIMESTAMP
             WHERE user_id = ?
             AND is_tracking = TRUE`,
            [
                latitude,
                longitude,
                accuracy ?? null,
                userId
            ]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Tourist tracking is not active"
            });
        }

        // Update all groups where sharing is enabled.
        await syncGroupLocations(
            userId,
            latitude,
            longitude,
            accuracy
        );

        return res.json({
            success: true,
            message: "Location and group locations updated"
        });

    } catch (error) {
        console.error("UPDATE LOCATION ERROR:", error);

        return res.status(500).json({
            success: false,
            message: "Server error"
        });
    }
});

// ==================================================
// STOP TOUR
// ==================================================

router.post("/stop", async (req, res) => {
    try {
        const { userId } = req.body;

        if (!userId) {
            return res.status(400).json({
                success: false,
                message: "userId is required"
            });
        }

        await pool.query(
            `UPDATE tourist_locations
             SET is_tracking = FALSE
             WHERE user_id = ?`,
            [userId]
        );

        // Remove this tourist's locations from all groups.
        await pool.query(
            `DELETE FROM group_locations
             WHERE tourist_id = ?`,
            [userId]
        );

        return res.json({
            success: true,
            message: "Tour stopped successfully"
        });

    } catch (error) {
        console.error("STOP TOUR ERROR:", error);

        return res.status(500).json({
            success: false,
            message: "Server error"
        });
    }
});

// ==================================================
// GET ACTIVE TOURISTS
// ==================================================

router.get("/active", async (req, res) => {
    try {
        const [rows] = await pool.query(
            `SELECT
                u.id,
                u.tourist_id,
                u.full_name,
                u.email,
                u.phone,
                tl.latitude,
                tl.longitude,
                tl.accuracy,
                tl.is_tracking,
                tl.updated_at,
                CASE
                    WHEN tl.is_tracking = TRUE
                    AND tl.updated_at >= NOW() - INTERVAL 30 SECOND
                    THEN TRUE
                    ELSE FALSE
                END AS is_online
             FROM users u
             INNER JOIN tourist_locations tl
                ON u.id = tl.user_id
             ORDER BY tl.updated_at DESC`
        );

        return res.json({
            success: true,
            tourists: rows
        });

    } catch (error) {
        console.error("GET ACTIVE TOURISTS ERROR:", error);

        return res.status(500).json({
            success: false,
            message: "Server error"
        });
    }
});

module.exports = router;
