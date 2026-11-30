/**
 * Preloaded into the E2E app server: only loopback connections are allowed, so
 * no test run can reach a real database, cache, payment or monitoring service.
 */
const net = require('node:net');

const LOOPBACK = new Set(['localhost', '127.0.0.1', '::1', '0.0.0.0', '::']);
const connect = net.Socket.prototype.connect;

net.Socket.prototype.connect = function guardedConnect(...args) {
  // Node passes either (options), (port, host) or an internal [options, callback] array.
  const first = Array.isArray(args[0]) ? args[0][0] : args[0];
  const host =
    typeof first === 'object' && first !== null
      ? first.path
        ? 'localhost'
        : (first.host ?? 'localhost')
      : typeof args[1] === 'string'
        ? args[1]
        : 'localhost';
  if (!LOOPBACK.has(host)) {
    const error = new Error(`E2E server: outbound connection to ${host} is blocked`);
    process.nextTick(() => this.destroy(error));
    return this;
  }
  return connect.apply(this, args);
};
