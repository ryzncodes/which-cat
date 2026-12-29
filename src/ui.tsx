import { useState, type ReactNode, type CSSProperties } from 'react'
import { Check } from 'lucide-react'
import { Face, palette } from './art'
import { modes, modeIds, type Mode, type Person } from './common'
export const bg = (color: string) => ({ '--color': color }) as CSSProperties
export const clr = (mode: Mode) => palette[modeIds.indexOf(mode)]
export function Logo() {
  return (
    <div className="logo">
      <Face />
      Which Cat?
    </div>
  )
}
export function ModeBadge({ id }: { id: Mode }) {
  return (
    <span className="badge" style={bg(clr(id))}>
      {modes[id].title}
    </span>
  )
}
export function Avatar({ person }: { person: Person }) {
  return (
    <span title={person.name} className="avatar" style={bg(palette[person.seat % palette.length])}>
      <Face seat={person.seat} />
    </span>
  )
}
export function CopyBtn({
  text,
  children,
  style = 'btn',
}: {
  text: string
  children: ReactNode
  style?: string
}) {
  const [copied, set] = useState(false)
  return (
    <button
      className={style}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          set(true)
          setTimeout(() => set(false), 1800)
        } catch {
          window.prompt('Copy this text', text)
        }
      }}
    >
      {copied ? (
        <>
          <Check size={18} />
          Copied!
        </>
      ) : (
        children
      )}
    </button>
  )
}
