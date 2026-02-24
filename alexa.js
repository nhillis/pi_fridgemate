const Alexa = require('alexa-remote2');

let alexaInstance = null;
let connected = false;
let deviceList = [];

function getStatus() {
  return {
    connected,
    deviceCount: deviceList.length,
    devices: deviceList.map(d => ({ name: d.accountName, type: d.deviceFamily, online: d.online }))
  };
}

function init() {
  return new Promise((resolve, reject) => {
    if (connected && alexaInstance) {
      return resolve(getStatus());
    }

    const alexa = new Alexa();

    const config = {
      cookie: alexaInstance?._options?.cookie || undefined,
      proxyOwnIp: '127.0.0.1',
      proxyPort: 3001,
      proxyLogLevel: 'warn',
      bluetooth: false,
      logger: console.log,
      alexaServiceHost: `layla.${process.env.AMAZON_REGION || 'amazon.com'}`,
      formerRegistrationData: null,
      cookieRefreshInterval: 7 * 24 * 60 * 1000 // refresh weekly
    };

    // Try cookie file first for persisted sessions
    const fs = require('fs');
    const cookiePath = require('path').join(__dirname, '.alexa-cookie');
    if (fs.existsSync(cookiePath)) {
      try {
        config.cookie = JSON.parse(fs.readFileSync(cookiePath, 'utf8'));
      } catch (e) {
        // ignore bad cookie file
      }
    }

    alexa.init(config, (err) => {
      if (err) {
        connected = false;
        console.error('Alexa init failed:', err.message);
        return reject(new Error(`Alexa connection failed: ${err.message}. Open http://<pi-ip>:3001 in a browser to authenticate with your Amazon account.`));
      }

      connected = true;
      alexaInstance = alexa;

      // Persist cookie for future restarts
      if (alexa.cookieData) {
        fs.writeFileSync(cookiePath, JSON.stringify(alexa.cookieData), 'utf8');
      }

      // Fetch device list
      alexa.getDevices((err, devices) => {
        if (!err && devices) {
          deviceList = devices.filter(d =>
            d.deviceFamily === 'ECHO' ||
            d.deviceFamily === 'KNIGHT' ||
            d.deviceFamily === 'ROOK' ||
            d.deviceFamily === 'THIRD_PARTY_AVS_MEDIA_DISPLAY' ||
            d.deviceTypeFriendlyName
          );
        }
        resolve(getStatus());
      });
    });
  });
}

function findDevice(nameQuery) {
  if (!nameQuery) return null;
  const lower = nameQuery.toLowerCase();
  return deviceList.find(d =>
    d.accountName.toLowerCase().includes(lower)
  );
}

async function announce(message, deviceName) {
  if (!connected || !alexaInstance) {
    throw new Error('Alexa not connected. Call init() first.');
  }

  return new Promise((resolve, reject) => {
    const targetDevice = deviceName ? findDevice(deviceName) : null;

    if (deviceName && !targetDevice) {
      return reject(new Error(`Device "${deviceName}" not found. Available: ${deviceList.map(d => d.accountName).join(', ')}`));
    }

    if (targetDevice) {
      // Announce on specific device
      alexaInstance.sendSequenceCommand(
        targetDevice.serialNumber,
        'announce',
        message,
        (err) => {
          if (err) return reject(new Error(`Announce failed: ${err.message}`));
          resolve({ success: true, device: targetDevice.accountName, message });
        }
      );
    } else {
      // Announce on all devices
      alexaInstance.sendSequenceCommand(
        null,
        'announce',
        message,
        (err) => {
          if (err) return reject(new Error(`Announce failed: ${err.message}`));
          resolve({ success: true, device: 'all', message });
        }
      );
    }
  });
}

async function speak(message, deviceName) {
  if (!connected || !alexaInstance) {
    throw new Error('Alexa not connected. Call init() first.');
  }

  return new Promise((resolve, reject) => {
    const targetDevice = deviceName ? findDevice(deviceName) : null;

    if (deviceName && !targetDevice) {
      return reject(new Error(`Device "${deviceName}" not found. Available: ${deviceList.map(d => d.accountName).join(', ')}`));
    }

    if (!targetDevice) {
      return reject(new Error('Device name required for speak command.'));
    }

    alexaInstance.sendSequenceCommand(
      targetDevice.serialNumber,
      'speak',
      message,
      (err) => {
        if (err) return reject(new Error(`Speak failed: ${err.message}`));
        resolve({ success: true, device: targetDevice.accountName, message });
      }
    );
  });
}

function disconnect() {
  if (alexaInstance) {
    connected = false;
    deviceList = [];
    alexaInstance = null;
  }
}

module.exports = { init, announce, speak, getStatus, disconnect };
