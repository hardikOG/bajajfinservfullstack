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

app.get('/bfhl', (_req, res) => {
  return res.status(200).json({ operation_code: 1 });
});

app.post('/bfhl', (req, res) => {
  try {
    const { data } = req.body || {};

    // If data is missing or not an array, processGraph handles gracefully
    const result = processGraph(data);

    // Append strict Bajaj Finserv identity fields
    result.is_success = true;
    result.user_id = 'hardik_grover_01012003'; 
    result.college_roll_number = 'RA2311003011356';

    return res.json(result);
  } catch (err) {
    console.error('API Error:', err);
    return res.status(500).json({
      is_success: false,
      user_id: 'hardik_grover_01012003',
      college_roll_number: 'RA2311003011356',
      error: 'Internal server error',
      message: err.message
    });
  }
});

// ─── JSON Parse Error Handler ────────────────────────────────────────

app.use((err, _req, res, _next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ 
        is_success: false,
        error: 'Invalid JSON in request body' 
    });
  }
  console.error('Unhandled error:', err);
  return res.status(500).json({ is_success: false, error: 'Internal server error' });
});

// ─── Fallback to Frontend ────────────────────────────────────────────

app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

// ─── Start Server ────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`✓ Server running on port ${PORT}`);
  console.log(`✓ POST API endpoint: http://localhost:${PORT}/bfhl`);
  console.log(`✓ GET API endpoint:  http://localhost:${PORT}/bfhl`);
});
