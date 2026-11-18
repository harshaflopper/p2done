// Detailed logs only when DEBUG=true is set in the environment (.env or Vercel).
// Never pass passwords or tokens here.
const debug = (...args) => {
    if (String(process.env.DEBUG).toLowerCase() === 'true') {
        console.log('[debug]', ...args);
    }
};

module.exports = { debug };
