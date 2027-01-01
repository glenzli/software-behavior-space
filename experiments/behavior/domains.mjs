// Independent, finite input enumeration. No interpreter or minimizer here.
export const distance = { near: 4, cap: 0 };
export const storeKeys = 'RCAaPpOoXTSsLlBUVDM0';
export function storeDomain() {
  const rows = [];
  for (const r of ['', 'R'])
    for (const a of ['', 'A'])
      for (const p of ['', 'P'])
        for (const photo of ['', 'O', 'o'])
          for (const v of ['', 'S', 's', 'L', 'l'])
            for (const m of ['', 'M']) {
              const access = r + a + p + photo + v + m;
              const legal = [...storeKeys]
                .filter((k) => !((/[Ss]/.test(k) && /[Ll]/.test(v)) || (/[Ll]/.test(k) && /[Ss]/.test(v))))
                .join('');
              rows.push({ access, legal });
            }
  return rows;
}
export function edgeCases(rows) {
  return rows.flatMap(({ access, legal }) => [...legal].map((k) => access + k));
}
export function maskDomain(remaining) {
  const rows = [];
  for (let n = 0; n <= remaining; n++)
    for (const live of ['', 'A', 'B']) {
      rows.push({ access: 'AF' + 'X'.repeat(n) + live, legal: live ? 'CFDX' : 'ABDX' });
    }
  return rows;
}
