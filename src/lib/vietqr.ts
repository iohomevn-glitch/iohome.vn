export interface VietQrParams {
  bankBin: string;
  accountNo: string;
  accountName: string;
  amount: number;
  addInfo: string;
}

export function buildVietQrUrl({
  bankBin,
  accountNo,
  accountName,
  amount,
  addInfo,
}: VietQrParams): string {
  const bin = encodeURIComponent((bankBin || "970422").trim());
  const acc = encodeURIComponent((accountNo || "").trim());
  const amt = Math.max(0, Math.round(Number(amount) || 0));
  const info = encodeURIComponent(addInfo.trim());
  const name = encodeURIComponent(accountName.trim());

  return `https://img.vietqr.io/image/${bin}-${acc}-compact2.png?amount=${amt}&addInfo=${info}&accountName=${name}`;
}

export const VIETNAM_BANKS = [
  { bin: "970422", name: "MB Bank (Quân Đội)" },
  { bin: "970436", name: "Vietcombank (VCB)" },
  { bin: "970407", name: "Techcombank (TCB)" },
  { bin: "970416", name: "ACB (Á Châu)" },
  { bin: "970415", name: "VietinBank" },
  { bin: "970418", name: "BIDV" },
  { bin: "970432", name: "VPBank" },
  { bin: "970423", name: "TPBank" },
  { bin: "970403", name: "Sacombank" },
  { bin: "970405", name: "Agribank" },
  { bin: "970441", name: "VIB" },
  { bin: "970437", name: "HDBank" },
  { bin: "970448", name: "OCB" },
  { bin: "970426", name: "MSB" },
];

export function getBankNameByBin(bin: string): string {
  return VIETNAM_BANKS.find((b) => b.bin === bin)?.name || `Ngân hàng (BIN ${bin})`;
}
