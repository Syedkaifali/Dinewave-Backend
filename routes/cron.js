const express = require('express');
const router = express.Router();

// Trial sweep cron endpoints disabled as free trial has been removed.
router.use((req, res) => {
  res.json({ message: 'Trial cron endpoints disabled; free trials have been removed.' });
});

module.exports = router;
