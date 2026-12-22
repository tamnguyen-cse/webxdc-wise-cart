import { Line } from "@/ui";

/* App-specific 24 × 24 line icons, drawn with the adapter's `Line` in currentColor.
   Shared icons (Plus, Search, Filter, Back, Dots, Gear, Chevron) come from "@/ui". */

export const ProductsIcon = () => (
  <Line>
    <path d="M12.5 3.5H6a2.5 2.5 0 0 0-2.5 2.5v6.5l8.3 8.3a2 2 0 0 0 2.8 0l5.2-5.2a2 2 0 0 0 0-2.8z" />
    <circle cx="8.25" cy="8.25" r="1.25" fill="currentColor" stroke="none" />
  </Line>
);

export const BasketsIcon = () => (
  <Line>
    <path d="M4 10h16l-1.5 8.5a2 2 0 0 1-2 1.5H7.5a2 2 0 0 1-2-1.5z" />
    <path d="M9 10 12 4l3 6" />
    <path d="M9.5 14v2.5M14.5 14v2.5" />
  </Line>
);

export const LogIcon = () => (
  <Line>
    <path d="M6 3.5h12v17l-2.5-1.5L13 20.5 11 19l-2.5 1.5L6 19z" />
    <path d="M9.5 8.5h5M9.5 12h5M9.5 15.5h3" />
  </Line>
);

export const StatsIcon = () => (
  <Line>
    <path d="M4 19.5h16" />
    <rect x="5.5" y="11.5" width="3" height="8" rx="1" />
    <rect x="10.5" y="6.5" width="3" height="13" rx="1" />
    <rect x="15.5" y="9" width="3" height="10.5" rx="1" />
  </Line>
);

export const ExternalLinkIcon = () => (
  <Line>
    <path d="M14 5h5v5M19 5l-9 9M10 7H6a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-4" />
  </Line>
);

export const UndoIcon = () => (
  <Line>
    <path d="M9 14l-4-4 4-4" />
    <path d="M5 10h10a4 4 0 1 1 0 8h-1" />
  </Line>
);

export const StarIcon = () => (
  <Line>
    <path
      d="M12 3l2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1L3.2 9.4l6.1-.9z"
      fill="currentColor"
      stroke="none"
    />
  </Line>
);

export const BackupIcon = () => (
  <Line>
    <path d="M12 15V4M7.5 8.5L12 4l4.5 4.5" />
    <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
  </Line>
);

export const RestoreIcon = () => (
  <Line>
    <path d="M12 4v11M7.5 10.5L12 15l4.5-4.5" />
    <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
  </Line>
);

export const BoxIcon = () => (
  <Line>
    <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" />
    <path d="M4 7.5l8 4.5 8-4.5M12 12v9" />
  </Line>
);

export const HelpIcon = () => (
  <Line>
    <path d="M2.5 9L12 4.5 21.5 9 12 13.5z" />
    <path d="M6.5 11v4.5c0 1.4 2.5 3 5.5 3s5.5-1.6 5.5-3V11M21.5 9v5" />
  </Line>
);
