// Do Wizard settings shared by every page and the service worker.
// After you deploy the Cloudflare Worker in worker/ (see README), paste its address here, e.g.
//   workerUrl: 'https://dowizard-proxy.your-name.workers.dev'
// It turns on TaskSpell's AI without API keys and the Calendar Cat's reminders.
self.DW_CONFIG = {
  workerUrl: 'https://dowizard-proxy.alinasadat-taskhci.workers.dev'
};
