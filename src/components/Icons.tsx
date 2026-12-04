import React from 'react'

interface IconProps {
  size?: number
  className?: string
  strokeWidth?: number
}

const base = (size: number, strokeWidth = 2) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true as const,
})

export const IconDumbbell: React.FC<IconProps> = ({ size = 22, className }) => (
  <svg {...base(size, 2)} className={className}>
    <path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11" />
  </svg>
)

export const IconRoutines: React.FC<IconProps> = ({ size = 22, className }) => (
  <svg {...base(size, 2)} className={className}>
    <rect x="4" y="3" width="16" height="18" rx="3" />
    <path d="M8 8h8M8 12h8M8 16h5" />
  </svg>
)

export const IconGrid: React.FC<IconProps> = ({ size = 22, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <rect x="3" y="3" width="5" height="5" rx="1.2" />
    <rect x="9.5" y="3" width="5" height="5" rx="1.2" />
    <rect x="16" y="3" width="5" height="5" rx="1.2" />
    <rect x="3" y="9.5" width="5" height="5" rx="1.2" />
    <rect x="9.5" y="9.5" width="5" height="5" rx="1.2" />
    <rect x="16" y="9.5" width="5" height="5" rx="1.2" />
    <rect x="3" y="16" width="5" height="5" rx="1.2" />
    <rect x="9.5" y="16" width="5" height="5" rx="1.2" />
    <rect x="16" y="16" width="5" height="5" rx="1.2" />
  </svg>
)

export const IconPlus: React.FC<IconProps> = ({ size = 20, className }) => (
  <svg {...base(size, 2.3)} className={className}>
    <path d="M12 5v14M5 12h14" />
  </svg>
)

export const IconMinus: React.FC<IconProps> = ({ size = 20, className }) => (
  <svg {...base(size, 2.3)} className={className}>
    <path d="M5 12h14" />
  </svg>
)

export const IconCheck: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...base(size, 2.5)} className={className}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
)

export const IconCheckCircleFill: React.FC<IconProps> = ({ size = 26, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm4.7 8.2-5.3 5.3a1 1 0 0 1-1.4 0l-2.7-2.7a1 1 0 1 1 1.4-1.4l2 2 4.6-4.6a1 1 0 0 1 1.4 1.4Z" />
  </svg>
)

export const IconCircle: React.FC<IconProps> = ({ size = 26, className }) => (
  <svg {...base(size, 1.9)} className={className}>
    <circle cx="12" cy="12" r="9.5" />
  </svg>
)

export const IconPlusCircle: React.FC<IconProps> = ({ size = 24, className }) => (
  <svg {...base(size, 1.9)} className={className}>
    <circle cx="12" cy="12" r="9.5" />
    <path d="M12 8v8M8 12h8" />
  </svg>
)

export const IconArrowRightCircleFill: React.FC<IconProps> = ({ size = 22, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm1.7 13.7a1 1 0 0 1-1.4-1.4l1.3-1.3H8a1 1 0 0 1 0-2h5.6l-1.3-1.3a1 1 0 0 1 1.4-1.4l3 3a1 1 0 0 1 0 1.4Z" />
  </svg>
)

export const IconEllipsis: React.FC<IconProps> = ({ size = 22, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <circle cx="5" cy="12" r="2" />
    <circle cx="12" cy="12" r="2" />
    <circle cx="19" cy="12" r="2" />
  </svg>
)

export const IconList: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...base(size, 2.2)} className={className}>
    <path d="M8 6h12M8 12h12M8 18h12M3.5 6h.5M3.5 12h.5M3.5 18h.5" />
  </svg>
)

export const IconChevronLeft: React.FC<IconProps> = ({ size = 20, className }) => (
  <svg {...base(size, 2.4)} className={className}>
    <path d="M15 5l-7 7 7 7" />
  </svg>
)

export const IconChevronRight: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...base(size, 2.2)} className={className}>
    <path d="M9 6l6 6-6 6" />
  </svg>
)

export const IconChevronDown: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...base(size, 2.2)} className={className}>
    <path d="M6 9l6 6 6-6" />
  </svg>
)

export const IconChevronUp: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...base(size, 2.2)} className={className}>
    <path d="M18 15l-6-6-6 6" />
  </svg>
)

export const IconGear: React.FC<IconProps> = ({ size = 22, className }) => (
  <svg {...base(size, 1.9)} className={className}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </svg>
)

export const IconSearch: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...base(size, 2.1)} className={className}>
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-3.8-3.8" />
  </svg>
)

export const IconX: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...base(size, 2.3)} className={className}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
)

export const IconTrophy: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M7 4h10v2h3a1 1 0 0 1 1 1v2a4 4 0 0 1-3.5 3.97A6.01 6.01 0 0 1 13 15.92V19h3a1 1 0 1 1 0 2H8a1 1 0 1 1 0-2h3v-3.08a6.01 6.01 0 0 1-4.5-2.95A4 4 0 0 1 3 9V7a1 1 0 0 1 1-1h3V4Zm-2 4v1a2 2 0 0 0 1.2 1.83A6.1 6.1 0 0 1 6 9V8H5Zm14 0h-1v1c0 .63-.07 1.25-.2 1.83A2 2 0 0 0 19 9V8Z" />
  </svg>
)

export const IconStopwatch: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...base(size, 2)} className={className}>
    <circle cx="12" cy="13" r="8" />
    <path d="M12 9v4l2.5 1.5M9 2h6M12 2v3" />
  </svg>
)

export const IconTrash: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...base(size, 2)} className={className}>
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-13M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3" />
  </svg>
)

export const IconPencil: React.FC<IconProps> = ({ size = 17, className }) => (
  <svg {...base(size, 2)} className={className}>
    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
  </svg>
)

export const IconArchive: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...base(size, 2)} className={className}>
    <rect x="3" y="4" width="18" height="4" rx="1" />
    <path d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8M10 12h4" />
  </svg>
)

export const IconShare: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...base(size, 2)} className={className}>
    <path d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
  </svg>
)

export const IconDownload: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...base(size, 2)} className={className}>
    <path d="M12 3v12M8 11l4 4 4-4M5 17v2a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2" />
  </svg>
)

export const IconShieldCheck: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...base(size, 2)} className={className}>
    <path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z" />
    <path d="M9 12l2 2 4-4" />
  </svg>
)

export const IconCalendar: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...base(size, 2)} className={className}>
    <rect x="3" y="4.5" width="18" height="16.5" rx="3" />
    <path d="M8 2.5v3.5M16 2.5v3.5M3 9.5h18" />
  </svg>
)

export const IconSealCheck: React.FC<IconProps> = ({ size = 72, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12 1.8l2.5 1.8 3.1-.3 1.2 2.9 2.9 1.2-.3 3.1 1.8 2.5-1.8 2.5.3 3.1-2.9 1.2-1.2 2.9-3.1-.3L12 22.2l-2.5-1.8-3.1.3-1.2-2.9-2.9-1.2.3-3.1L.8 12l1.8-2.5-.3-3.1 2.9-1.2 1.2-2.9 3.1.3L12 1.8Zm4.2 7.5a1 1 0 0 0-1.4 0L11 13.1l-1.8-1.8a1 1 0 0 0-1.4 1.4l2.5 2.5a1 1 0 0 0 1.4 0l4.5-4.5a1 1 0 0 0 0-1.4Z" />
  </svg>
)

export const IconFlame: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12.8 2.2c.2 2.4-.8 4.2-2.1 5.7-.9 1-1.8 2-2.1 3.4-.5-.6-.8-1.5-.8-2.5-1.8 1.5-3.1 3.8-3.1 6.3 0 4 3.2 7.1 7.3 7.1 4.1 0 7.3-3.1 7.3-7.3 0-3.1-1.7-5.7-3.4-8-.9-1.2-1.9-2.7-3.1-4.7Zm-.8 16.6c-1.7 0-3-1.3-3-3 0-1.3.8-2.4 2-3.4.1 1 .7 1.7 1.4 2.1.3-.7.5-1.3.5-2 1.2 1 2.1 2.1 2.1 3.3 0 1.7-1.3 3-3 3Z" />
  </svg>
)

export const IconSparkles: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M11 2.5c.3 4.3 2.2 6.2 6.5 6.5-4.3.3-6.2 2.2-6.5 6.5-.3-4.3-2.2-6.2-6.5-6.5 4.3-.3 6.2-2.2 6.5-6.5Zm7.2 11.2c.2 2.2 1.1 3.1 3.3 3.3-2.2.2-3.1 1.1-3.3 3.3-.2-2.2-1.1-3.1-3.3-3.3 2.2-.2 3.1-1.1 3.3-3.3ZM5.6 15.2c.1 1.4.8 2.1 2.2 2.2-1.4.1-2.1.8-2.2 2.2-.1-1.4-.8-2.1-2.2-2.2 1.4-.1 2.1-.8 2.2-2.2Z" />
  </svg>
)

export const IconPause: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <rect x="6" y="4.5" width="4.2" height="15" rx="1.6" />
    <rect x="13.8" y="4.5" width="4.2" height="15" rx="1.6" />
  </svg>
)

export const IconPlay: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M7.5 5.1c0-1.1 1.2-1.8 2.1-1.2l10.2 6.9c.8.5.8 1.8 0 2.3L9.6 20c-.9.6-2.1-.1-2.1-1.2V5.1Z" />
  </svg>
)

export const IconRefresh: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...base(size, 2.2)} className={className}>
    <path d="M20 12a8 8 0 1 1-2.35-5.65L20 8.5" />
    <path d="M20 4v4.5h-4.5" />
  </svg>
)
