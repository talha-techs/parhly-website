const express = require("express");
const { authRequired, requireRole } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/ping", authRequired, requireRole("teacher"), (req, res) => {
  res.json({ ok: true, role: "teacher", user: req.user });
});

module.exports = router;
