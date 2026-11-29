import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

// History tabs inherit sessionStorage from their opener, then immediately detach it.
if (/\/admin\/(?:work-order-history|om-history|pm-history)\/[^/]+\/?$/.test(window.location.pathname)) {
  window.opener = null;
}

bootstrapApplication(App, appConfig)
  .catch((err) => console.error(err));
