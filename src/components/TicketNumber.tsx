'use client'

import { AnimatePresence, motion } from 'motion/react'
import type { CSSProperties } from 'react'

/**
 * Ticket code with a rolling digit animation.
 *
 * The prefix (service letter) stays put and the number rolls in from below with
 * a short blur, so a new call on the display reads as an event rather than a
 * silent text swap. Numbers are tabular so the layout never jumps.
 */
export function TicketNumber({
  code,
  className,
  style,
  dim
}: {
  code: string | null | undefined
  className?: string
  style?: CSSProperties
  dim?: boolean
}) {
  if (!code) {
    return (
      <span className={className} style={style}>
        —
      </span>
    )
  }
  const [prefix, digits] = code.includes('-') ? code.split('-') : ['', code]
  return (
    <span
      dir="ltr"
      className={className}
      style={{
        display: 'inline-flex',
        alignItems: 'baseline',
        justifyContent: 'center',
        gap: '0.02em',
        fontVariantNumeric: 'tabular-nums',
        opacity: dim ? 0.45 : 1,
        ...style
      }}
    >
      {prefix ? <span>{prefix}-</span> : null}
      <span style={{ position: 'relative', display: 'inline-block', overflow: 'hidden', paddingBlock: '0.06em' }}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={digits}
            initial={{ y: '0.45em', opacity: 0, filter: 'blur(6px)' }}
            animate={{ y: 0, opacity: 1, filter: 'blur(0px)' }}
            exit={{ y: '-0.45em', opacity: 0, filter: 'blur(6px)' }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            style={{ display: 'inline-block' }}
          >
            {digits}
          </motion.span>
        </AnimatePresence>
      </span>
    </span>
  )
}
