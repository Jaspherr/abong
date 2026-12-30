import { abs, atan2, ceil, clamp, closing, cos, hypot, lerp, max, PI, sign, sin } from "./maths"
import type { KeySet, Piece, Turn } from "./keyring"
import type { PieceName } from "./outlines"

/* The weight of the keys: how each piece swings while the set lies still, is carried, or flies back. */

/** How each piece hangs once it's off the surface: where on the ring, its own angles, and its length. */
const HANGING: Record<PieceName, { at: number; turn: Readonly<Turn>; length: number }> = {
  brass: { at: 0.14, turn: [0, 0.24, 0.15], length: 1.05 },
  steel: { at: 0.5, turn: [0, -0.16, 0.44], length: 1.45 },
  tag: { at: -0.42, turn: [0.04, 0.24, -0.3], length: 0.8 },
}

/** What the hand has hold of. */
export interface Grip {
  /** Null when it's the ring itself. */
  piece: Piece<PieceName> | null
  /** Held by the ring: the angle and distance of that point, and how fast the ring turns in the fingers. */
  angle: number
  angleSpeed: number
  distance: number
  /** Held by a piece: how far along it, the angle it had, and to which side the ring hangs. */
  along: number
  heldAt: number
  side: number
}

export function gripOn(piece: Piece<PieceName> | null, x: number, y: number): Grip {
  return {
    piece,
    angle: atan2(x, -y),
    angleSpeed: 0,
    distance: hypot(x, y),
    along: clamp(-y, 0, 2.6),
    heldAt: piece?.turn[2] ?? 0,
    side: piece ? sign(abs(piece.turn[2]) > 0.05 ? piece.turn[2] : piece.at) || 1 : 1,
  }
}

interface Moment {
  grip: Grip | null
  /** 0 lying on the page, 1 lifted off it. */
  lift: number
  /** How the pointer tilts the set, and how far the page has scrolled away from it. */
  pointer: { x: number; y: number }
  leaving: number
  scrollSpeed: number
}

export function createSwing(set: KeySet<PieceName>) {
  /** How the ring itself is moving, in key lengths. This is what swings everything that hangs from it. */
  const ring = { x: 0, y: 0, vx: 0, vy: 0, ax: 0, ay: 0, known: false }
  const slide = new Map(set.pieces.map((piece) => [piece, 0]))

  const swingPiece = (piece: Piece<PieceName>, grip: Grip | null, lift: number, pull: { x: number; y: number }, seconds: number) => {
    const hanging = HANGING[piece.name]
    const held = grip?.piece === piece ? grip : null
    const { turn, speed, rest, mass } = piece
    const phase = piece.at * 7 + piece.depth * 9
    const idle = 1 - 0.75 * lift
    const drift = [
      sin(set.seconds * 0.9 + phase) * 0.018 * idle,
      sin(set.seconds * 0.62 + phase * 1.7) * 0.075 * idle,
      sin(set.seconds * 0.74 + phase * 0.6) * 0.02 * idle,
    ]

    // Lying on the page.
    const lyingStiffness = [1.1, 0.42, 1].map((share) => (set.stiffness * share) / mass)
    const lyingDamping = [1, 0.8, 1].map((share) => set.damping * share)
    const lyingPush = [(pull.y * 1.1) / mass, (pull.x * 1.2) / mass, pull.x / mass]

    // Off it: a pendulum on a moving ring. It lags when the hand speeds up, carries on when the hand stops, and leans back while travelling.
    const across = ring.ax * cos(turn[2]) + ring.ay * sin(turn[2])
    const stiffness = [70, 46, 74 / hanging.length]
    const damping = [7, 6.5, 3.7]
    const push = [clamp(-ring.ay * 0.06, -8, 8), clamp(ring.ax * 0.09 + speed[2] * 0.7, -9, 9), clamp(-across / hanging.length, -90, 90)]
    let goal: Turn = [hanging.turn[0], hanging.turn[1], hanging.turn[2] + clamp(-ring.vx * 0.03, -0.6, 0.6)]
    let give = 1
    if (held) {
      // Between finger and thumb: it turns a little toward its heavy end, and no more.
      const arm = 1.05 - 3.1 * held.along
      const sag = clamp(-0.34 * arm * sin(held.heldAt), -0.5, 0.5)
      goal = [
        rest[0],
        rest[1] * 0.6 + clamp(ring.vx * 0.012, -0.2, 0.2),
        clamp(held.heldAt, rest[2] - 0.6, rest[2] + 0.6) + sag,
      ]
      stiffness[2] = 92
      damping[2] = 12
      push[2] = clamp(-clamp(arm, -2, 1.05) * across * 0.2, -34, 34)
      give = 0.4
    }

    for (let axis = 0; axis < 3; axis++) {
      const to = lerp(rest[axis] + drift[axis], goal[axis] + drift[axis] * 0.4, lift)
      const spring = -lerp(lyingStiffness[axis], stiffness[axis], lift) * (turn[axis] - to)
      const drag = -lerp(lyingDamping[axis], damping[axis], lift) * speed[axis]
      speed[axis] += (spring + drag + lerp(lyingPush[axis], push[axis] * (axis === 2 ? 1 : give), lift)) * seconds
      const limit = axis === 2 ? 1.15 : lerp(1.5, 0.5, lift)
      const past = turn[axis] - to
      if (abs(past) > limit) speed[axis] -= (sign(past) * (abs(past) - limit) * 260 + speed[axis] * 9) * seconds
      turn[axis] += speed[axis] * seconds
    }

    // Where it sits on the ring: pieces slide to the bottom of it, except the one you hold, which the ring hangs from.
    const along = held
      ? {
          to: lerp(piece.restAt, turn[2] + held.side * 0.55, lift),
          stiffness: 64,
          damping: 7.5,
          push: clamp((ring.ax * cos(piece.at) + ring.ay * sin(piece.at)) * 0.5, -40, 40),
        }
      : { to: lerp(piece.restAt, hanging.at, lift), stiffness: 58, damping: 11, push: 0 }
    const before = slide.get(piece)!
    const sliding = before + ((along.to - piece.at) * along.stiffness - before * along.damping + along.push * lift) * seconds
    slide.set(piece, sliding)
    piece.at += sliding * seconds
  }

  return {
    /** One frame of swinging. */
    step: (seconds: number, { grip, lift, pointer, leaving, scrollSpeed }: Moment) => {
      const pull = {
        x: clamp(-ring.vx * 1.1 - scrollSpeed * 0.03, -9, 9),
        y: clamp(-ring.vy * 0.9 + scrollSpeed * 0.06, -8, 8),
      }
      set.seconds += seconds
      set.leanTo.y = clamp(pointer.x * 0.8, -0.42, 0.42) * (1 - lift * 0.55) + leaving * 0.4 + clamp(ring.vx * 0.02, -0.3, 0.3) * lift
      set.leanTo.x = clamp(pointer.y * 0.5, -0.24, 0.24) * (1 - lift * 0.55) - leaving * 0.25 - clamp(ring.vy * 0.014, -0.2, 0.2) * lift

      // Small steps, so the springs behave the same on a slow screen.
      const steps = max(2, ceil(seconds / 0.006))
      const each = seconds / steps
      for (let i = 0; i < steps; i++) {
        for (const axis of ["x", "y"] as const) {
          set.leanSpeed[axis] += ((set.leanTo[axis] - set.lean[axis]) * 26 - set.leanSpeed[axis] * 6) * each
          set.lean[axis] += set.leanSpeed[axis] * each
        }
        const pullBack = -set.stiffness * 0.8 * set.sway * (1 + lift) - (2.6 + 5 * lift) * set.swaySpeed
        set.swaySpeed += (pullBack + pull.x * 0.6 * (1 - lift)) * each
        set.sway += set.swaySpeed * each
        for (const piece of set.pieces) swingPiece(piece, grip, lift, pull, each)
        if (grip && !grip.piece) {
          // The ring turns in your fingers until the rest hangs below them.
          const off = atan2(sin(grip.angle - PI), cos(grip.angle - PI))
          const push = clamp((ring.ax * cos(grip.angle) + ring.ay * sin(grip.angle)) * 0.8, -60, 60)
          grip.angleSpeed += (-46 * sin(off) - 6.4 * grip.angleSpeed + push) * each
          grip.angle += grip.angleSpeed * each
        }
      }
      set.pose()
    },

    /** Tells it where the ring is now, in key lengths, so it knows how the hand is moving. */
    ringIsAt: (seconds: number, x: number, y: number) => {
      const time = max(seconds, 0.004)
      if (ring.known) {
        const share = closing(seconds, 55)
        const vx = lerp(ring.vx, (x - ring.x) / time, share)
        const vy = lerp(ring.vy, (y - ring.y) / time, share)
        ring.ax = lerp(ring.ax, clamp((vx - ring.vx) / time, -150, 150), share)
        ring.ay = lerp(ring.ay, clamp((vy - ring.vy) / time, -150, 150), share)
        ring.vx = vx
        ring.vy = vy
      }
      Object.assign(ring, { x, y, known: true })
    },

    /** How much swing is left in them. */
    energy: () => set.pieces.reduce((sum, piece) => sum + abs(piece.speed[2]), 0),
  }
}
