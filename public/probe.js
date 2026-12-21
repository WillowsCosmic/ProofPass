// public/probe.js
(function () {
  if (window.__PROOFPASS_PROBE_INSTALLED__) return;
  window.__PROOFPASS_PROBE_INSTALLED__ = true;

  function send(type, payload) {
    try {
      window.parent.postMessage(
        {
          source: 'proofpass-probe',
          type,
          route: window.location.pathname + window.location.search,
          timestamp: new Date().toISOString(),
          payload,
        },
        '*'
      );
    } catch {
      // Ignore cross-origin posting errors
    }
  }

  // 1. Report initial route & SPA navigation
  send('ROUTE_CHANGE', { url: window.location.href });
  const origPushState = history.pushState;
  history.pushState = function () {
    origPushState.apply(this, arguments);
    send('ROUTE_CHANGE', { url: window.location.href });
  };
  window.addEventListener('popstate', () => send('ROUTE_CHANGE', { url: window.location.href }));

  // 2. Capture console.error calls
  const origConsoleError = console.error;
  console.error = function (...args) {
    send('CONSOLE_ERROR', {
      message: args.map((a) => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' '),
    });
    origConsoleError.apply(console, args);
  };

  // 3. Capture uncaught runtime errors & unhandled rejections
  window.addEventListener('error', (event) => {
    send('RUNTIME_ERROR', { message: event.message, filename: event.filename, lineno: event.lineno });
  });
  window.addEventListener('unhandledrejection', (event) => {
    send('UNHANDLED_REJECTION', { message: String(event.reason) });
  });

  // 4. Capture failed fetch requests (HTTP >= 400 or network failure)
  const origFetch = window.fetch;
  window.fetch = async function (...args) {
    try {
      const res = await origFetch.apply(this, args);
      if (!res.ok) {
        send('NETWORK_ERROR', {
          url: typeof args[0] === 'string' ? args[0] : args[0]?.url || 'unknown',
          status: res.status,
          statusText: res.statusText,
        });
      }
      return res;
    } catch (err) {
      send('NETWORK_ERROR', {
        url: typeof args[0] === 'string' ? args[0] : args[0]?.url || 'unknown',
        status: 0,
        statusText: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  };
})();