// Escape a value for use inside a SQL string literal (e.g. Hawai'i).
export const lit = (v) => `'${String(v).replace(/'/g, "''")}'`;
