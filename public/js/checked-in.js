// /agenda/checked-in/ is where a check-in without the agenda script lands, so
// tell js/event.js this device checked in and the banner stops asking.
try { localStorage.setItem("owasp-checkin", "kickoff-2026"); } catch { /* private mode: the banner keeps asking */ }
