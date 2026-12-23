import type { SVGProps } from "react";

export function T3Wordmark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 20" fill="currentColor" {...props}>
      <rect x="1" y="1" width="9" height="18" rx="2" />
      <rect x="13" y="1" width="10" height="8" rx="2" />
      <rect x="13" y="11" width="10" height="8" rx="2" />
    </svg>
  );
}
