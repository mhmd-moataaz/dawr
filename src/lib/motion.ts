'use client'

import BezierEasing from 'bezier-easing'
import type { Transition, Variants } from 'motion/react'

/**
 * One place for the motion language.
 *
 * The curves come from bezier-easing so the same easing is available to plain
 * JS and to CSS (the cubic-bezier string below is the identical curve), which
 * is what keeps a CSS transition and a Motion spring from feeling different.
 */
export const curve = {
  /** soft, premium deceleration: everything entering the screen */
  enter: BezierEasing(0.16, 1, 0.3, 1),
  /** quick, decisive: buttons, chips, small state changes */
  snap: BezierEasing(0.2, 0.9, 0.2, 1),
  /** a gentle overshoot for numbers that change under the eye */
  pop: BezierEasing(0.34, 1.56, 0.64, 1)
}

export const cssCurve = {
  enter: 'cubic-bezier(0.16, 1, 0.3, 1)',
  snap: 'cubic-bezier(0.2, 0.9, 0.2, 1)',
  pop: 'cubic-bezier(0.34, 1.56, 0.64, 1)'
}

export const spring: Transition = { type: 'spring', stiffness: 320, damping: 30, mass: 0.7 }
export const softSpring: Transition = { type: 'spring', stiffness: 180, damping: 26, mass: 0.9 }

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 18 },
  show: (i: number = 0) => ({
    opacity: 1,
    y: 0,
    transition: { ...softSpring, delay: 0.05 * i }
  })
}

export const stagger: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06, delayChildren: 0.05 } }
}

/** Shared easing for NumberFlow so digits move like the rest of the interface. */
export const numberTiming = {
  transformTiming: { duration: 550, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
  spinTiming: { duration: 550, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
  opacityTiming: { duration: 300, easing: 'ease-out' }
} as const
