const express = require('express');
const path = require('path');
const cors = require('cors');
const { processGraph } = require('./graphProcessor');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Serve frontend static files
app.use(express.static(path.join(__dirname, '../frontend')));

// ─── Health Check ────────────────────────────────────────────────────

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ─── Main API Endpoint ──────────────────────────────────────────────

app.post('/api/process', (req, res) => {
  try {
    const { data } = req.body || {};

    // If data is missing or not an array, processGraph handles gracefully
    const result = processGraph(data);
    return res.json(result);
  } catch (err) {
    console.error('API Error:', err);
    return res.status(500).json({
      error: 'Internal server error',
      message: err.message
    });
  }
});

// ─── JSON Parse Error Handler ────────────────────────────────────────

app.use((err, _req, res, _next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON in request body' });
  }
  console.error('Unhandled error:', err);
  return res.status(500).json({ error: 'Internal server error' });
});

// ─── Fallback to Frontend ────────────────────────────────────────────

app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

// ─── Start Server ────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`✓ Server running on http://localhost:${PORT}`);
  console.log(`✓ API endpoint: POST http://localhost:${PORT}/api/process`);
});
