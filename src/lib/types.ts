export interface BatteryInfo {
  percent: number;
  plugged: boolean;
  charging: boolean;
  full: boolean;
  watts: number | null;
  secsToFull: number | null;
  secsToEmpty: number | null;
}

export interface Stats {
  cpu: number;
  memUsed: number;
  memTotal: number;
  netDown: number;
  netUp: number;
  diskUsed: number;
  diskTotal: number;
  battery: BatteryInfo | null;
}

export interface ClipItem {
  id: number;
  kind: "text" | "image";
  text: string | null;
  imagePath: string | null;
  width: number | null;
  height: number | null;
  pinned: boolean;
  created: number;
}
