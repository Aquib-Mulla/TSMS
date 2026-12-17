
const express = require("express");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");

const router = express.Router();
const db = require("../config/database");

// =====================================================
// AUTHENTICATION MIDDLEWARE
// =====================================================

function authenticate(req, res, next) {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return res.status(401).json({
                success: false,
                message: "Please login first"
            });
        }

        if (!process.env.JWT_SECRET) {
            console.error("JWT_SECRET is missing from environment variables");

            return res.status(500).json({
                success: false,
                message: "Server authentication configuration error"
            });
        }

        const token = authHeader.split(" ")[1];
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        const userId = Number(
            decoded.id ?? decoded.userId ?? decoded.user_id
        );

        if (!Number.isInteger(userId) || userId <= 0) {
            return res.status(401).json({
                success: false,
                message: "Invalid user token"
            });
        }

        req.user = {
            ...decoded,
            id: userId
        };

        next();

    } catch (error) {
        console.error("Group authentication error:", error.message);

        return res.status(401).json({
            success: false,
            message: "Invalid or expired login session"
        });
    }
}

// =====================================================
// HELPER FUNCTIONS
// =====================================================

function generateGroupCode() {
    return "TS" + crypto.randomBytes(4)
        .toString("hex")
        .toUpperCase();
}

function getGroupId(req) {
    const id = Number(req.params.groupId);

    return Number.isInteger(id) && id > 0 ? id : null;
}

// =====================================================
// CREATE GROUP
// POST /api/groups/create
// =====================================================

router.post("/create", authenticate, async (req, res) => {
    let connection;
    let transactionStarted = false;

    try {
        const { group_name } = req.body;
        const touristId = req.user.id;

        if (
            typeof group_name !== "string" ||
            !group_name.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Group name is required"
            });
        }

        if (group_name.trim().length > 100) {
            return res.status(400).json({
                success: false,
                message: "Group name cannot exceed 100 characters"
            });
        }

        connection = await db.getConnection();

        await connection.beginTransaction();
        transactionStarted = true;

        const groupCode = generateGroupCode();

        const [result] = await connection.query(
            `INSERT INTO tourist_groups
                (group_name, group_code, created_by)
             VALUES (?, ?, ?)`,
            [group_name.trim(), groupCode, touristId]
        );

        const groupId = result.insertId;

        await connection.query(
            `INSERT INTO group_members
                (group_id, tourist_id, role)
             VALUES (?, ?, 'LEADER')`,
            [groupId, touristId]
        );

        await connection.commit();
        transactionStarted = false;

        return res.status(201).json({
            success: true,
            message: "Group created successfully",
            group: {
                id: groupId,
                group_name: group_name.trim(),
                group_code: groupCode,
                role: "LEADER",
                total_members: 1,
                status: "ACTIVE"
            }
        });

    } catch (error) {
        if (connection && transactionStarted) {
            await connection.rollback();
        }

        console.error("Create group error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to create group"
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
});

// =====================================================
// JOIN GROUP
// POST /api/groups/join
// =====================================================

router.post("/join", authenticate, async (req, res) => {
    let connection;

    try {
        const { group_code } = req.body;
        const touristId = req.user.id;

        if (
            typeof group_code !== "string" ||
            !group_code.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Group code is required"
            });
        }

        connection = await db.getConnection();

        const [groups] = await connection.query(
            `SELECT id, group_name, group_code, status
             FROM tourist_groups
             WHERE group_code = ?
             AND status = 'ACTIVE'`,
            [group_code.trim().toUpperCase()]
        );

        if (groups.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Invalid or inactive group code"
            });
        }

        const group = groups[0];

        await connection.query(
            `INSERT INTO group_members
                (group_id, tourist_id, role)
             VALUES (?, ?, 'MEMBER')`,
            [group.id, touristId]
        );

        return res.json({
            success: true,
            message: "Successfully joined group",
            group
        });

    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                success: false,
                message: "You are already a member of this group"
            });
        }

        console.error("Join group error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to join group"
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
});

// =====================================================
// GET MY GROUPS
// GET /api/groups/my-groups
// =====================================================

router.get("/my-groups", authenticate, async (req, res) => {
    try {
        const touristId = req.user.id;

        const [groups] = await db.query(
            `SELECT
                g.id,
                g.group_name,
                g.group_code,
                g.status,
                g.created_at,
                gm.role,
                gm.joined_at,
                g.allow_location_sharing,
                (
                    SELECT COUNT(*)
                    FROM group_members members
                    WHERE members.group_id = g.id
                ) AS total_members

             FROM group_members gm

             INNER JOIN tourist_groups g
                ON g.id = gm.group_id

             WHERE gm.tourist_id = ?

             ORDER BY g.created_at DESC`,
            [touristId]
        );

        return res.json({
            success: true,
            groups
        });

    } catch (error) {
        console.error("Fetch groups error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to fetch groups"
        });
    }
});

// =====================================================
// GET GROUP MEMBERS
// GET /api/groups/:groupId/members
//
// Only the leader receives GPS coordinates.
// Regular members can see the member list and sharing
// status, but cannot retrieve other members' locations.
// =====================================================

router.get("/:groupId/members", authenticate, async (req, res) => {
    try {
        const groupId = getGroupId(req);
        const touristId = req.user.id;

        if (!groupId) {
            return res.status(400).json({
                success: false,
                message: "Invalid group ID"
            });
        }

        const [membership] = await db.query(
            `SELECT role
             FROM group_members
             WHERE group_id = ?
             AND tourist_id = ?`,
            [groupId, touristId]
        );

        if (membership.length === 0) {
            return res.status(403).json({
                success: false,
                message: "You are not a member of this group"
            });
        }

        const isLeader = membership[0].role === "LEADER";

        const [members] = await db.query(
            `SELECT
                u.id,
                u.full_name,
                gm.role,
                gm.sharing_enabled,
                gm.joined_at,

                CASE WHEN ? = 1
                    THEN gl.latitude
                    ELSE NULL
                END AS latitude,

                CASE WHEN ? = 1
                    THEN gl.longitude
                    ELSE NULL
                END AS longitude,

                CASE WHEN ? = 1
                    THEN gl.accuracy
                    ELSE NULL
                END AS accuracy,

                CASE WHEN ? = 1
                    THEN gl.updated_at
                    ELSE NULL
                END AS updated_at

             FROM group_members gm

             INNER JOIN users u
                ON u.id = gm.tourist_id

             LEFT JOIN group_locations gl
                ON gl.group_id = gm.group_id
                AND gl.tourist_id = gm.tourist_id

             WHERE gm.group_id = ?

             ORDER BY
                CASE WHEN gm.role = 'LEADER' THEN 0 ELSE 1 END,
                gm.joined_at ASC`,
            [
                isLeader ? 1 : 0,
                isLeader ? 1 : 0,
                isLeader ? 1 : 0,
                isLeader ? 1 : 0,
                groupId
            ]
        );

        return res.json({
            success: true,
            members
        });

    } catch (error) {
        console.error("Fetch group members error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to fetch group members"
        });
    }
});

// =====================================================
// GROUP LEADER: ENABLE / DISABLE GROUP SHARING
// PATCH /api/groups/:groupId/location-sharing
//
// Leader controls sharing permission for regular members.
// The leader's own sharing is independent of this setting.
// =====================================================

router.patch("/:groupId/location-sharing", authenticate, async (req, res) => {
    try {
        const groupId = getGroupId(req);
        const userId = req.user.id;
        const { enabled } = req.body;

        if (!groupId || typeof enabled !== "boolean") {
            return res.status(400).json({
                success: false,
                message: "Invalid group ID or sharing value"
            });
        }

        const [leader] = await db.query(
            `SELECT id
             FROM group_members
             WHERE group_id = ?
             AND tourist_id = ?
             AND role = 'LEADER'`,
            [groupId, userId]
        );

        if (leader.length === 0) {
            return res.status(403).json({
                success: false,
                message: "Only the group leader can change group sharing"
            });
        }

        await db.query(
            `UPDATE tourist_groups
             SET allow_location_sharing = ?
             WHERE id = ?`,
            [enabled ? 1 : 0, groupId]
        );

        // When disabled, stop sharing for regular members.
        // Do not disable or delete the leader's own location.
        if (!enabled) {
            await db.query(
                `UPDATE group_members
                 SET sharing_enabled = 0
                 WHERE group_id = ?
                 AND role = 'MEMBER'`,
                [groupId]
            );

            await db.query(
                `DELETE FROM group_locations
                 WHERE group_id = ?
                 AND tourist_id IN (
                    SELECT tourist_id
                    FROM group_members
                    WHERE group_id = ?
                    AND role = 'MEMBER'
                 )`,
                [groupId, groupId]
            );
        }

        return res.json({
            success: true,
            message: enabled
                ? "Group location sharing enabled"
                : "Group location sharing disabled"
        });

    } catch (error) {
        console.error("GROUP SHARING ERROR:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to update group sharing"
        });
    }
});

// =====================================================
// ENABLE / DISABLE PERSONAL LOCATION SHARING
// PATCH /api/groups/:groupId/sharing
//
// Leader can enable sharing independently.
// Regular members need permission from the leader.
// =====================================================

router.patch("/:groupId/sharing", authenticate, async (req, res) => {
    try {
        const groupId = getGroupId(req);
        const userId = req.user.id;
        const { enabled } = req.body;

        if (!groupId || typeof enabled !== "boolean") {
            return res.status(400).json({
                success: false,
                message: "Invalid group ID or sharing value"
            });
        }

        const [members] = await db.query(
            `SELECT
                gm.id,
                gm.role,
                gm.sharing_enabled,
                tg.allow_location_sharing

             FROM group_members gm

             INNER JOIN tourist_groups tg
                ON tg.id = gm.group_id

             WHERE gm.group_id = ?
             AND gm.tourist_id = ?`,
            [groupId, userId]
        );

        if (members.length === 0) {
            return res.status(403).json({
                success: false,
                message: "You are not a member of this group"
            });
        }

        const member = members[0];
        const isLeader = member.role === "LEADER";

        // Only regular members are controlled by the
        // leader's group-wide sharing permission.
        if (
            enabled &&
            !isLeader &&
            Number(member.allow_location_sharing) !== 1
        ) {
            return res.status(409).json({
                success: false,
                message: "The group leader has not enabled location sharing"
            });
        }

        await db.query(
            `UPDATE group_members
             SET sharing_enabled = ?
             WHERE group_id = ?
             AND tourist_id = ?`,
            [enabled ? 1 : 0, groupId, userId]
        );

        if (!enabled) {
            await db.query(
                `DELETE FROM group_locations
                 WHERE group_id = ?
                 AND tourist_id = ?`,
                [groupId, userId]
            );
        }

        return res.json({
            success: true,
            message: enabled
                ? "Your location sharing is enabled. Waiting for GPS location."
                : "Your location sharing is disabled"
        });

    } catch (error) {
        console.error("PERSONAL SHARING ERROR:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to update your location sharing"
        });
    }
});

// =====================================================
// SAVE LIVE GPS LOCATION
// POST /api/groups/:groupId/location
//
// Called continuously by the member's or leader's phone.
// This is the endpoint that stores actual GPS updates.
// =====================================================

router.post("/:groupId/location", authenticate, async (req, res) => {
    try {
        const groupId = getGroupId(req);
        const userId = req.user.id;

        const { latitude, longitude, accuracy } = req.body;

        if (!groupId) {
            return res.status(400).json({
                success: false,
                message: "Invalid group ID"
            });
        }

        const lat = Number(latitude);
        const lng = Number(longitude);

        const gpsAccuracy =
            accuracy === undefined || accuracy === null
                ? null
                : Number(accuracy);

        if (
            !Number.isFinite(lat) ||
            !Number.isFinite(lng) ||
            lat < -90 ||
            lat > 90 ||
            lng < -180 ||
            lng > 180
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid GPS coordinates"
            });
        }

        if (
            gpsAccuracy !== null &&
            (!Number.isFinite(gpsAccuracy) || gpsAccuracy < 0)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid GPS accuracy"
            });
        }

        // Verify group membership and sharing permission.
        const [members] = await db.query(
            `SELECT
                gm.role,
                gm.sharing_enabled,
                tg.allow_location_sharing

             FROM group_members gm

             INNER JOIN tourist_groups tg
                ON tg.id = gm.group_id

             WHERE gm.group_id = ?
             AND gm.tourist_id = ?`,
            [groupId, userId]
        );

        if (members.length === 0) {
            return res.status(403).json({
                success: false,
                message: "You are not a member of this group"
            });
        }

        const member = members[0];
        const isLeader = member.role === "LEADER";

        if (Number(member.sharing_enabled) !== 1) {
            return res.status(403).json({
                success: false,
                message: "Enable your personal location sharing first"
            });
        }

        // The leader can share independently.
        // Regular members need the leader's permission.
        if (
            !isLeader &&
            Number(member.allow_location_sharing) !== 1
        ) {
            return res.status(403).json({
                success: false,
                message: "The group leader has disabled member location sharing"
            });
        }

        // Insert the latest GPS coordinates.
        // Existing coordinates are updated automatically.
        await db.query(
            `INSERT INTO group_locations
                (
                    group_id,
                    tourist_id,
                    latitude,
                    longitude,
                    accuracy
                )
             VALUES (?, ?, ?, ?, ?)

             ON DUPLICATE KEY UPDATE
                latitude = VALUES(latitude),
                longitude = VALUES(longitude),
                accuracy = VALUES(accuracy),
                updated_at = CURRENT_TIMESTAMP`,
            [
                groupId,
                userId,
                lat,
                lng,
                gpsAccuracy
            ]
        );

        return res.status(200).json({
            success: true,
            message: "Live location updated",
            location: {
                latitude: lat,
                longitude: lng,
                accuracy: gpsAccuracy
            }
        });

    } catch (error) {
        console.error("SAVE GROUP LOCATION ERROR:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to save live location"
        });
    }
});

// =====================================================
// DELETE GROUP
// DELETE /api/groups/:groupId
// LEADER ONLY
// =====================================================

router.delete("/:groupId", authenticate, async (req, res) => {
    let connection;
    let transactionStarted = false;

    try {
        const groupId = getGroupId(req);
        const touristId = req.user.id;

        if (!groupId) {
            return res.status(400).json({
                success: false,
                message: "Invalid group ID"
            });
        }

        connection = await db.getConnection();

        await connection.beginTransaction();
        transactionStarted = true;

        const [groups] = await connection.query(
            `SELECT id, created_by
             FROM tourist_groups
             WHERE id = ?
             FOR UPDATE`,
            [groupId]
        );

        if (groups.length === 0) {
            await connection.rollback();
            transactionStarted = false;

            return res.status(404).json({
                success: false,
                message: "Group not found"
            });
        }

        const [members] = await connection.query(
            `SELECT role
             FROM group_members
             WHERE group_id = ?
             AND tourist_id = ?
             FOR UPDATE`,
            [groupId, touristId]
        );

        if (
            members.length === 0 ||
            members[0].role !== "LEADER" ||
            Number(groups[0].created_by) !== Number(touristId)
        ) {
            await connection.rollback();
            transactionStarted = false;

            return res.status(403).json({
                success: false,
                message: "Only the group leader can delete this group"
            });
        }

        await connection.query(
            "DELETE FROM group_locations WHERE group_id = ?",
            [groupId]
        );

        await connection.query(
            "DELETE FROM group_members WHERE group_id = ?",
            [groupId]
        );

        await connection.query(
            "DELETE FROM tourist_groups WHERE id = ?",
            [groupId]
        );

        await connection.commit();
        transactionStarted = false;

        return res.json({
            success: true,
            message: "Group deleted successfully"
        });

    } catch (error) {
        if (connection && transactionStarted) {
            await connection.rollback();
        }

        console.error("Delete group error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to delete group"
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
});

// =====================================================
// LEAVE GROUP
// DELETE /api/groups/:groupId/leave
// REGULAR MEMBERS ONLY
// =====================================================

router.delete("/:groupId/leave", authenticate, async (req, res) => {
    let connection;
    let transactionStarted = false;

    try {
        const groupId = getGroupId(req);
        const touristId = req.user.id;

        if (!groupId) {
            return res.status(400).json({
                success: false,
                message: "Invalid group ID"
            });
        }

        connection = await db.getConnection();

        await connection.beginTransaction();
        transactionStarted = true;

        const [membership] = await connection.query(
            `SELECT role
             FROM group_members
             WHERE group_id = ?
             AND tourist_id = ?
             FOR UPDATE`,
            [groupId, touristId]
        );

        if (membership.length === 0) {
            await connection.rollback();
            transactionStarted = false;

            return res.status(404).json({
                success: false,
                message: "You are not a member of this group"
            });
        }

        if (membership[0].role === "LEADER") {
            await connection.rollback();
            transactionStarted = false;

            return res.status(403).json({
                success: false,
                message: "Group leaders cannot leave. Transfer leadership or delete the group first."
            });
        }

        await connection.query(
            `DELETE FROM group_locations
             WHERE group_id = ?
             AND tourist_id = ?`,
            [groupId, touristId]
        );

        await connection.query(
            `DELETE FROM group_members
             WHERE group_id = ?
             AND tourist_id = ?`,
            [groupId, touristId]
        );

        await connection.commit();
        transactionStarted = false;

        return res.json({
            success: true,
            message: "You have left the group successfully"
        });

    } catch (error) {
        if (connection && transactionStarted) {
            await connection.rollback();
        }

        console.error("Leave group error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to leave group"
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
});

// =====================================================
// GET GROUP LIVE LOCATIONS
// GET /api/groups/:groupId/live-locations
// LEADER ONLY
// =====================================================

router.get("/:groupId/live-locations", authenticate, async (req, res) => {
    try {
        const groupId = getGroupId(req);
        const touristId = req.user.id;

        if (!groupId) {
            return res.status(400).json({
                success: false,
                message: "Invalid group ID"
            });
        }

        const [leader] = await db.query(
            `SELECT gm.id
             FROM group_members gm

             INNER JOIN tourist_groups tg
                ON tg.id = gm.group_id

             WHERE gm.group_id = ?
             AND gm.tourist_id = ?
             AND gm.role = 'LEADER'
             AND tg.created_by = ?`,
            [groupId, touristId, touristId]
        );

        if (leader.length === 0) {
            return res.status(403).json({
                success: false,
                message: "Only the group leader can view live locations"
            });
        }

        const [members] = await db.query(
            `SELECT
                u.id,
                u.full_name,
                gm.role,
                gm.sharing_enabled,
                gm.joined_at,

                gl.latitude,
                gl.longitude,
                gl.accuracy,
                gl.updated_at

             FROM group_members gm

             INNER JOIN users u
                ON u.id = gm.tourist_id

             LEFT JOIN group_locations gl
                ON gl.group_id = gm.group_id
                AND gl.tourist_id = gm.tourist_id

             WHERE gm.group_id = ?

             ORDER BY
                CASE WHEN gm.role = 'LEADER' THEN 0 ELSE 1 END,
                u.full_name ASC`,
            [groupId]
        );

        return res.status(200).json({
            success: true,
            members
        });

    } catch (error) {
        console.error("GROUP LIVE LOCATIONS ERROR:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to retrieve group live locations"
        });
    }
});

module.exports = router;
