// "Sun, 12/27, 5:03 PM PT" in Pacific time; "…" until meta.json loads.
export const fmtTime = (iso) =>
  iso
    ? new Date(iso).toLocaleString('en-US', {
        timeZone: 'America/Los_Angeles', weekday: 'short', month: 'numeric', day: 'numeric',
        hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
      }).replace(/ (PST|PDT)$/, ' PT')
    : '…';

// Shorter form for phones: "12/27, 9:32 PM"
export const fmtShort = (iso) =>
  iso
    ? new Date(iso).toLocaleString('en-US', {
        timeZone: 'America/Los_Angeles', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit',
      })
    : '…';
