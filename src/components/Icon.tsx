const paths = {
  arrow: "M5 12h13M13 6l6 6-6 6",
  "arrow-up-right": "M7 17 17 7M9 7h8v8",
  "arrow-down": "M12 5v13M6 13l6 6 6-6",
  "arrow-up": "M12 19V6M6 11l6-6 6 6",
  menu: "M4 8h16M4 16h16",
  close: "M6 6l12 12M18 6 6 18",
  check: "M5 12.5 10 17l9-10",
  plus: "M12 5v14M5 12h14",
  globe: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3.5 9h17M3.5 15h17M12 3c2.4 2.5 3.6 5.5 3.6 9s-1.2 6.5-3.6 9M12 3c-2.4 2.5-3.6 5.5-3.6 9s1.2 6.5 3.6 9",
} as const;

export type IconName = keyof typeof paths;

export default function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.6" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true" focusable="false">
    <path d={paths[name]} />
  </svg>;
}
