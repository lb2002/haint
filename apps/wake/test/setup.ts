import { beforeEach } from "vitest";

// React's act(...) needs this flag set in a non-DOM-standard test environment.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// The app keeps ?view= and ?room= in the URL. Start every test on a clean URL
// so one test's flip does not deep-link the next.
beforeEach(() => {
  window.history.replaceState(null, "", "/");
});
