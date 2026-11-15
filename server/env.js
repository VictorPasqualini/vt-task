// Dates are stored as the user sees them ("2026-10-18", "19:30"), so the server has to read
// them in the same zone. Imported first so nothing builds a Date before the zone is set.
process.env.TZ ||= 'America/Sao_Paulo';
