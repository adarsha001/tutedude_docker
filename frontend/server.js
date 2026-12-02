/**
 * Frontend server — Node.js + Express
 *
 * Serves the HTML form and acts as the INTERMEDIARY between the browser and
 * the Flask backend. The browser NEVER talks to Flask directly:
 *
 *   Browser --POST /submit--> Express --POST (JSON)--> Flask backend
 *
 * Inter-container communication uses Docker service-name DNS
 * (http://backend:5000) — never localhost.
 */

const express = require('express');
const path = require('path');
const fs = require('fs');

const app = express();

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------
const PORT = process.env.PORT || 3000;
// "backend" is the service name in docker-compose.yml. Docker's internal DNS
// resolves it inside the shared bridge network. NOT localhost.
const BACKEND_URL = process.env.BACKEND_URL || 'http://backend:5000';

// ---------------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------------
app.use(express.urlencoded({ extended: true })); // parse HTML form submissions
app.use(express.json());                         // also accept raw JSON (API testing)

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const view = (name) => path.join(__dirname, 'views', name);

// Escape user-controlled text before embedding it into HTML.
function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Render error.html with the error message injected. Called directly from the
// POST handler — NO redirect happens, so the response is served at the same
// /submit URL the form posted to.
function renderError(res, message, statusCode) {
  const template = fs.readFileSync(view('error.html'), 'utf8');
  const html = template.replace('{{ERROR_MESSAGE}}', escapeHtml(message));
  res.status(statusCode).send(html);
}

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

// Serve the form page.
app.get('/', (req, res) => {
  res.sendFile(view('index.html'));
});

// The form posts here. Express forwards the data to Flask as JSON.
app.post('/submit', async (req, res) => {
  const name = (req.body.name || '').trim();
  const email = (req.body.email || '').trim();

  try {
    const response = await fetch(`${BACKEND_URL}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email }),
      signal: AbortSignal.timeout(5000), // fail fast if the backend hangs
    });

    // Try to read the backend's JSON reply (may fail if it is not JSON).
    let data = {};
    try {
      data = await response.json();
    } catch (_) {
      /* backend returned a non-JSON body — fall through */
    }

    if (response.ok) {
      // Success: redirect to the success page.
      return res.redirect('/success');
    }

    // Backend rejected the data: show the error message on the form page
    // (rendered response — no redirect).
    return renderError(
      res,
      data.error || `Backend responded with status ${response.status}`,
      response.status
    );
  } catch (err) {
    // Network failure: backend container unreachable, DNS failure, timeout...
    console.error('Error contacting backend:', err.message);
    return renderError(
      res,
      'Could not reach the backend service. Please try again later.',
      502
    );
  }
});

// Success page (the browser lands here after Express redirects).
app.get('/success', (req, res) => {
  res.sendFile(view('success.html'));
});

// ---------------------------------------------------------------------------
// Start the server
// ---------------------------------------------------------------------------
app.listen(PORT, () => {
  console.log(`Frontend running at http://localhost:${PORT}`);
  console.log(`Forwarding form submissions to: ${BACKEND_URL}/submit`);
});
