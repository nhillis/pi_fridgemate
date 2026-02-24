const db = require('./db');
const alexa = require('./alexa');

let lastNotification = null;

function getExpiringItems(days) {
  const warningDays = days || parseInt(process.env.EXPIRATION_WARNING_DAYS, 10) || 3;

  const expiring = db.prepare(`
    SELECT name, category, expiration_date, storage_location,
      CAST(julianday(expiration_date) - julianday('now') AS INTEGER) as days_left
    FROM items
    WHERE expiration_date BETWEEN date('now') AND date('now', '+' || ? || ' days')
      AND status NOT IN ('consumed', 'discarded')
    ORDER BY expiration_date ASC
  `).all(warningDays);

  const expired = db.prepare(`
    SELECT name, category, expiration_date, storage_location,
      CAST(julianday('now') - julianday(expiration_date) AS INTEGER) as days_past
    FROM items
    WHERE expiration_date < date('now')
      AND status NOT IN ('consumed', 'discarded')
    ORDER BY expiration_date ASC
  `).all();

  return { expiring, expired };
}

function buildMessage(items) {
  const { expiring, expired } = items;
  const parts = [];

  if (expired.length > 0) {
    if (expired.length === 1) {
      const item = expired[0];
      parts.push(`${item.name} has expired.`);
    } else {
      const names = expired.map(i => i.name);
      parts.push(`${names.length} items have expired: ${names.join(', ')}.`);
    }
  }

  if (expiring.length > 0) {
    const today = expiring.filter(i => i.days_left === 0);
    const tomorrow = expiring.filter(i => i.days_left === 1);
    const later = expiring.filter(i => i.days_left > 1);

    if (today.length > 0) {
      parts.push(`Expiring today: ${today.map(i => i.name).join(', ')}.`);
    }
    if (tomorrow.length > 0) {
      parts.push(`Expiring tomorrow: ${tomorrow.map(i => i.name).join(', ')}.`);
    }
    if (later.length > 0) {
      parts.push(`Expiring soon: ${later.map(i => i.name).join(', ')}.`);
    }
  }

  if (parts.length === 0) {
    return null;
  }

  return `FridgeMate update. ${parts.join(' ')}`;
}

async function checkAndNotify() {
  const items = getExpiringItems();
  const message = buildMessage(items);

  const result = {
    timestamp: new Date().toISOString(),
    itemsExpiring: items.expiring.length,
    itemsExpired: items.expired.length,
    message,
    announced: false,
    error: null
  };

  if (!message) {
    result.message = 'No items expiring or expired.';
    lastNotification = result;
    return result;
  }

  try {
    const status = alexa.getStatus();
    if (!status.connected) {
      await alexa.init();
    }

    const deviceName = process.env.ALEXA_DEVICE_NAME || null;
    await alexa.announce(message, deviceName);
    result.announced = true;
  } catch (err) {
    result.error = err.message;
    console.error('Alexa notification failed:', err.message);
  }

  lastNotification = result;
  return result;
}

function getLastNotification() {
  return lastNotification;
}

module.exports = { checkAndNotify, getExpiringItems, buildMessage, getLastNotification };
