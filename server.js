const express = require('express');
const path = require('path');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// --- API Routes ---

// Get all grocery items (with optional filters)
app.get('/api/items', (req, res) => {
  const { status, category, storage, sort } = req.query;

  let query = 'SELECT * FROM items WHERE 1=1';
  const params = [];

  if (status === 'expired') {
    query += " AND expiration_date < date('now') AND status != 'consumed' AND status != 'discarded'";
  } else if (status === 'expiring_soon') {
    query += " AND expiration_date BETWEEN date('now') AND date('now', '+3 days') AND status != 'consumed' AND status != 'discarded'";
  } else if (status === 'fresh') {
    query += " AND expiration_date > date('now', '+3 days') AND status != 'consumed' AND status != 'discarded'";
  } else if (status === 'consumed') {
    query += " AND status = 'consumed'";
  } else if (status === 'discarded') {
    query += " AND status = 'discarded'";
  } else if (status === 'active') {
    query += " AND status != 'consumed' AND status != 'discarded'";
  }

  if (category) {
    query += ' AND category = ?';
    params.push(category);
  }

  if (storage) {
    query += ' AND storage_location = ?';
    params.push(storage);
  }

  // Default sort: expiration date ascending (soonest first)
  if (sort === 'name') {
    query += ' ORDER BY name ASC';
  } else if (sort === 'purchased') {
    query += ' ORDER BY purchase_date DESC';
  } else if (sort === 'added') {
    query += ' ORDER BY created_at DESC';
  } else {
    query += ' ORDER BY expiration_date ASC';
  }

  const items = db.prepare(query).all(...params);
  res.json(items);
});

// Get a single item
app.get('/api/items/:id', (req, res) => {
  const item = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id);
  if (!item) return res.status(404).json({ error: 'Item not found' });
  res.json(item);
});

// Add a new item
app.post('/api/items', (req, res) => {
  const {
    name, category, quantity, unit, size,
    purchase_date, expiration_date, storage_location, notes
  } = req.body;

  if (!name || !purchase_date || !expiration_date) {
    return res.status(400).json({
      error: 'name, purchase_date, and expiration_date are required'
    });
  }

  const stmt = db.prepare(`
    INSERT INTO items (name, category, quantity, unit, size, purchase_date, expiration_date, storage_location, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const result = stmt.run(
    name,
    category || 'other',
    quantity || 1,
    unit || 'item',
    size || null,
    purchase_date,
    expiration_date,
    storage_location || 'fridge',
    notes || null
  );

  const item = db.prepare('SELECT * FROM items WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(item);
});

// Update an item
app.put('/api/items/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Item not found' });

  const {
    name, category, quantity, unit, size,
    purchase_date, expiration_date, storage_location, status, notes
  } = req.body;

  const stmt = db.prepare(`
    UPDATE items SET
      name = ?, category = ?, quantity = ?, unit = ?, size = ?,
      purchase_date = ?, expiration_date = ?, storage_location = ?, status = ?, notes = ?,
      updated_at = datetime('now')
    WHERE id = ?
  `);

  stmt.run(
    name ?? existing.name,
    category ?? existing.category,
    quantity ?? existing.quantity,
    unit ?? existing.unit,
    size ?? existing.size,
    purchase_date ?? existing.purchase_date,
    expiration_date ?? existing.expiration_date,
    storage_location ?? existing.storage_location,
    status ?? existing.status,
    notes ?? existing.notes,
    req.params.id
  );

  const item = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id);
  res.json(item);
});

// Delete an item
app.delete('/api/items/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Item not found' });

  db.prepare('DELETE FROM items WHERE id = ?').run(req.params.id);
  res.json({ message: 'Item deleted' });
});

// Get summary stats
app.get('/api/stats', (req, res) => {
  const total = db.prepare("SELECT COUNT(*) as count FROM items WHERE status NOT IN ('consumed', 'discarded')").get();
  const expired = db.prepare("SELECT COUNT(*) as count FROM items WHERE expiration_date < date('now') AND status NOT IN ('consumed', 'discarded')").get();
  const expiring = db.prepare("SELECT COUNT(*) as count FROM items WHERE expiration_date BETWEEN date('now') AND date('now', '+3 days') AND status NOT IN ('consumed', 'discarded')").get();
  const fresh = db.prepare("SELECT COUNT(*) as count FROM items WHERE expiration_date > date('now', '+3 days') AND status NOT IN ('consumed', 'discarded')").get();

  res.json({
    total: total.count,
    expired: expired.count,
    expiring_soon: expiring.count,
    fresh: fresh.count
  });
});

// Get distinct categories (for filter dropdowns)
app.get('/api/categories', (req, res) => {
  const rows = db.prepare('SELECT DISTINCT category FROM items ORDER BY category').all();
  res.json(rows.map(r => r.category));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`FridgeMate running at http://localhost:${PORT}`);
});
