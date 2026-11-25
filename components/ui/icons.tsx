import type { ReactNode, SVGProps } from "react";

type IconProps = Omit<SVGProps<SVGSVGElement>, "children"> & { size?: number };

function Svg({ size = 18, ...props }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    />
  );
}

export const STAR_PATH =
  "M12 1l2.6 6.4L21 6l-3.4 5.9L23 16l-6.8.9L12 23l-4.2-6.1L1 16l5.4-4.1L3 6l6.4 1.4z";

export function Star({
  size = 26,
  fill = "#FF4F9A",
  ...props
}: IconProps & { fill?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      {...props}
    >
      <path d={STAR_PATH} fill={fill} />
    </svg>
  );
}

export const Moon = (p: IconProps) => (
  <Svg strokeWidth={2} {...p}>
    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
  </Svg>
);
export const MenuIcon = (p: IconProps) => (
  <Svg strokeWidth={2} {...p}>
    <path d="M4 7h16M4 12h16M4 17h10" />
  </Svg>
);
export const Close = (p: IconProps) => (
  <Svg strokeWidth={2} {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Svg>
);
export const ChevronLeft = (p: IconProps) => (
  <Svg {...p}>
    <path d="M15 5l-7 7 7 7" />
  </Svg>
);
export const ChevronRight = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9 5l7 7-7 7" />
  </Svg>
);
export const ChevronDown = (p: IconProps) => (
  <Svg size={22} {...p}>
    <path d="M6 9l6 6 6-6" />
  </Svg>
);
export const ArrowUp = (p: IconProps) => (
  <Svg size={22} strokeWidth={2.6} {...p}>
    <path d="M12 19V5M6 11l6-6 6 6" />
  </Svg>
);
export const Heart = ({ size = 13, ...props }: IconProps) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    aria-hidden="true"
    {...props}
  >
    <path
      d="M12 21s-7.5-4.6-10-9.3C.3 8.4 2.2 4 6.2 4c2.3 0 3.9 1.3 5.8 3.4C13.9 5.3 15.5 4 17.8 4c4 0 5.9 4.4 4.2 7.7C19.5 16.4 12 21 12 21z"
      fill="#FF4F9A"
    />
  </svg>
);
